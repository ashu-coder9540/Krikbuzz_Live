import { env } from '../config/env.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { NormalRandomGenerator } from './random-generator.js'
import { SimulationManager } from './simulation-manager.js'

export const simulationManager = new SimulationManager(
  new MatchPersistenceService(),
  new NormalRandomGenerator(),
  undefined,
  undefined,
  env.SIMULATION_INTERVAL_MS,
  env.INNINGS_BREAK_MS,
)
