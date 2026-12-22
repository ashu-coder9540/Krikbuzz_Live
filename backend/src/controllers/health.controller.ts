import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

export const getHealth: RequestHandler = (_request, response) => {
  const databaseConnected = mongoose.connection.readyState === 1

  response.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    message: databaseConnected ? 'Health check passed' : 'Database unavailable',
    data: {
      application: 'ok',
      database: databaseConnected ? 'connected' : 'disconnected',
      uptimeSeconds: process.uptime(),
      timestamp: new Date().toISOString(),
    },
    ...(databaseConnected ? {} : { errors: [] }),
  })
}
