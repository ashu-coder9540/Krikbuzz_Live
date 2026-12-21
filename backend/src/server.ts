import 'dotenv/config'
import type { Server } from 'node:http'
import mongoose from 'mongoose'
import app from './app.js'
import { connectDB } from './config/db.js'

const port = Number.parseInt(process.env.PORT ?? '5000', 10)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port between 1 and 65535')
}

let httpServer: Server | undefined
let shutdownStarted = false

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shutdownStarted) {
    return
  }

  shutdownStarted = true
  console.info(`${signal} received. Shutting down gracefully.`)

  let shutdownFailed = false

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

  httpServer = app.listen(port, () => {
    console.info(`Krikbuzz Live API listening on port ${port}`)
  })
}

void startServer().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup error'
  console.error(`Backend startup failed: ${message}`)
  process.exitCode = 1
})
