import type { CommittedSimulationResult } from '../services/match-persistence.service.js'

export type SimulationEvent =
  | { type: 'ball.committed'; matchId: string; result: CommittedSimulationResult }
  | { type: 'match.updated'; matchId: string; status: string }
  | { type: 'innings.completed'; matchId: string; inningsNumber: 1 | 2 }
  | { type: 'match.completed'; matchId: string; result: CommittedSimulationResult['match']['result'] }
  | { type: 'simulation.error'; matchId: string; error: unknown }

export type SimulationEventPublisher = (event: SimulationEvent) => void
