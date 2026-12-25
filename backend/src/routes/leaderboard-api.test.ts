import 'dotenv/config'
import { once } from 'node:events'
import { createServer } from 'node:http'
import mongoose, { Types } from 'mongoose'
import { io } from 'socket.io-client'
import request from 'supertest'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import app from '../app.js'
import { connectDB } from '../config/db.js'
import { env } from '../config/env.js'
import { Match } from '../models/match.model.js'
import { Prediction } from '../models/prediction.model.js'
import { PointsLedger } from '../models/points-ledger.model.js'
import { PredictionOpportunity } from '../models/prediction-opportunity.model.js'
import { BallEvent } from '../models/ball-event.model.js'
import { User } from '../models/user.model.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { PredictionEvaluator } from '../services/prediction-evaluation.service.js'
import { MatchSimulator } from '../simulator/match-simulator.js'
import { initializeSocketServer, closeSocketServer } from '../sockets/socket-server.js'
import type { PredictionStatus } from '../types/prediction.types.js'
import { generateAccessToken } from '../utils/jwt.js'

const id = () => new Types.ObjectId()
const [ada, ben, cam, dia, eva, idle] = [id(), id(), id(), id(), id(), id()] as const
const main = id()
const second = id()
const empty = id()
const live = id()
const ids = [main, second, empty, live]
const fans = [ada, ben, cam, dia, eva, idle]
const path = '/api/leaderboard'
const board = path + '/matches/' + main
const get = (url: string) => request(app).get(url)
const token = (user: Types.ObjectId) => generateAccessToken({
  id: String(user), email: user + '@example.com', role: 'user',
})
const mine = (url: string, user: Types.ObjectId) => get(url).set('Authorization', 'Bearer ' + token(user))
const timestamp = new Date('2026-01-01T00:00:00Z')
let sequence = 0

async function pick(userId: Types.ObjectId, status: PredictionStatus, points = 0, matchId = main, createdAt = timestamp) {
  const opportunityId = id()
  const prediction = await Prediction.create({
    userId, opportunityId, matchId, predictionType: 'NEXT_BALL', targetSequence: ++sequence,
    status, selection: 'DOT', actualOutcome: status === 'CORRECT' ? 'DOT' : status === 'INCORRECT' ? 'RUNS' : undefined,
    submittedAt: new Date(timestamp.getTime() - 5000), lockDeadline: timestamp,
    evaluatedAt: status === 'PENDING' ? undefined : timestamp, pointsAwarded: points,
  })
  if (status !== 'PENDING') {
    await PointsLedger.create({ userId, matchId, opportunityId, predictionId: prediction._id,
      points, reason: status, createdAt, scoringVersion: 1 })
  }
}

beforeAll(async () => {
  // Global ranks must be independent of parallel prediction suites and pre-existing test data.
  if (!env.MONGODB_TEST_URI) throw new Error('A separate test URI is required')
  const original = env.MONGODB_TEST_URI
  const uri = new URL(original)
  uri.pathname = '/board_test_' + id()
  try {
    env.MONGODB_TEST_URI = uri.toString()
    await connectDB()
  } finally {
    env.MONGODB_TEST_URI = original
  }
  await Promise.all([Prediction.init(), PredictionOpportunity.init(), PointsLedger.init(), Match.init(), User.init(), BallEvent.init()])
  await Promise.all(fans.map((_id, index) => User.create({
    _id, name: ['Ada', 'Ben', 'Cam', 'Dia', 'Eva', 'Idle'][index],
    email: _id + '@example.com', password: id().toString() + 'Aa!',
  })))
  for (const _id of ids) {
    await Match.create({ _id, title: 'Rank test', venue: 'QA stadium', teamA: id(), teamB: id(),
      teamAPlayingXI: Array.from({ length: 11 }, id), teamBPlayingXI: Array.from({ length: 11 }, id),
      scheduledAt: new Date(), createdBy: idle, simulationEnabled: true })
  }
  await pick(ada, 'CORRECT', 10)
  await pick(ada, 'CORRECT', 10)
  await pick(ada, 'INCORRECT')
  await pick(ada, 'PENDING')
  await pick(ada, 'VOID')
  await pick(ben, 'CORRECT', 10)
  await pick(cam, 'CORRECT', 10)
  await pick(dia, 'INCORRECT')
  await pick(eva, 'PENDING')
  await pick(cam, 'CORRECT', 100, second)
})

