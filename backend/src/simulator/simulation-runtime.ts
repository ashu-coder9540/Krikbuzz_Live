import { commentaryWorker } from '../services/ai/commentary.js'
import { nativeStream } from '../sockets/native-stream.js'
import { settlementWorker } from '../services/settlement-worker.js'
import { env } from '../config/env.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { NormalRandomGenerator } from './random-generator.js'
import { SimulationManager } from './simulation-manager.js'
import { matchBroadcaster } from '../sockets/match-broadcaster.js'
import { DemoScheduler } from './demo-scheduler.js'
import type { SimulationEventPublisher } from './simulation-publisher.js'
import { tryGetSocketServer } from '../sockets/socket-server.js'

export const publish: SimulationEventPublisher = (event) => {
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
  nativeStream.publish(event)
  if (event.type === 'ball.committed') commentaryWorker.signal()
}

export const demoScheduler = new DemoScheduler(
  env.DEMO_SIMULATION_INTERVAL_MS, new NormalRandomGenerator(), publish,
  cycle => tryGetSocketServer()?.emit('demo:cycle', cycle),
)

export const simulationManager = new SimulationManager(
  new MatchPersistenceService(),
  new NormalRandomGenerator(),
  publish,
  undefined,
  env.SIMULATION_INTERVAL_MS,
  env.INNINGS_BREAK_MS,
)
