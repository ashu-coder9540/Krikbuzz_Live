import 'dotenv/config'
import { createServer, type Server } from 'node:http'
import mongoose from 'mongoose'
import { commentaryWorker } from './services/ai/commentary.js'
import { settlementWorker } from './services/settlement-worker.js'
import { ChatMessage } from './models/chat-message.model.js'
import { PointsLedger } from './models/points-ledger.model.js'
import { Prediction } from './models/prediction.model.js'
import { PredictionOpportunity } from './models/prediction-opportunity.model.js'
import { nativeStream } from './sockets/native-stream.js'
import app from './app.js'
import { connectDB } from './config/db.js'
import { aiConfig, env } from './config/env.js'
import { Match } from './models/match.model.js'
import { BallEvent } from './models/ball-event.model.js'
import { Team } from './models/team.model.js'
import { Player } from './models/player.model.js'
import { demoScheduler, simulationManager } from './simulator/simulation-runtime.js'
import {
  closeSocketServer,
  initializeSocketServer,
} from './sockets/socket-server.js'

let httpServer: Server | undefined
let shutdownStarted = false

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shutdownStarted) {
    return
  }

  shutdownStarted = true
  console.info(`${signal} received. Shutting down gracefully.`)

  let shutdownFailed = false
  try {
    await Promise.all([demoScheduler.stop(), simulationManager.stopAll()])
  } catch {
    console.error('Simulation scheduler failed to stop cleanly')
    shutdownFailed = true
  }

  await commentaryWorker.stop()
  await settlementWorker.stop()

  try {
    await nativeStream.close()
    await closeSocketServer()
  } catch {
    console.error('Socket.IO server failed to close cleanly')
    shutdownFailed = true
  }

  if (httpServer) {
    if (!httpServer.listening) {
      console.info('HTTP server closed')
    }
  }

  if (httpServer?.listening) {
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
  if (aiConfig.error) console.warn('AI unavailable', aiConfig.error)
  await connectDB()
  // Admission depends on the unique indexes even on a fresh deployment.
  try {
    await Promise.all([Prediction.init(), PredictionOpportunity.init(), PointsLedger.init(),
      ChatMessage.init(), Match.init(), BallEvent.init(), Team.init(), Player.init()])
  } catch {
    await mongoose.disconnect()
    throw new Error('Could not initialize application indexes')
  }

  if (shutdownStarted) {
    await mongoose.disconnect()
    return
  }

  try {
    await demoScheduler.start()
  } catch (error) {
    await mongoose.disconnect()
    throw error
  }
  if (shutdownStarted) return
  httpServer = createServer(app)
  initializeSocketServer(httpServer)
  nativeStream.attach(httpServer)
  settlementWorker.start()
  commentaryWorker.start()

  httpServer.listen(env.PORT, '0.0.0.0', () => {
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
