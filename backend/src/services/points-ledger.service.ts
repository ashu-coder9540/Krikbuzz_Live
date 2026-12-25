import type { ClientSession } from 'mongoose'
import { PointsLedger } from '../models/points-ledger.model.js'
import type { PredictionDocument } from '../models/prediction.model.js'

export async function recordGrade(pick: PredictionDocument, scoringVersion: number, session: ClientSession) {
  if (!session.inTransaction() || pick.status === 'PENDING' || !pick.evaluatedAt) {
    throw new Error('Ledger entry requires a transactional grade')
  }
  return new PointsLedger({
    predictionType: pick.predictionType, predictionId: pick._id, userId: pick.userId, matchId: pick.matchId,
    opportunityId: pick.opportunityId, reason: pick.status, points: pick.pointsAwarded,
    scoringVersion, createdAt: pick.evaluatedAt,
  }).save({ session })
}
