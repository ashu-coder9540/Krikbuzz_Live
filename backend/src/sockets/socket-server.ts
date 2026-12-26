import type { Server as HttpServer } from 'node:http'
import type { Evaluation, PointsUpdate } from './prediction-notifications.js'
import { Server } from 'socket.io'
import { z } from 'zod'
import { env } from '../config/env.js'
import { Match } from '../models/match.model.js'
import { authenticateSocket, bindSocketSession, type SocketUser } from './socket-auth.js'
import { matchRoomName, normalizeMatchId } from './match-room.js'
import type {
  MatchBallPayload,
  MatchCompletePayload,
  MatchInningsCompletePayload,
  MatchOverCompletePayload,
  MatchScoreUpdatePayload,
  MatchStatusUpdatePayload,
  MatchWicketPayload,
} from './match-broadcast.types.js'

export interface ConnectionPong {
  ok: true
  serverTimestamp: string
}

export interface MatchSubscriptionAck {
  success: boolean
  data?: {
    matchId: string
    room: string
  }
  error?: {
    code: string
    message: string
  }
}

export interface TestRoomBroadcastAck {
  success: boolean
  error?: {
    code: string
    message: string
  }
}

export type MatchJoinResult =
  | { success: true }
  | { success: false; code: string; message: string }

export interface ClientToServerEvents {
  'connection:ping': (
    acknowledge: (response: ConnectionPong) => void,
  ) => void
  'match:join': (
    payload: unknown,
    acknowledge: (response: MatchSubscriptionAck) => void,
  ) => void
  'match:leave': (
    payload: unknown,
    acknowledge: (response: MatchSubscriptionAck) => void,
  ) => void
  'test:room-broadcast': (
    payload: unknown,
    acknowledge: (response: TestRoomBroadcastAck) => void,
  ) => void
}

export interface ServerToClientEvents {
  'match:chat:message': (payload: import('../services/chat.service.js').PublicMessage) => void
  'match:commentary:update': (payload: {
    matchId: string; cycleId: string; sequenceNumber: number; seq: number
    commentary: string; commentarySource: 'AI' | 'fallback'
  }) => void
  'demo:cycle': (payload: { matchId: string, cycle: number, streamSequence: number }) => void
  'leaderboard:updated': (payload: { matchId: string }) => void
  'prediction:evaluated': (payload: Evaluation) => void
  'prediction:points:updated': (payload: PointsUpdate) => void
  'auth:expired': () => void
  'connection:ready': (payload: { serverTimestamp: string }) => void
  'match:score:update': (payload: MatchScoreUpdatePayload) => void
  'match:ball': (payload: MatchBallPayload) => void
  'match:wicket': (payload: MatchWicketPayload) => void
  'match:over:complete': (payload: MatchOverCompletePayload) => void
  'match:innings:complete': (payload: MatchInningsCompletePayload) => void
  'match:status:update': (payload: MatchStatusUpdatePayload) => void
  'match:complete': (payload: MatchCompletePayload) => void
  'test:room-message': (payload: {
    matchId: string
    room: string
    message: string
  }) => void
}

export type InterServerEvents = Record<never, never>

export interface SocketData {
  user: SocketUser | null
  connectedAt: string
  matchSubscriptions: Set<string>
  matchJoinPromises: Map<string, Promise<MatchJoinResult>>
  matchEventWindows: Map<string, { startedAt: number; count: number }>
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

export function allowedOrigins(): string[] {
  const configured = env.SOCKET_ALLOWED_ORIGINS
    ? env.SOCKET_ALLOWED_ORIGINS
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [env.CLIENT_URL]
  return [...new Set(configured)]
}

const matchPayloadSchema = z
  .object({
    matchId: z.string().trim().min(1),
  })
  .strict()

const testBroadcastPayloadSchema = z
  .object({
    matchId: z.string().trim().min(1),
    message: z.string().trim().min(1).max(500),
  })
  .strict()

function errorAck(code: string, message: string): MatchSubscriptionAck {
  return { success: false, error: { code, message } }
}

function testErrorAck(code: string, message: string): TestRoomBroadcastAck {
  return { success: false, error: { code, message } }
}

function acknowledgeJoin(
  matchId: string,
  room: string,
): MatchSubscriptionAck {
  return { success: true, data: { matchId, room } }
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
    destroyUpgrade: false, // The native /ws handler owns other upgrade paths.
    cors: {
      origin: origins,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['polling', 'websocket'],
    allowRequest: (request, done) => {
      const origin = request.headers.origin
      done(null, origin === undefined || origins.includes(origin))
    },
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
    socket.data.matchSubscriptions = new Set<string>()
    socket.data.matchJoinPromises = new Map<
      string,
      Promise<MatchJoinResult>
    >()
    socket.data.matchEventWindows = new Map<string, { startedAt: number; count: number }>()
    next()
  })

