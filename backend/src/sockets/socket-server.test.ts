import 'dotenv/config'
import { createServer, type Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import request from 'supertest'
import { io as createSocketClient, type Socket as ClientSocket } from 'socket.io-client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import app from '../app.js'
import { Match } from '../models/match.model.js'
import {
  closeSocketServer,
  initializeSocketServer,
  tryGetSocketServer,
  type ConnectionPong,
} from './socket-server.js'
import { matchRoomName, normalizeMatchId } from './match-room.js'
import { matchBroadcaster } from './match-broadcaster.js'

let httpServer: HttpServer | undefined
const clients: ClientSocket[] = []

afterEach(async () => {
  for (const client of clients) {
    if (client.connected) {
      client.disconnect()
    }
  }
  clients.length = 0
  vi.restoreAllMocks()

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

function mockExistingMatches(matchIds: string[]): void {
  const existing = new Set(matchIds)
  vi.spyOn(Match, 'exists').mockImplementation((filter: unknown) => {
    const matchId = String((filter as { _id: unknown })._id)
    return {
      select: () => ({
        lean: () => ({
          exec: async () =>
            existing.has(matchId) ? { _id: matchId } : null,
        }),
      }),
    } as never
  })
}

async function connectClient(url: string): Promise<ClientSocket> {
  const client = createSocketClient(url, {
    transports: ['websocket'],
    reconnection: false,
  })
  clients.push(client)
  await new Promise<void>((resolve, reject) => {
    client.once('connect', () => resolve())
    client.once('connect_error', reject)
  })
  return client
}

function emitAck(
  client: ClientSocket,
  event: 'match:join' | 'match:leave' | 'test:room-broadcast',
  payload: unknown,
): Promise<any> {
  return new Promise((resolve, reject) => {
    client.timeout(1_000).emit(event, payload, (error: Error | null, response: any) => {
      if (error) reject(error)
      else resolve(response)
    })
  })
}

describe('Socket.IO server setup', () => {
  it('normalizes match IDs and builds the centralized match room name', () => {
    const matchId = '507f1f77bcf86cd799439011'
    expect(normalizeMatchId(`  ${matchId}  `)).toBe(matchId)
    expect(normalizeMatchId('bad-id')).toBeNull()
    expect(matchRoomName(matchId)).toBe(`match:${matchId}`)
    expect(() => matchRoomName('bad-id')).toThrow(
      'A valid MongoDB Match ObjectId is required',
    )
  })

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
    const client = createSocketClient(url, {
      transports: ['websocket'],
      reconnection: false,
    })
    clients.push(client)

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

  it('joins and leaves match rooms with idempotent acknowledgements', async () => {
    const matchId = '507f1f77bcf86cd799439011'
    mockExistingMatches([matchId])
    const url = await listen()
    const client = await connectClient(url)

    const joined = await emitAck(client, 'match:join', { matchId })
    expect(joined).toEqual({
      success: true,
      data: { matchId, room: `match:${matchId}` },
    })

    const duplicate = await emitAck(client, 'match:join', { matchId })
    expect(duplicate.success).toBe(true)

    const left = await emitAck(client, 'match:leave', { matchId })
    expect(left).toEqual({
      success: true,
      data: { matchId, room: `match:${matchId}` },
    })

    const duplicateLeave = await emitAck(client, 'match:leave', { matchId })
    expect(duplicateLeave.success).toBe(true)
  })

  it('rejects malformed, invalid and nonexistent match subscriptions', async () => {
    const nonexistentId = '507f1f77bcf86cd799439099'
    mockExistingMatches([])
    const url = await listen()
    const client = await connectClient(url)

    expect((await emitAck(client, 'match:join', null)).error.code)
      .toBe('INVALID_PAYLOAD')
    expect((await emitAck(client, 'match:join', { matchId: 'bad-id' })).error.code)
      .toBe('INVALID_MATCH_ID')
    expect((await emitAck(client, 'match:join', { matchId: nonexistentId })).error.code)
      .toBe('MATCH_NOT_FOUND')
  })

  it('allows multiple subscriptions and enforces the subscription limit', async () => {
    const matchIds = Array.from({ length: 12 }, (_, index) =>
      `507f1f77bcf86cd799439${String(index).padStart(3, '0')}`,
    )
    mockExistingMatches(matchIds)
    const url = await listen()
    const client = await connectClient(url)

    const tenJoins = await Promise.all(
      matchIds.slice(0, 10).map((matchId) =>
        emitAck(client, 'match:join', { matchId }),
      ),
    )
    expect(tenJoins.every((ack) => ack.success)).toBe(true)

    const eleventh = await emitAck(
      client,
      'match:join',
      { matchId: matchIds[10] },
    )
    expect(eleventh.error.code).toBe('SUBSCRIPTION_LIMIT')

    const duplicateConcurrent = await Promise.all([
      emitAck(client, 'match:join', { matchId: matchIds[11] }),
      emitAck(client, 'match:join', { matchId: matchIds[11] }),
    ])
    expect(duplicateConcurrent[0].error.code).toBe('SUBSCRIPTION_LIMIT')
    expect(duplicateConcurrent[1].error.code).toBe('SUBSCRIPTION_LIMIT')
  })

  it('enforces the subscription limit across concurrent joins', async () => {
    const matchIds = Array.from({ length: 12 }, (_, index) =>
      `507f1f77bcf86cd799439${String(index + 100).padStart(3, '0')}`,
    )
    mockExistingMatches(matchIds)
    const url = await listen()
    const client = await connectClient(url)

    const responses = await Promise.all(
      matchIds.map((matchId) =>
        emitAck(client, 'match:join', { matchId }),
      ),
    )
    expect(responses.filter((ack) => ack.success)).toHaveLength(10)
    expect(responses.filter((ack) => ack.error?.code === 'SUBSCRIPTION_LIMIT'))
      .toHaveLength(2)
  })

  it('rate limits repeated match events', async () => {
    const url = await listen()
    const client = await connectClient(url)

    const responses: any[] = []
    for (let index = 0; index < 31; index += 1) {
      responses.push(await emitAck(client, 'match:join', null))
    }
    expect(responses.filter((ack) => ack.error?.code === 'RATE_LIMITED').length)
      .toBeGreaterThan(0)
  })

  it('isolates test room broadcasts and stops delivery after leaving', async () => {
    const matchA = '507f1f77bcf86cd799439111'
    const matchB = '507f1f77bcf86cd799439222'
    mockExistingMatches([matchA, matchB])
    const url = await listen()
    const clientA = await connectClient(url)
    const clientB = await connectClient(url)

    expect((await emitAck(clientA, 'match:join', { matchId: matchA })).success)
      .toBe(true)
    expect((await emitAck(clientB, 'match:join', { matchId: matchB })).success)
      .toBe(true)

    let bReceived = 0
    clientB.on('test:room-message', () => {
      bReceived += 1
    })
    await emitAck(clientA, 'test:room-broadcast', {
      matchId: matchA,
      message: 'room-a-only',
    })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(bReceived).toBe(0)

    expect((await emitAck(clientB, 'match:join', { matchId: matchA })).success)
      .toBe(true)
    let aReceived = 0
    clientA.on('test:room-message', () => {
      aReceived += 1
    })
    expect((await emitAck(clientA, 'match:leave', { matchId: matchA })).success)
      .toBe(true)
    await emitAck(clientB, 'test:room-broadcast', {
      matchId: matchA,
      message: 'client-a-left',
    })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(aReceived).toBe(0)
  })

  it('cleans subscriptions after disconnect', async () => {
    const matchId = '507f1f77bcf86cd799439333'
    mockExistingMatches([matchId])
    const url = await listen()
    const client = await connectClient(url)
    expect((await emitAck(client, 'match:join', { matchId })).success).toBe(true)

    const socketId = client.id
    if (!socketId) throw new Error('Connected socket ID is unavailable')
    const server = tryGetSocketServer()
    expect(server?.sockets.adapter.rooms.get(`match:${matchId}`)?.has(socketId))
      .toBe(true)

    client.disconnect()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(server?.sockets.adapter.rooms.get(`match:${matchId}`)?.has(socketId))
      .not.toBe(true)
  })

  it('broadcasts committed delivery snapshots only to the match room', async () => {
    const matchId = '507f1f77bcf86cd799439444'
    const otherMatchId = '507f1f77bcf86cd799439445'
    mockExistingMatches([matchId, otherMatchId])
    const url = await listen()
    const clientA = await connectClient(url)
    const clientB = await connectClient(url)
    const unrelatedClient = await connectClient(url)

    expect((await emitAck(clientA, 'match:join', { matchId })).success).toBe(true)
    expect((await emitAck(clientB, 'match:join', { matchId })).success).toBe(true)
    expect((await emitAck(unrelatedClient, 'match:join', { matchId: otherMatchId })).success)
      .toBe(true)

    const ballPayloads: any[] = []
    const scorePayloads: any[] = []
    const wicketPayloads: any[] = []
    const overPayloads: any[] = []
    const inningsPayloads: any[] = []
    const completePayloads: any[] = []

    for (const client of [clientA, clientB]) {
      client.on('match:ball', (payload) => ballPayloads.push(payload))
      client.on('match:score:update', (payload) => scorePayloads.push(payload))
      client.on('match:wicket', (payload) => wicketPayloads.push(payload))
      client.on('match:over:complete', (payload) => overPayloads.push(payload))
      client.on('match:innings:complete', (payload) => inningsPayloads.push(payload))
      client.on('match:complete', (payload) => completePayloads.push(payload))
    }

    let unrelatedReceived = 0
    unrelatedClient.on('match:ball', () => {
      unrelatedReceived += 1
    })

    const batterId = '507f1f77bcf86cd799439501'
    const bowlerId = '507f1f77bcf86cd799439502'
    const innings = {
      inningsNumber: 2 as const,
      battingTeam: matchId,
      bowlingTeam: otherMatchId,
      runs: 101,
      wickets: 10,
      legalBalls: 6,
      striker: null,
      nonStriker: null,
      currentBowler: bowlerId,
      previousBowler: null,
      extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      battingStats: [],
      bowlingStats: [],
      target: 101,
      isCompleted: true,
      battingOrder: [batterId],
      nextBatterIndex: 1,
      currentOverBowlerRuns: 0,
      currentOverLegalBalls: 0,
    }

    matchBroadcaster.publish({
      type: 'ball.committed',
      matchId,
      result: {
        match: {
          matchId,
          format: 'T20',
          status: 'completed',
          teamA: matchId,
          teamB: otherMatchId,
          teamAPlayingXI: [batterId],
          teamBPlayingXI: [bowlerId],
          innings: [
            {
              inningsNumber: 1,
              battingTeam: matchId,
              bowlingTeam: otherMatchId,
              runs: 100,
              wickets: 10,
              legalBalls: 120,
              striker: null,
              nonStriker: null,
              currentBowler: null,
              previousBowler: null,
              extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
              battingStats: [],
              bowlingStats: [],
              target: null,
              isCompleted: true,
              battingOrder: [batterId],
              nextBatterIndex: 1,
              currentOverBowlerRuns: 0,
              currentOverLegalBalls: 0,
            },
            innings,
          ],
          currentInnings: null,
          maxOvers: 20,
          lastEventSequence: 121,
          result: {
            type: 'win',
            winnerTeamId: matchId,
            summary: 'Match completed',
          },
        },
        event: {
          sequenceNumber: 121,
          inningsNumber: 2,
          overNumber: 0,
          ballNumber: 1,
          batterId,
          bowlerId,
          runsOffBat: 1,
          extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
          totalRuns: 1,
          isLegalDelivery: true,
          wicket: {
            isWicket: true,
            dismissalType: 'bowled',
            dismissedPlayerId: batterId,
          },
          commentary: 'A wicket completes the chase.',
        },
        eventDocumentId: 'event-document-id',
        matchVersion: 55,
        timestamp: '2026-12-24T18:30:00.000Z',
        inningsCompleted: true,
        matchCompleted: true,
      },
    })

    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(ballPayloads).toHaveLength(2)
    expect(scorePayloads).toHaveLength(2)
    expect(wicketPayloads).toHaveLength(2)
    expect(overPayloads).toHaveLength(2)
    expect(inningsPayloads).toHaveLength(2)
    expect(completePayloads).toHaveLength(2)
    expect(ballPayloads[0]).toMatchObject({
      matchId,
      eventId: `sim-${matchId}-121`,
      matchVersion: 55,
      sequenceNumber: 121,
      inningsNumber: 2,
      deliveryNotation: '0.1',
      commentary: 'A wicket completes the chase.',
    })
    expect(scorePayloads[0]).toMatchObject({
      matchId,
      matchVersion: 55,
      sequenceNumber: 121,
      status: 'completed',
    })
    expect(unrelatedReceived).toBe(0)
  })

  it('broadcasts pause resume cancel lifecycle status updates in the match room', async () => {
    const matchId = '507f1f77bcf86cd799439446'
    mockExistingMatches([matchId])
    const url = await listen()
    const client = await connectClient(url)
    expect((await emitAck(client, 'match:join', { matchId })).success).toBe(true)

    const statuses: any[] = []
    client.on('match:status:update', (payload) => statuses.push(payload))

    matchBroadcaster.publishLifecycle(matchId, 'paused', 20)
    matchBroadcaster.publishLifecycle(matchId, 'live', 21)
    matchBroadcaster.publishLifecycle(matchId, 'cancelled', 22)
    await new Promise((resolve) => setTimeout(resolve, 100))

    expect(statuses.map((payload) => payload.status)).toEqual([
      'paused',
      'live',
      'cancelled',
    ])
    expect(statuses.every((payload) =>
      payload.matchId === matchId &&
      payload.sequenceNumber === null &&
      typeof payload.matchVersion === 'number'
    )).toBe(true)
  })

  it('broadcasts wide deliveries with non-legal ball metadata', async () => {
    const matchId = '507f1f77bcf86cd799439447'
    mockExistingMatches([matchId])
    const url = await listen()
    const client = await connectClient(url)
    expect((await emitAck(client, 'match:join', { matchId })).success).toBe(true)

    const balls: any[] = []
    client.on('match:ball', (payload) => balls.push(payload))

    matchBroadcaster.publish({
      type: 'ball.committed',
      matchId,
      result: {
        match: {
          matchId,
          format: 'T20',
          status: 'live',
          teamA: matchId,
          teamB: '507f1f77bcf86cd799439448',
          teamAPlayingXI: [],
          teamBPlayingXI: [],
          innings: [{
            inningsNumber: 1,
            battingTeam: matchId,
            bowlingTeam: '507f1f77bcf86cd799439448',
            runs: 1,
            wickets: 0,
            legalBalls: 0,
            striker: null,
            nonStriker: null,
            currentBowler: null,
            previousBowler: null,
            extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
            battingStats: [],
            bowlingStats: [],
            target: null,
            isCompleted: false,
            battingOrder: [],
            nextBatterIndex: 0,
            currentOverBowlerRuns: 0,
            currentOverLegalBalls: 0,
          }],
          currentInnings: 1,
          maxOvers: 20,
          lastEventSequence: 1,
          result: { type: null, winnerTeamId: null, summary: '' },
        },
        event: {
          sequenceNumber: 1,
          inningsNumber: 1,
          overNumber: 0,
          ballNumber: 1,
          batterId: '507f1f77bcf86cd799439449',
          bowlerId: '507f1f77bcf86cd799439450',
          runsOffBat: 0,
          extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
          totalRuns: 1,
          isLegalDelivery: false,
          wicket: { isWicket: false },
          commentary: 'Wide delivery.',
        },
        eventDocumentId: 'wide-event-document',
        matchVersion: 7,
        timestamp: '2026-12-24T18:31:00.000Z',
        inningsCompleted: false,
        matchCompleted: false,
      },
    })

    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(balls).toHaveLength(1)
    expect(balls[0]).toMatchObject({
      matchId,
      matchVersion: 7,
      sequenceNumber: 1,
      isLegalDelivery: false,
      extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
      totalRuns: 1,
      commentary: 'Wide delivery.',
    })
  })
})
