import type { ClientSession, Types } from 'mongoose'
import { PredictionOpportunity } from '../models/prediction-opportunity.model.js'
import { deliveryOutcomes } from '../types/prediction.types.js'

import { predictionIntervalMs, predictionWindowMs } from '../config/prediction.config.js'

export async function openWinner(match: {
  _id: Types.ObjectId, teamA: Types.ObjectId, teamB: Types.ObjectId, scheduledAt: Date
}, session: ClientSession) {
  const opensAt = new Date()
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
  const opensAt = new Date()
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