afterAll(async () => {
  if (mongoose.connection.readyState !== 1) return
  const filter = { matchId: { $in: ids } }
  await PointsLedger.deleteMany(filter)
  await Prediction.deleteMany(filter)
  await PredictionOpportunity.deleteMany(filter)
  await BallEvent.deleteMany(filter)
  await Match.deleteMany({ _id: { $in: ids } })
  await User.deleteMany({ _id: { $in: fans } })
  await mongoose.disconnect()
})

it('orders global ledger sums without multiplying prediction counts or awards', async () => {
  const { items, totalParticipants } = (await get(path).expect(200)).body.data
  expect(totalParticipants).toBe(5)
  expect(items.map((row: { totalPoints: number }) => row.totalPoints)).toEqual([110, 20, 10, 0, 0])
  expect(items[0]).toMatchObject({ displayName: 'Cam', totalPredictions: 2, rank: 1 })
})

it('isolates matches, assigns shared ranks and uses a stable final ID tie-break', async () => {
  const { items } = (await get(board).expect(200)).body.data
  expect(items.map((row: { rank: number }) => row.rank)).toEqual([1, 2, 2, 4, 4])
  expect(items.map((row: { displayName: string }) => row.displayName)).toEqual(['Ada', 'Ben', 'Cam', 'Dia', 'Eva'])
  expect(items[2]).toMatchObject({ totalPredictions: 1, totalPoints: 10 })
  // This fixture has only optional next-ball rewards. The competition board must exclude them.
  expect((await get('/api/matches/' + main + '/leaderboard').expect(200)).body.data.items).toEqual([])
})

it('rounds accuracy consistently and excludes pending and void picks', async () => {
  const { items } = (await get(board)).body.data
  expect(items[0]).toMatchObject({ totalPredictions: 5, correctPredictions: 2, incorrectPredictions: 1,
    pendingPredictions: 1, voidPredictions: 1, accuracyPercent: 66.67 })
  expect((await mine('/api/predictions/me/summary', ada)).body.data.accuracyPercent).toBe(66.67)
  expect(items[4]).toMatchObject({ accuracyPercent: 0, pendingPredictions: 1, totalPoints: 0 })
})

it('keeps global ranks before pagination and owner filters', async () => {
  const data = (await get(path + '?page=2&limit=2')).body.data
  expect(data.pagination).toEqual({ page: 2, limit: 2, totalPages: 3, hasMore: true })
  expect(data.items[0]).toMatchObject({ userId: String(ben), rank: 3 })
  expect((await mine(path + '/me', ben)).body.data.entry).toEqual(data.items[0])
  const page = (await get(board + '?page=2&limit=2')).body.data
  expect(page.items[0].rank).toBe(2)
  expect((await mine(board + '/me', cam)).body.data.entry).toEqual(page.items[0])
})

it('returns an empty page and null personal rank for no activity', async () => {
  const url = path + '/matches/' + empty
  expect((await get(url)).body.data).toMatchObject({ items: [], totalParticipants: 0, pagination: { totalPages: 0 } })
  for (const route of [url, path]) {
    expect((await mine(route + '/me', idle)).body.data.entry).toMatchObject({ rank: null, totalPoints: 0, accuracyPercent: 0 })
  }
})

it.each(['page=0', 'limit=51', 'page=1.5', 'page=1&page=2', 'limit[$gt]=1', 'sort=email', 'page=1000000'])(
  'rejects unsafe pagination %s', async query => { await get(path + '?' + query).expect(400) },
)

it('requires JWT, rejects spoofed identities and validates match existence', async () => {
  await get(path + '/me').expect(401)
  await get(board + '/me').expect(401)
  await mine(path + '/me?userId=' + ben, cam).expect(400)
  await get(path + '/matches/bad').expect(400)
  await get(path + '/matches/' + id()).expect(404)
  await mine(path + '/matches/' + id() + '/me', ben).expect(404)
  await request(app).post(path).send({ points: 200 }).expect(404)
})

it('returns only the public field allowlist', async () => {
  const { items } = (await get(path)).body.data
  expect(Object.keys(items[0]).sort()).toEqual(['userId', 'displayName', 'rank', 'totalPoints', 'totalPredictions',
    'pendingPredictions', 'voidPredictions', 'adjacentPredictions', 'correctPredictions', 'incorrectPredictions', 'accuracyPercent'].sort())
})

