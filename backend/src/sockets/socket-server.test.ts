import 'dotenv/config'
import { createServer, type Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import request from 'supertest'
import { io as createSocketClient, type Socket as ClientSocket } from 'socket.io-client'
import { afterEach, describe, expect, it } from 'vitest'
import app from '../app.js'
import {
  closeSocketServer,
  initializeSocketServer,
  tryGetSocketServer,
  type ConnectionPong,
} from './socket-server.js'

let httpServer: HttpServer | undefined
let client: ClientSocket | undefined

afterEach(async () => {
  if (client?.connected) {
    client.disconnect()
  }
  client = undefined

  await closeSocketServer()

  if (httpServer?.listening) {
    await new Promise<void>((resolve, reject) => {
      httpServer?.close((error) => {
        if (error) reject(error)
        else resolve()
      })
    })
  }
  httpServer = undefined
})

async function listen(): Promise<string> {
  httpServer = createServer(app)
  initializeSocketServer(httpServer)

  await new Promise<void>((resolve, reject) => {
    httpServer?.once('error', reject)
    httpServer?.listen(0, '127.0.0.1', () => resolve())
  })

  const address = httpServer.address() as AddressInfo
  return `http://127.0.0.1:${address.port}`
}

describe('Socket.IO server setup', () => {
  it('initializes once and preserves the Express root route', async () => {
    const url = await listen()
    expect(tryGetSocketServer()).not.toBeNull()

    const second = initializeSocketServer(httpServer!)
    expect(second).toBe(tryGetSocketServer())

    const response = await request(app).get('/')
    expect(response.status).toBe(200)
    expect(response.body.message).toBe('Krikbuzz Live API is running')
  })

  it('accepts an anonymous client and acknowledges ping/pong', async () => {
    const url = await listen()
    client = createSocketClient(url, {
      transports: ['websocket'],
      reconnection: false,
    })

    await new Promise<void>((resolve, reject) => {
      client?.once('connect', () => resolve())
      client?.once('connect_error', reject)
    })

    const pong = await new Promise<{
      ok: true
      serverTimestamp: string
    }>((resolve, reject) => {
      client?.timeout(1_000).emit(
        'connection:ping',
        (error: Error | null, response: ConnectionPong) => {
          if (error) reject(error)
          else resolve(response)
        },
      )
    })

    expect(pong.ok).toBe(true)
    expect(new Date(pong.serverTimestamp).toISOString()).toBe(pong.serverTimestamp)

    client.disconnect()
    await new Promise<void>((resolve) => {
      if (!client?.connected) resolve()
      else client.once('disconnect', () => resolve())
    })
  })

  it('closes the socket server and is safe to close twice', async () => {
    await listen()
    await closeSocketServer()
    await closeSocketServer()

    expect(tryGetSocketServer()).toBeNull()
  })
})
