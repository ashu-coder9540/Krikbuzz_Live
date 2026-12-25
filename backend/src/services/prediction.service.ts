import mongoose, { Types } from 'mongoose'
import { latestDemo } from './demo-match.service.js'
import { overKey } from '../utils/over-bucket.js'
import { BallEvent } from '../models/ball-event.model.js'
import type { OverSubmission } from '../validators/prediction-request.validator.js'
import { Match } from '../models/match.model.js'
import { PredictionOpportunity } from '../models/prediction-opportunity.model.js'
import { Prediction } from '../models/prediction.model.js'
import { PointsLedger } from '../models/points-ledger.model.js'
import type { PredictionOpportunityData, PredictionData } from '../types/prediction.types.js'
import { validSelection } from '../validators/prediction.validator.js'
import type { HistoryQuery, Submission } from '../validators/prediction-request.validator.js'
import { accuracyPercent } from '../utils/prediction-accuracy.js'
import { AppError } from '../utils/AppError.js'

type MatchContext = {
  demoCycle?: number, innings: { legalBalls: number }[],
  status: string, scheduledAt: Date, teamA: Types.ObjectId, teamB: Types.ObjectId,
  currentInnings: number | null, lastEventSequence: number, serverTime: Date
}

async function context(matchId: Types.ObjectId, session?: mongoose.ClientSession) {
  const [match] = await Match.aggregate<MatchContext>([
    { $match: { _id: matchId } },
    { $project: { status: 1, teamA: 1, teamB: 1, scheduledAt: 1,
      demoCycle: 1, 'innings.legalBalls': 1, currentInnings: 1, lastEventSequence: 1, serverTime: '$$NOW' } },
  ]).session(session ?? null)
  if (!match) throw new AppError('Match not found', 404)
  return match
}

function eligible(match: MatchContext, window: PredictionOpportunityData) {
  if (window.predictionType === 'MATCH_WINNER') {
    return match.status === 'scheduled' && window.closesAt <= match.scheduledAt &&
      [match.teamA, match.teamB].every(team => window.allowedSelections.some(id => id === String(team)))
  }
  if (window.predictionType === 'OVER_RUNS_BUCKET') {
    if (match.status !== 'live' || !match.currentInnings || match.currentInnings !== window.inningsNumber ||
        window.overNumber == null) return false
    const legal = match.innings[match.currentInnings - 1]!.legalBalls
    return legal <= window.overNumber * 6 && legal >= (window.overNumber - 1) * 6
  }
  return window.predictionType === 'NEXT_BALL' && match.status === 'live' &&
    match.currentInnings === window.inningsNumber &&
    window.targetSequence === match.lastEventSequence + 1
}

export async function available(matchId: string) {
  const match = await context(new Types.ObjectId(matchId))
  const { serverTime } = match
  const opportunityKey = match.status === 'scheduled' ? 'winner' : `ball:${match.lastEventSequence + 1}`
  const windows = await PredictionOpportunity.find({
    matchId, $or: [{ opportunityKey }, { predictionType: 'OVER_RUNS_BUCKET' }],
    status: 'OPEN', opensAt: { $lte: serverTime }, closesAt: { $gt: serverTime },
  }).sort({ predictionType: 1 }).limit(3).lean()
  const items = windows.filter(window => eligible(match, window)).map(window => {
    const { _id, predictionType, opportunityKey, allowedSelections, targetSequence, inningsNumber,
      opensAt, closesAt, rewardPoints, status, revision, overNumber, adjacentPoints } = window
    return {
      id: _id, matchId, predictionType, opportunityKey, allowedSelections, targetSequence,
      inningsNumber, opensAt, closesAt, rewardPoints, status, revision, available: true,
      ...(overNumber != null && { innings: inningsNumber, over: overNumber + 1, adjacentPoints,
        cycleId: matchId, demoCycle: match.demoCycle, locksBefore: 'FIRST_ATTEMPT' }),
    }
  })
  return { serverTime, items }
}

function personal(p: PredictionData & { _id: Types.ObjectId }) {
  return {
    id: p._id, matchId: p.matchId, opportunityId: p.opportunityId, predictionType: p.predictionType,
    targetSequence: p.targetSequence, selection: p.selection, status: p.status, submittedAt: p.submittedAt,
    lockDeadline: p.lockDeadline, pointsAwarded: p.pointsAwarded, evaluatedAt: p.evaluatedAt,
    actualOutcome: p.actualOutcome,
    ...(p.overNumber != null && { innings: p.inningsNumber, over: p.overNumber + 1,
      cycleId: p.matchId, bucket: p.selection, actualRuns: p.actualRuns }),
  }
}

export async function submitOver(userId: Types.ObjectId, id: string, input: OverSubmission) {
  const matchId = id === 'demo' ? (await latestDemo().select('_id'))?._id : id
  if (!matchId) throw new AppError('Match not found', 404)
  if (!/^[a-f0-9]{24}$/i.test(String(matchId))) throw new AppError('Invalid match ID', 400)
  const opportunityKey = overKey(input.innings, input.over - 1)
  // Pin the cycle before any retries. Never redirect a racing pick into a new T20.
  const window = await PredictionOpportunity.findOne({ matchId, opportunityKey }).select('_id')
  if (!window) {
    if (!await Match.exists({ _id: matchId })) throw new AppError('Match not found', 404)
    throw new AppError('Over unavailable or locked', 409)
  }
  return admit(userId, { opportunityId: String(window._id), selection: input.bucket }, true)
}

