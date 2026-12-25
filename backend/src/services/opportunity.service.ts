import { type ClientSession, Types } from 'mongoose'
import { Match } from '../models/match.model.js'
import { PredictionOpportunity } from '../models/prediction-opportunity.model.js'
import { adjacentReward, bucketVersion } from '../config/prediction.config.js'
import { overKey } from '../utils/over-bucket.js'
import { buckets, deliveryOutcomes } from '../types/prediction.types.js'

import { predictionIntervalMs, predictionWindowMs } from '../config/prediction.config.js'

// Listing and admission both use MongoDB's clock. A skewed application clock
// can otherwise hide a newly committed window for its entire lifetime.
async function databaseClock(matchId: Types.ObjectId, session: ClientSession) {
  const [row] = await Match.aggregate<{ now: Date; demoCycle?: number }>([
    { $match: { _id: matchId } },
    { $project: { _id: 0, now: '$$NOW', demoCycle: 1 } },
  ]).session(session)
  if (!row) throw new Error('Missing match while opening prediction window')
  return row
}

export async function openWinner(match: {
  _id: Types.ObjectId, teamA: Types.ObjectId, teamB: Types.ObjectId, scheduledAt: Date
}, session: ClientSession) {
  const { now: opensAt } = await databaseClock(match._id, session)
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
  const { now: opensAt } = await databaseClock(new Types.ObjectId(matchId), session)
  await new PredictionOpportunity({
    matchId, predictionType: 'NEXT_BALL', opportunityKey: `ball:${targetSequence}`,
    targetSequence, inningsNumber, allowedSelections: [...deliveryOutcomes],
    opensAt, closesAt: new Date(opensAt.getTime() + predictionWindowMs),
  }).save({ session })
}

// The true cutoff is the first attempted delivery. A safety expiry bounds
// abandoned windows without guessing how many illegal balls will be bowled.
export async function openOver(matchId: string, inningsNumber: 1 | 2, overNumber: number,
  session: ClientSession) {
  if (overNumber >= 20) return
  const opportunityKey = overKey(inningsNumber, overNumber)
  if (await PredictionOpportunity.exists({ matchId, opportunityKey }).session(session)) return
  const { now: opensAt, demoCycle } = await databaseClock(new Types.ObjectId(matchId), session)
  await new PredictionOpportunity({
    matchId, demoCycle, opportunityKey, predictionType: 'OVER_RUNS_BUCKET', inningsNumber, overNumber,
    allowedSelections: [...buckets], adjacentPoints: adjacentReward, scoringVersion: bucketVersion,
    opensAt, closesAt: new Date(opensAt.getTime() + 24 * 60 * 60 * 1000),
  }).save({ session })
}

export async function lockWindows(matchId: string, session: ClientSession, opportunityKey?: string | string[]) {
  await PredictionOpportunity.updateMany(
    { matchId, status: 'OPEN', ...(opportunityKey && {
      opportunityKey: Array.isArray(opportunityKey) ? { $in: opportunityKey } : opportunityKey,
    }) },
    [{ $set: {
      status: 'LOCKED', lockedAt: '$$NOW', updatedAt: '$$NOW',
      lockReason: { $cond: [{ $gte: ['$$NOW', '$closesAt'] }, 'deadline', 'early'] },
      revision: { $add: ['$revision', 1] },
    } }],
    { session, updatePipeline: true, timestamps: false },
  )
}
