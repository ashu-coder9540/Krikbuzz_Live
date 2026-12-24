import type { CommittedSimulationResult } from '../services/match-persistence.service.js'
import type { MatchStatus } from '../types/cricket.types.js'
import type { BroadcastMatchResult } from '../sockets/match-broadcast.types.js'

export type SimulationEvent =
  | { type: 'ball.committed'; matchId: string; result: CommittedSimulationResult }
  | { type: 'match.updated'; matchId: string; status: string }
  | { type: 'innings.completed'; matchId: string; inningsNumber: 1 | 2 }
  | { type: 'match.completed'; matchId: string; result: CommittedSimulationResult['match']['result'] }
  | { type: 'match.status'; matchId: string; status: MatchStatus; matchVersion: number; result: BroadcastMatchResult | null }
  | { type: 'simulation.error'; matchId: string; error: unknown }

export type SimulationEventPublisher = (event: SimulationEvent) => void
