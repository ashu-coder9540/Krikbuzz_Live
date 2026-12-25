import type { PointsLedgerReason, PredictionType, PredictionSelection } from '../types/prediction.types.js'
import { matchRoomName } from './match-room.js'
import { tryGetSocketServer } from './socket-server.js'

export interface PointsUpdate {
  predictionId: string
  matchId: string
  ledgerId: string
  pointsAwarded: number
  evaluatedAt: string
}

export interface Evaluation extends PointsUpdate {
  innings?: number
  over?: number
  actualRuns?: number
  opportunityId: string
  predictionType: PredictionType
  selection: PredictionSelection
  actualOutcome: PredictionSelection | null
  status: PointsLedgerReason
}

// Socket.IO deduplicates viewers belonging to both rooms.
export function invalidateLeaderboard(matchId: string, demo = false) {
  try {
    const rooms = [matchRoomName(matchId), 'leaderboard:authenticated']
    if (demo) rooms.push(matchRoomName('demo'))
    tryGetSocketServer()?.to(rooms)
      .emit('leaderboard:updated', { matchId })
  } catch {
    console.warn('Leaderboard notification failed. Refresh standings over REST.')
  }
}

export function notifyOwner(userId: string, evaluation: Evaluation) {
  const room = tryGetSocketServer()?.to('user:' + userId)
  if (!room) return
  room.emit('prediction:evaluated', evaluation)
  const { predictionId, matchId, ledgerId, pointsAwarded, evaluatedAt } = evaluation
  room.emit('prediction:points:updated', { predictionId, matchId, ledgerId, pointsAwarded, evaluatedAt })
}
