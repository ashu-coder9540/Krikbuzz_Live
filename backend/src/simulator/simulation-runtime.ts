import { settlementWorker } from '../services/settlement-worker.js'
import { env } from '../config/env.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { NormalRandomGenerator } from './random-generator.js'
import { SimulationManager } from './simulation-manager.js'
import { matchBroadcaster } from '../sockets/match-broadcaster.js'

export const simulationManager = new SimulationManager(
  new MatchPersistenceService(),
  new NormalRandomGenerator(),
  (event) => {
    if (event.type === 'simulation.error') {
      const error = event.error
      const duplicate = typeof error === 'object' && error !== null && 'code' in error && error.code === 11000
      console.error('Simulation tick failed', {
        matchId: event.matchId,
        reason: duplicate ? 'duplicate key' : 'simulation error',
      })
      return
    }
    settlementWorker.signal(event)
    matchBroadcaster.publish(event)
  },
  undefined,
  env.SIMULATION_INTERVAL_MS,
  env.INNINGS_BREAK_MS,
)
