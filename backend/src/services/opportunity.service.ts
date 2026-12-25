import { type ClientSession, Types } from 'mongoose'
import { Match } from '../models/match.model.js'
import { PredictionOpportunity } from '../models/prediction-opportunity.model.js'
import { deliveryOutcomes } from '../types/prediction.types.js'

import { predictionIntervalMs, predictionWindowMs } from '../config/prediction.config.js'

// Listing and admission both use MongoDB's clock. A skewed application clock
// can otherwise hide a newly committed window for its entire lifetime.
async function databaseTime(matchId: Types.ObjectId, session: ClientSession): Promise<Date> {
  const [row] = await Match.aggregate<{ now: Date }>([
    { $match: { _id: matchId } },
    { $project: { _id: 0, now: '$$NOW' } },
  ]).session(session)
  if (!row) throw new Error('Missing match while opening prediction window')
  return row.now
}

export async function openWinner(match: {
  _id: Types.ObjectId, teamA: Types.ObjectId, teamB: Types.ObjectId, scheduledAt: Date
}, session: ClientSession) {
  const opensAt = await databaseTime(match._id, session)
  if (match.scheduledAt <= opensAt) return
  await new PredictionOpportunity({
    matchId: match._id, predictionType: 'MATCH_WINNER', opportunityKey: 'winner',
    allowedSelections: [String(match.teamA), String(match.teamB)],
    opensAt, closesAt: match.scheduledAt,
  }).save({ session })
}

// Only called inside the transition that first makes this sequence playable.
export async function openBall(matchId: string, targetSequence: number, inningsNumber: 1 | 2,
  intervalMs: number, session: ClientSession) {
  if (intervalMs < predictionIntervalMs) return
  const opensAt = await databaseTime(new Types.ObjectId(matchId), session)
  await new PredictionOpportunity({
    matchId, predictionType: 'NEXT_BALL', opportunityKey: `ball:${targetSequence}`,
    targetSequence, inningsNumber, allowedSelections: [...deliveryOutcomes],
    opensAt, closesAt: new Date(opensAt.getTime() + predictionWindowMs),
  }).save({ session })
}

export async function lockWindows(matchId: string, session: ClientSession, opportunityKey?: string) {
  await PredictionOpportunity.updateMany(
    { matchId, status: 'OPEN', ...(opportunityKey && { opportunityKey }) },
    [{ $set: {
      status: 'LOCKED', lockedAt: '$$NOW', updatedAt: '$$NOW',
      lockReason: { $cond: [{ $gte: ['$$NOW', '$closesAt'] }, 'deadline', 'early'] },
      revision: { $add: ['$revision', 1] },
    } }],
    { session, updatePipeline: true, timestamps: false },
  )
}