it('reads credits only from the ledger for every match status', async () => {
  const url = path + '/matches/' + second
  await Prediction.updateOne({ matchId: second }, { pointsAwarded: 999 })
  for (const status of ['scheduled', 'live', 'paused', 'innings_break', 'completed', 'cancelled'] as const) {
    await Match.updateOne({ _id: second }, { status })
    expect((await get(url).expect(200)).body.data.items[0].totalPoints).toBe(100)
  }
})

it('orders tied users by correct count, then by earliest achievement time', async () => {
  const tie = id()
  ids.push(tie)
  const match = await Match.findById(main).lean().orFail()
  await Match.create({ ...match, _id: tie })
  const later = new Date(timestamp.getTime() + 1000)
  await pick(ada, 'CORRECT', 20, tie, later)
  await pick(cam, 'CORRECT', 10, tie)
  await pick(cam, 'CORRECT', 10, tie)
  await pick(ben, 'CORRECT', 20, tie)
  // A later zero entry does not change when the positive balance was reached.
  await pick(ben, 'INCORRECT', 0, tie, new Date(later.getTime() + 1000))
  const url = path + '/matches/' + tie
  const { items } = (await get(url).expect(200)).body.data
  expect(items.map((item: { displayName: string }) => item.displayName)).toEqual(['Cam', 'Ben', 'Ada'])
  expect(items.map((item: { rank: number }) => item.rank)).toEqual([1, 1, 1])
})

it('coalesces committed grades and skips rolled back and replayed batches', async () => {
  const matchId = String(live)
  const engine = new MatchPersistenceService()
  await engine.startMatch(matchId)
  const window = await PredictionOpportunity.findOne({ matchId, targetSequence: 1 }).orFail()
  for (const user of [idle, eva]) {
    await request(app).post('/api/predictions').set('Authorization', 'Bearer ' + token(user))
      .send({ opportunityId: window._id, selection: 'DOT' }).expect(201)
  }
  await new MatchSimulator(engine, { next: () => 0 }).runOneDelivery(matchId)
  const server = createServer(app)
  initializeSocketServer(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing port')
  const clients = [{ token: token(idle) }, {}, {}, { token: token(ada) }].map(auth => ({
    socket: io('http://127.0.0.1:' + address.port, { autoConnect: false, transports: ['websocket'], auth }),
    updates: [] as unknown[],
  }))
  const evaluate = () => new PredictionEvaluator().evaluate(window._id)
  const flush = () => Promise.all(clients.map(c => c.socket.timeout(2000).emitWithAck('connection:ping')))
  try {
    for (const [i, { socket, updates }] of clients.entries()) {
      socket.on('leaderboard:updated', payload => updates.push(payload))
      const ready = new Promise<void>(resolve => socket.once('connect', resolve))
      socket.connect()
      await ready
      if (i < 3) expect((await socket.timeout(2000).emitWithAck('match:join', {
        matchId: i === 2 ? String(main) : matchId,
      })).success).toBe(true)
    }
    const fail = vi.spyOn(PointsLedger.prototype, 'save').mockRejectedValue(new Error('rollback'))
    try {
      await expect(evaluate()).rejects.toThrow('rollback')
    } finally {
      fail.mockRestore()
    }
    await flush()
    expect(clients.every(c => !c.updates.length)).toBe(true)
    const url = path + '/matches/' + matchId
    expect((await mine(url + '/me', idle)).body.data.entry.totalPoints).toBe(0)
    const observed = new Promise<void>(resolve => clients[0]!.socket.once('leaderboard:updated', resolve))
      .then(() => PointsLedger.countDocuments({ matchId }))
    await evaluate()
    expect(await observed).toBe(2)
    await evaluate()
    await flush()
    expect(clients.map(c => c.updates)).toEqual([[{ matchId }], [{ matchId }], [], [{ matchId }]])
    expect((await mine(url + '/me', idle)).body.data.entry).toMatchObject({ totalPoints: 10, rank: 1 })
  } finally {
    clients.forEach(c => c.socket.disconnect())
    await closeSocketServer()
    if (server.listening) server.close()
  }
})
