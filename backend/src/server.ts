import 'dotenv/config'
import type { Server } from 'node:http'
import mongoose from 'mongoose'
import app from './app.js'
import { connectDB } from './config/db.js'
import { env } from './config/env.js'
import { MatchPersistenceService } from './services/match-persistence.service.js'
import { NormalRandomGenerator } from './simulator/random-generator.js'
import { SimulationManager } from './simulator/simulation-manager.js'

let httpServer: Server | undefined
let shutdownStarted = false
const simulationManager = new SimulationManager(
  new MatchPersistenceService(),
  new NormalRandomGenerator(),
  (event) => {
    if (event.type === 'simulation.error') {
      console.error('Match simulation error')
    }
  },
  undefined,
  env.SIMULATION_INTERVAL_MS,
  env.INNINGS_BREAK_MS,
)

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shutdownStarted) {
    return
  }

  shutdownStarted = true
  console.info(`${signal} received. Shutting down gracefully.`)

  let shutdownFailed = false
  try {
    await simulationManager.stopAll()
  } catch {
    console.error('Simulation scheduler failed to stop cleanly')
    shutdownFailed = true
  }

  if (httpServer) {
    try {
      await new Promise<void>((resolve, reject) => {
        httpServer?.close((error) => {
          if (error) {
            reject(error)
            return
          }

          resolve()
        })
      })
      console.info('HTTP server closed')
    } catch {
      console.error('HTTP server failed to close cleanly')
      shutdownFailed = true
    }
  }

  try {
    await mongoose.disconnect()
    console.info('MongoDB connection closed')
  } catch {
    console.error('MongoDB connection failed to close cleanly')
    shutdownFailed = true
  }

  if (shutdownFailed) {
    process.exitCode = 1
  }
}

process.on('SIGINT', () => {
  void shutdown('SIGINT')
})

process.on('SIGTERM', () => {
  void shutdown('SIGTERM')
})

async function startServer(): Promise<void> {
  await connectDB()

  if (shutdownStarted) {
    await mongoose.disconnect()
    return
  }

  httpServer = app.listen(env.PORT, () => {
    console.info(`Krikbuzz Live API listening on port ${env.PORT}`)
    void simulationManager.recoverPersistedMatches()
      .then((count) => {
        if (count > 0) {
          console.info(`Recovered ${count} persisted match simulator(s)`)
        }
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'Unknown recovery error'
        console.error(`Match simulator recovery failed: ${message}`)
      })
  })
}

void startServer().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup error'
  console.error(`Backend startup failed: ${message}`)
  process.exitCode = 1
})
