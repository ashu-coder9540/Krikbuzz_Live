import mongoose, { type Types } from 'mongoose'
import { bucketPoints, gradeBucket } from '../utils/over-bucket.js'
import { Prediction } from '../models/prediction.model.js'
import { PredictionOpportunity, type PredictionOpportunityDocument } from '../models/prediction-opportunity.model.js'
import { invalidateLeaderboard, notifyOwner, type Evaluation } from '../sockets/prediction-notifications.js'
import { resolveOutcome } from './prediction-outcome.js'
import { recordGrade } from './points-ledger.service.js'

async function settle(id: Types.ObjectId, window: PredictionOpportunityDocument) {
  return mongoose.connection.transaction(async session => {
    const pick = await Prediction.findOne({ _id: id, opportunityId: window._id, status: 'PENDING' })
      .session(session)
    if (!pick) return null
    if (!pick.matchId.equals(window.matchId) || pick.predictionType !== window.predictionType ||
        (pick.predictionType === 'OVER_RUNS_BUCKET' &&
          (pick.overNumber !== window.overNumber || pick.inningsNumber !== window.inningsNumber)) ||
        pick.targetSequence !== window.targetSequence || !window.allowedSelections.includes(pick.selection) ||
        pick.submittedAt < window.opensAt || pick.submittedAt >= window.closesAt ||
        pick.lockDeadline.getTime() !== window.closesAt.getTime() ||
        (window.lockedAt && pick.submittedAt > window.lockedAt)) {
      throw new Error('Inconsistent prediction admission')
    }

    const status = window.status === 'VOID' ? 'VOID' :
      pick.predictionType === 'OVER_RUNS_BUCKET' ? gradeBucket(pick.selection, window.actualOutcome!) :
      pick.selection === window.actualOutcome ? 'CORRECT' : 'INCORRECT'
    // Mongoose adds $where to the update filter alongside the optimistic version.
    pick.$where = { status: 'PENDING' }
    pick.status = status
    if (window.actualOutcome) pick.actualOutcome = window.actualOutcome
    if (window.actualRuns != null) pick.actualRuns = window.actualRuns
    pick.pointsAwarded = bucketPoints(status, window)
    pick.evaluatedAt = new Date()
    await pick.save({ session })
    const ledger = await recordGrade(pick, window.scoringVersion, session)
    const evaluation: Evaluation = {
      predictionId: String(id), ledgerId: String(ledger._id), matchId: String(pick.matchId),
      opportunityId: String(window._id), predictionType: pick.predictionType,
      selection: pick.selection, actualOutcome: pick.actualOutcome ?? null,
      ...(pick.overNumber != null && { innings: pick.inningsNumber, over: pick.overNumber + 1, actualRuns: pick.actualRuns }),
      status, pointsAwarded: pick.pointsAwarded, evaluatedAt: pick.evaluatedAt.toISOString(),
    }
    return { userId: String(pick.userId), evaluation }
  })
}

export class PredictionEvaluator {
  constructor(private readonly notify = notifyOwner, private readonly batchSize = 25) {}

  async evaluate(id: Types.ObjectId) {
    const window = await PredictionOpportunity.findById(id).orFail()
    if (window.status === 'OPEN' || window.workStatus === 'DONE') return
    if (window.nextAttemptAt && window.nextAttemptAt > new Date()) return
    await window.validate()
    const outcome = await resolveOutcome(window)
    if (!outcome) return

    if (window.status === 'LOCKED') {
      window.set({ ...outcome, resolvedAt: new Date(), workStatus: 'READY', revision: window.revision + 1 })
      try {
        await window.save()
      } catch (error) {
        // Another worker won the optimistic transition. Its READY job is durable.
        if (error instanceof mongoose.Error.VersionError) return
        throw error
      }
    } else if (window.workStatus !== 'READY' || window.status !== outcome.status ||
        window.actualOutcome !== outcome.actualOutcome || window.outcomeEventId !== outcome.outcomeEventId ||
        window.actualRuns !== outcome.actualRuns || window.firstSequence !== outcome.firstSequence ||
        window.lastSequence !== outcome.lastSequence || window.outcomeMatchVersion !== outcome.outcomeMatchVersion) {
      throw new Error('Inconsistent settlement evidence')
    }

    const pending = { opportunityId: id, status: 'PENDING' } as const
    const picks = await Prediction.find(pending).select('_id').sort({ _id: 1 }).limit(this.batchSize).lean()
    let changed = false
    let failure: unknown
    for (const pick of picks) {
      let committed
      try {
        committed = await settle(pick._id, window)
      } catch (error) {
        // A broken ledger link must not block the other fans in this batch.
        failure ??= error
        continue
      }
      if (!committed) continue
      changed = true
      try {
        this.notify(committed.userId, committed.evaluation)
      } catch {
        console.warn('Prediction notification failed. Refresh owner history.')
      }
    }
    if (changed) invalidateLeaderboard(String(window.matchId), !!window.demoCycle)
    if (failure) throw failure
    const done = !(await Prediction.exists(pending))
    await PredictionOpportunity.updateOne({ _id: id, workStatus: 'READY' }, done
      ? { $set: { workStatus: 'DONE' }, $unset: { nextAttemptAt: 1 } }
      : { $set: { nextAttemptAt: new Date() } })
  }
}
