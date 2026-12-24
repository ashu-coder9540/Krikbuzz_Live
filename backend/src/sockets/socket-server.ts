import type { Server as HttpServer } from 'node:http'
import { Server } from 'socket.io'
import { env } from '../config/env.js'

export interface ConnectionPong {
  ok: true
  serverTimestamp: string
}

export interface ClientToServerEvents {
  'connection:ping': (
    acknowledge: (response: ConnectionPong) => void,
  ) => void
}

export interface ServerToClientEvents {
  'connection:ready': (payload: { serverTimestamp: string }) => void
}

export interface InterServerEvents {}

export interface SocketData {
  connectedAt: string
}

export type KrikbuzzSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>

let socketServer: KrikbuzzSocketServer | null = null
let socketHttpServer: HttpServer | null = null
let closePromise: Promise<void> | null = null

function allowedOrigins(): string[] {
  const configured = env.SOCKET_ALLOWED_ORIGINS
    ? env.SOCKET_ALLOWED_ORIGINS
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [env.CLIENT_URL]
  return [...new Set(configured)]
}

export function initializeSocketServer(httpServer: HttpServer): KrikbuzzSocketServer {
  if (socketServer) {
    if (socketHttpServer !== httpServer) {
      throw new Error('Socket.IO server is already initialized with another HTTP server')
    }
    return socketServer
  }

  const origins = allowedOrigins()
  const server = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin: origins,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['polling', 'websocket'],
    allowEIO3: false,
    maxHttpBufferSize: 1_000_000,
    pingInterval: env.SOCKET_PING_INTERVAL_MS,
    pingTimeout: env.SOCKET_PING_TIMEOUT_MS,
  })

  server.use((socket, next) => {
    if (server.engine.clientsCount > env.SOCKET_MAX_CONNECTIONS) {
      next(new Error('Too many active connections'))
      return
    }
    socket.data.connectedAt = new Date().toISOString()
    next()
  })

  server.on('connection', (socket) => {
    console.info(`Socket connected: ${socket.id}`)
    socket.emit('connection:ready', {
      serverTimestamp: socket.data.connectedAt,
    })

    socket.on('connection:ping', (acknowledge) => {
      acknowledge({
        ok: true,
        serverTimestamp: new Date().toISOString(),
      })
    })

    socket.on('disconnect', (reason) => {
      console.info(`Socket disconnected: ${socket.id} (${reason})`)
    })
  })

  socketServer = server
  socketHttpServer = httpServer
  closePromise = null
  return server
}

export function tryGetSocketServer(): KrikbuzzSocketServer | null {
  return socketServer
}

export function getSocketServer(): KrikbuzzSocketServer {
  if (!socketServer) {
    throw new Error('Socket.IO server is not initialized')
  }
  return socketServer
}

export async function closeSocketServer(): Promise<void> {
  if (closePromise) {
    await closePromise
    return
  }
  if (!socketServer) {
    return
  }

  const server = socketServer
  closePromise = new Promise<void>((resolve) => {
    server.disconnectSockets(true)
    server.close(() => resolve())
  })

  await closePromise
  socketServer = null
  socketHttpServer = null
  closePromise = null
}