  server.use(authenticateSocket)
  server.on('connection', (socket) => {
    bindSocketSession(socket)
    if (!socket.connected) return
    console.info(`Socket connected: ${socket.id}`)
    socket.emit('connection:ready', {
      serverTimestamp: socket.data.connectedAt,
    })

    socket.on('connection:ping', (acknowledge) => {
      if (typeof acknowledge !== 'function') return
      acknowledge({
        ok: true,
        serverTimestamp: new Date().toISOString(),
      })
    })

    const isRateLimited = (eventName: string): boolean => {
      const now = Date.now()
      const current = socket.data.matchEventWindows.get(eventName)
      if (
        !current ||
        now - current.startedAt >= env.SOCKET_MATCH_EVENT_WINDOW_MS
      ) {
        socket.data.matchEventWindows.set(eventName, { startedAt: now, count: 1 })
        return false
      }
      if (current.count >= env.SOCKET_MATCH_EVENT_MAX) {
        return true
      }
      current.count += 1
      return false
    }

    socket.on('match:join', async (payload, acknowledge) => {
      if (typeof acknowledge !== 'function') return
      if (isRateLimited('match:join')) {
        acknowledge(errorAck(
          'RATE_LIMITED',
          'Match subscription requests are temporarily rate limited',
        ))
        return
      }

      const parsed = matchPayloadSchema.safeParse(payload)
      if (!parsed.success) {
        acknowledge(errorAck(
          'INVALID_PAYLOAD',
          'Payload must contain only a valid matchId string',
        ))
        return
      }

      const matchId = normalizeMatchId(parsed.data.matchId)
      if (!matchId) {
        acknowledge(errorAck(
          'INVALID_MATCH_ID',
          'A valid MongoDB ObjectId is required',
        ))
        return
      }

      const room = matchRoomName(matchId)
      if (socket.data.matchSubscriptions.has(matchId)) {
        acknowledge(acknowledgeJoin(matchId, room))
        return
      }

      const pending = socket.data.matchJoinPromises.get(matchId)
      if (pending) {
        const joined = await pending
        acknowledge(joined.success
          ? acknowledgeJoin(matchId, room)
          : errorAck(joined.code, joined.message))
        return
      }

      if (
        socket.data.matchSubscriptions.size +
          socket.data.matchJoinPromises.size >=
        env.SOCKET_MATCH_SUBSCRIPTION_LIMIT
      ) {
        acknowledge(errorAck(
          'SUBSCRIPTION_LIMIT',
          'Match subscription limit reached',
        ))
        return
      }

      const joinPromise = (async (): Promise<MatchJoinResult> => {
        try {
          const match = await Match.exists(matchId === 'demo' ? { demoCycle: { $exists: true } } : { _id: matchId })
            .select('_id')
            .lean()
            .exec()
          if (!match) {
            return { success: false, code: 'MATCH_NOT_FOUND', message: 'Match not found' }
          }
          if (!socket.connected) {
            return { success: false, code: 'SOCKET_DISCONNECTED', message: 'Socket disconnected during subscription' }
          }
          await socket.join(room)
          socket.data.matchSubscriptions.add(matchId)
          return { success: true }
        } catch {
          console.error('Match join failed', {
            socketId: socket.id,
            matchId,
          })
          return { success: false, code: 'INTERNAL_ERROR', message: 'Unable to join match room' }
        }
      })()

      socket.data.matchJoinPromises.set(matchId, joinPromise)
      const joined = await joinPromise
      if (socket.data.matchJoinPromises.get(matchId) === joinPromise) {
        socket.data.matchJoinPromises.delete(matchId)
      }

      acknowledge(joined.success
        ? acknowledgeJoin(matchId, room)
        : errorAck(joined.code, joined.message))
    })

    socket.on('match:leave', async (payload, acknowledge) => {
      if (typeof acknowledge !== 'function') return
      if (isRateLimited('match:leave')) {
        acknowledge(errorAck(
          'RATE_LIMITED',
          'Match leave requests are temporarily rate limited',
        ))
        return
      }

      const parsed = matchPayloadSchema.safeParse(payload)
      if (!parsed.success) {
        acknowledge(errorAck(
          'INVALID_PAYLOAD',
          'Payload must contain only a valid matchId string',
        ))
        return
      }

      const matchId = normalizeMatchId(parsed.data.matchId)
      if (!matchId) {
        acknowledge(errorAck(
          'INVALID_MATCH_ID',
          'A valid MongoDB ObjectId is required',
        ))
        return
      }

      const room = matchRoomName(matchId)
      const pending = socket.data.matchJoinPromises.get(matchId)
      if (pending) {
        await pending
      }
      await socket.leave(room)
      socket.data.matchSubscriptions.delete(matchId)
      acknowledge(acknowledgeJoin(matchId, room))
    })

    if (env.NODE_ENV === 'test') {
      socket.on('test:room-broadcast', (payload, acknowledge) => {
        if (typeof acknowledge !== 'function') return
        const parsed = testBroadcastPayloadSchema.safeParse(payload)
        if (!parsed.success) {
          acknowledge(testErrorAck(
            'INVALID_PAYLOAD',
            'Test room broadcast payload is invalid',
          ))
          return
        }

        const matchId = normalizeMatchId(parsed.data.matchId)
        if (!matchId) {
          acknowledge(testErrorAck(
            'INVALID_MATCH_ID',
            'A valid MongoDB ObjectId is required',
          ))
          return
        }

        const room = matchRoomName(matchId)
        if (!socket.rooms.has(room)) {
          acknowledge(testErrorAck(
            'NOT_SUBSCRIBED',
            'Socket is not subscribed to this match room',
          ))
          return
        }

        server.to(room).emit('test:room-message', {
          matchId,
          room,
          message: parsed.data.message,
        })
        acknowledge({ success: true })
      })
    }

    socket.on('disconnect', (reason) => {
      socket.data.matchSubscriptions.clear()
      socket.data.matchJoinPromises.clear()
      socket.data.matchEventWindows.clear()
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
    // Let the transport close so clients can reconnect after a restart.
    // An explicit namespace disconnect disables Socket.IO's automatic retry.
    server.close(() => resolve())
  })

  await closePromise
  socketServer = null
  socketHttpServer = null
  closePromise = null
}