export function submit(userId: Types.ObjectId, input: Submission) {
  return admit(userId, input, false)
}

async function admit(userId: Types.ObjectId, { opportunityId, selection }: Submission, over: boolean) {
  try {
    return await mongoose.connection.transaction(async session => {
      const window = await PredictionOpportunity.findById(opportunityId).session(session).lean()
      if (!window) throw new AppError('Opportunity not found', 404)
      const { matchId, predictionType, targetSequence, opportunityKey } = window
      const match = await context(matchId, session)
      if (over !== (predictionType === 'OVER_RUNS_BUCKET')) throw new AppError('Invalid prediction route', 400)
      if (over && await BallEvent.exists({ matchId, inningsNumber: window.inningsNumber,
        overNumber: window.overNumber, sequenceNumber: { $lte: match.lastEventSequence } }).session(session)) {
        throw new AppError('Over already started', 409)
      }
      if (!eligible(match, window) || window.status !== 'OPEN') {
        throw new AppError('Prediction unavailable', 409)
      }
      if (!validSelection(predictionType, selection) || !window.allowedSelections.includes(selection)) {
        throw new AppError('Invalid selection', 400, true, [
          { path: 'selection', message: 'Choose one of the available options' },
        ])
      }

      // Closure writes this same record. MongoDB retries conflicts with a new snapshot and time.
      const admitted = await PredictionOpportunity.collection.findOneAndUpdate({
        _id: window._id, matchId, predictionType, opportunityKey, status: 'OPEN',
        ...(targetSequence && { targetSequence, inningsNumber: window.inningsNumber }),
        $expr: { $and: [{ $lte: ['$opensAt', '$$NOW'] }, { $lt: ['$$NOW', '$closesAt'] }] },
      }, [{ $set: { admissionCount: { $add: ['$admissionCount', 1] }, updatedAt: '$$NOW' } }],
      { session, returnDocument: 'after' })
      if (!admitted) throw new AppError('Prediction window closed', 409)

      const prediction = await new Prediction({
        userId, matchId, opportunityId, predictionType, targetSequence, selection,
        ...(over && { inningsNumber: window.inningsNumber, overNumber: window.overNumber }),
        submittedAt: admitted.updatedAt, lockDeadline: admitted.closesAt,
      }).save({ session })
      return personal(prediction)
    })
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError) {
      if (error.code === 11000) throw new AppError('Prediction already submitted', 409)
      if (error.code === 20 || error.hasErrorLabel('TransientTransactionError') ||
          error.hasErrorLabel('UnknownTransactionCommitResult')) {
        throw new AppError('Prediction service unavailable', 503)
      }
    }
    throw error
  }
}

export async function getPrediction(userId: Types.ObjectId, id: string) {
  const prediction = await Prediction.findOne({ _id: id, userId }).lean()
  if (!prediction) throw new AppError('Prediction not found', 404)
  return personal(prediction)
}

export async function history(userId: Types.ObjectId, { limit, cursor, ...filters }: HistoryQuery) {
  const rows = await Prediction.find({
    userId, ...filters,
    ...(cursor && { $or: [
      { submittedAt: { $lt: cursor[0] } },
      { submittedAt: cursor[0], _id: { $lt: cursor[1] } },
    ] }),
  }).sort({ submittedAt: -1, _id: -1 }).limit(limit + 1).maxTimeMS(3000).lean()
  const hasMore = rows.length > limit
  const items = rows.slice(0, limit).map(personal)
  const last = items.at(-1)
  const nextCursor = hasMore && last
    ? Buffer.from(`${last.submittedAt.toISOString()},${last.id}`).toString('base64url') : null
  return { items, pagination: { nextCursor, hasMore } }
}

export async function summary(userId: Types.ObjectId) {
  // Both totals must see the same snapshot while another request settles a pick.
  const [counts, ledger] = await mongoose.connection.transaction(async session => {
    const counts = await Prediction.aggregate<{ _id: string, count: number }>([
      { $match: { userId } }, { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).session(session).option({ maxTimeMS: 3000 })
    const ledger = await PointsLedger.aggregate<{ total: number }>([
      { $match: { userId } }, { $group: { _id: null, total: { $sum: '$points' } } },
    ]).session(session).option({ maxTimeMS: 3000 })
    return [counts, ledger] as const
  }, { readConcern: { level: 'snapshot' } })
  const count = (status: string) => counts.find(row => row._id === status)?.count ?? 0
  const correct = count('CORRECT')
  const incorrect = count('INCORRECT')
  const adjacentPredictions = count('ADJACENT')
  return {
    totalPredictions: counts.reduce((sum, row) => sum + row.count, 0),
    pendingPredictions: count('PENDING'), correctPredictions: correct,
    adjacentPredictions, incorrectPredictions: incorrect, voidPredictions: count('VOID'),
    totalPoints: ledger[0]?.total ?? 0, accuracyPercent: accuracyPercent(correct, incorrect + adjacentPredictions),
  }
}
