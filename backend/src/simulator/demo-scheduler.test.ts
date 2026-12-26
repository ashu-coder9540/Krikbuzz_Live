import 'dotenv/config'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import mongoose, { Types } from 'mongoose'
import { WebSocket, type ClientOptions } from 'ws'
import { NativeStream } from '../sockets/native-stream.js'
import * as stream from '../services/ball-stream.js'
import { ensureDemo } from '../services/demo-match.service.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { MatchSimulator } from './match-simulator.js'
import { io } from 'socket.io-client'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import app from '../app.js'
import { connectDB } from '../config/db.js'
import { aiConfig, env } from '../config/env.js'
import { generateText } from '../services/ai/ai.service.js'
import * as provider from '../services/ai/gemini.js'
import { Match } from '../models/match.model.js'
import { BallEvent } from '../models/ball-event.model.js'
import { Player } from '../models/player.model.js'
import { Team } from '../models/team.model.js'
import { User } from '../models/user.model.js'
import { PredictionOpportunity } from '../models/prediction-opportunity.model.js'
import { generateAccessToken } from '../utils/jwt.js'
import { latestDemo } from '../services/demo-match.service.js'
import { initializeSocketServer, closeSocketServer } from '../sockets/socket-server.js'
import { matchBroadcaster } from '../sockets/match-broadcaster.js'
import { SettlementWorker } from '../services/settlement-worker.js'
import { Prediction } from '../models/prediction.model.js'
import { PointsLedger } from '../models/points-ledger.model.js'
import { DemoScheduler } from './demo-scheduler.js'
import { simulationManager } from './simulation-runtime.js'

const database = 'demo_test_' + new Types.ObjectId()
const native = new NativeStream()
const server = createServer(app)
const scheduler = () => new DemoScheduler(2500, { next: () => 0 }, vi.fn(), vi.fn())

beforeAll(async () => {
  const original = env.MONGODB_TEST_URI
  if (!original) throw new Error('Missing test URI')
  const uri = new URL(original)
  uri.pathname = '/' + database
  try {
    env.MONGODB_TEST_URI = uri.toString()
    await connectDB()
  } finally {
    env.MONGODB_TEST_URI = original
  }
  await Promise.all([Match.init(), BallEvent.init(), Team.init(), Player.init(), PredictionOpportunity.init(), Prediction.init(), PointsLedger.init()])
  initializeSocketServer(server)
  native.attach(server, 300)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
})

beforeEach(async () => {
  if (mongoose.connection.name !== database) throw new Error('Unexpected database')
  await PredictionOpportunity.deleteMany({ predictionType: 'OVER_RUNS_BUCKET' })
  await BallEvent.deleteMany({ streamId: 'demo' })
  await Match.deleteMany({ demoCycle: { $exists: true } })
})

afterAll(async () => {
  await native.close()
  await closeSocketServer()
  if (server.listening) server.close()
  if (mongoose.connection.name === database) await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
})

it('bootstraps once without a user and recovers the same public match after shutdown', async () => {
  const first = scheduler()
  try {
    await Promise.all([first.start(), first.start()])
    expect(await Match.countDocuments()).toBe(1)
    expect(await User.countDocuments()).toBe(0)
    expect(await Player.countDocuments()).toBe(22)
    expect(await Team.countDocuments()).toBe(2)
    const list = await request(app).get('/api/matches?limit=1').expect(200)
    expect(list.body.data.items[0]).toMatchObject({ id: 'demo', status: 'live', demoCycle: 1 })
    const id = list.body.data.items[0]._id
    await first.stop()
    await first.start()
    expect((await request(app).get('/api/matches/demo').expect(200)).body.data.match._id).toBe(id)
    expect((await request(app).get('/api/matches/demo/summary').expect(200)).body.data.summary.matchId).toBe(id)
    await request(app).get('/api/matches/demo/leaderboard').expect(200)
    const offers = await request(app).get('/api/matches/demo/prediction-opportunities').expect(200)
    expect(offers.body.data.items).toMatchObject([{ predictionType: 'OVER_RUNS_BUCKET', over: 1, cycleId: id }])
    expect(await simulationManager.recoverPersistedMatches()).toBe(0)
    expect(await simulationManager.start(id)).toBe(false)
    for (const role of ['user', 'admin'] as const) {
      const user = await User.create({ name: 'Demo tester', role, email: role + '@example.com',
        password: new Types.ObjectId().toString() + 'Aa!' })
      const token = generateAccessToken({ id: user.id, role, email: user.email })
      for (const action of ['start', 'pause', 'resume', 'cancel']) {
        await request(app).post('/api/matches/' + id + '/' + action)
          .set('Authorization', 'Bearer ' + token).expect(role === 'admin' ? 409 : 403)
      }
    }
  } finally {
    await first.stop()
    await simulationManager.stopAll()
  }
})

it('streams committed legal and illegal deliveries through rollover, stop and restart', async () => {
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing test port')
  const socket = io('http://127.0.0.1:' + address.port, { autoConnect: false })
  const received: number[] = []
  const committed: number[] = []
  const announced = vi.fn()
  // Wide, no-ball, ten wickets, then a winning six.
  const rolls = [0.98, 0.995, ...Array(10).fill(0.95), 0.9]
  const loop = new DemoScheduler(65, { next: () => rolls[committed.length] ?? 0 }, event => {
    native.publish(event)
    matchBroadcaster.publish(event)
    if (event.type === 'ball.committed') {
      committed.push(event.result.streamSequence!)
      if (committed.length === 14) void loop.stop()
    }
  }, announced)
  try {
    const bootstrap = scheduler()
    await bootstrap.start()
    await bootstrap.stop()
    const ready = new Promise<void>(resolve => socket.once('connect', resolve))
    socket.connect()
    await ready
    expect((await socket.timeout(2000).emitWithAck('match:join', { matchId: 'demo' })).success).toBe(true)
    socket.on('match:ball', async event => {
      const row = await BallEvent.exists({ streamId: 'demo', streamSequence: event.streamSequence })
      if (row) received.push(event.streamSequence)
    })
    await Promise.all([loop.start(), loop.start()])
    await vi.waitFor(() => expect(received).toHaveLength(14), { timeout: 4500 })
    await loop.stop()
    expect(received).toEqual(Array.from({ length: 14 }, (_, i) => i + 1))
    expect(committed).toEqual(received)
    expect(announced).toHaveBeenCalledTimes(2)
    const [one, two] = await Match.find().sort({ demoCycle: 1 }).orFail()
    expect(one).toMatchObject({ status: 'completed', lastEventSequence: 13 })
    expect(one!.innings[0]).toMatchObject({ legalBalls: 10, runs: 2, wickets: 10 })
    expect(two).toMatchObject({ status: 'live', demoOffset: 13, lastEventSequence: 1 })
    expect(two!.innings[0]).toMatchObject({ wickets: 0, legalBalls: 1, runs: 0 })
    expect(await PredictionOpportunity.countDocuments({ predictionType: 'NEXT_BALL' })).toBe(0)
    for (const match of [one!, two!]) {
      expect(await PredictionOpportunity.countDocuments({ matchId: match._id, opportunityKey: 'bucket:1:0' })).toBe(1)
    }
    const active = (await request(app).get('/api/matches/demo').expect(200)).body.data.match
    expect(active).toMatchObject({ _id: two!.id, streamSequence: 14, id: 'demo' })
    const old = (await request(app).get('/api/matches/' + one!.id).expect(200)).body.data.match
    expect(old.status).toBe('completed')
    expect(old.publicId).toBeUndefined()
    const tail = nativeClient('matchId=demo&since=12')
    const archived = nativeClient('matchId=' + one!.id + '&since=12')
    await vi.waitFor(() => {
      expect(tail.frames.map(f => f.seq)).toEqual([13, 14])
      expect(archived.frames.map(f => f.seq)).toEqual([13])
    })
    expect(tail.frames[1]).toMatchObject({ matchId: 'demo', cycleId: two!.id })
    const rest = await request(app).get('/api/matches/demo/balls?since=12').expect(200)
    expect(rest.body.balls).toEqual(tail.frames)
    const snapshot = await BallEvent.findOne({ streamSequence: 1 }).lean().orFail()
    await expect(BallEvent.create({ ...snapshot, _id: new Types.ObjectId(),
      matchId: two!._id, eventId: 'duplicate-stream', sequenceNumber: 2 }))
      .rejects.toMatchObject({ code: 11000, keyPattern: { streamId: 1, streamSequence: 1 } })
    await delay(150)
    expect(await BallEvent.countDocuments()).toBe(14)
    const restarted = new DemoScheduler(80, { next: () => 0 }, event => {
      native.publish(event)
      if (event.type === 'ball.committed') void restarted.stop()
    }, vi.fn())
    try {
      await restarted.start()
      await vi.waitFor(async () => expect(await BallEvent.exists({
        matchId: two!._id, sequenceNumber: 2, streamSequence: 15,
      })).toBeTruthy())
    } finally {
      await restarted.stop()
    }
    await vi.waitFor(() => expect(tail.frames.map(f => f.seq)).toEqual([13, 14, 15]))
    expect(archived.frames).toHaveLength(1)
    tail.ws.close()
    archived.ws.close()
  } finally {
    socket.disconnect()
    await loop.stop()
  }
}, 10000)

it('keeps the default delivery cadence with one timer and no overlapping ticks', async () => {
  const times: number[] = []
  const worker = new SettlementWorker()
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing socket address')
  const user = await User.create({ name: 'Competition fan', email: 'm4@example.com',
    password: new Types.ObjectId().toString() + 'Aa!' })
  const token = generateAccessToken({ id: user.id, role: 'user', email: user.email })
  const socket = io('http://127.0.0.1:' + address.port, { auth: { token }, autoConnect: false })
  const updates = vi.fn()
  const grades = vi.fn()
  socket.on('leaderboard:updated', updates)
  socket.on('prediction:evaluated', grades)
  const loop = new DemoScheduler(2500, { next: () => 0.4 }, event => {
    worker.signal(event)
    matchBroadcaster.publish(event)
    if (event.type !== 'ball.committed') return
    times.push(performance.now())
    if (times.length === 7) void loop.stop()
  }, vi.fn())
  try {
    const connected = new Promise<void>(resolve => socket.once('connect', resolve))
    socket.connect()
    await connected
    worker.start()
    await Promise.all([loop.start(), loop.start()])
    expect((await socket.timeout(2000).emitWithAck('match:join', { matchId: 'demo' })).success).toBe(true)
    const send = () => request(app).post('/api/matches/demo/predictions')
      .set('Authorization', 'Bearer ' + token).send({ innings: 1, over: 1, bucket: '11+' })
    const pick = (await send().expect(201)).body.data.prediction
    await send().expect(409)
    await vi.waitFor(() => expect(times).toHaveLength(7), { timeout: 22000 })
    await vi.waitFor(() => expect(grades).toHaveBeenCalledTimes(1))
    expect(grades.mock.calls[0]![0]).toMatchObject({ actualRuns: 6, status: 'ADJACENT', pointsAwarded: 3 })
    expect(updates).toHaveBeenCalledTimes(1)
    expect(await PointsLedger.countDocuments({ predictionId: pick.id, points: 3 })).toBe(1)
    const board = await request(app).get('/api/matches/demo/leaderboard').expect(200)
    expect(board.body.data.items).toMatchObject([{ rank: 1, adjacentPredictions: 1, totalPoints: 3 }])
    console.info('Demo M4 post-commit gaps (ms)', times.slice(1).map((t, i) => Math.round(t - times[i]!)))
    for (const [i, timestamp] of times.slice(1).entries()) {
      const gap = timestamp - times[i]!
      expect(gap).toBeGreaterThan(1900)
      expect(gap).toBeLessThanOrEqual(3000)
    }
    expect(await BallEvent.countDocuments({ streamId: 'demo' })).toBe(7)
  } finally {
    socket.disconnect()
    await loop.stop()
    await worker.stop()
  }
}, 30000)

function nativeClient(query = 'matchId=demo&since=0', options: ClientOptions = {}) {
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No test server')
  const ws = new WebSocket('ws://127.0.0.1:' + address.port + '/ws?' + query, options)
  const frames: Array<{ seq: number; type: string }> = []
  ws.on('message', data => frames.push(JSON.parse(data.toString())))
  return { ws, frames }
}

it('commits and broadcasts while AI is stalled and after provider failure', async () => {
  const engine = new MatchPersistenceService()
  const { matchId } = await ensureDemo(engine, 2500)
  const sim = new MatchSimulator(engine, { next: () => 0.4 }, event => native.publish(event), undefined, 2500)
  const { ws, frames } = nativeClient()
  const original = { ...aiConfig }
  let release!: () => void
  const stalled = new Promise<'PROVIDER'>(resolve => { release = () => resolve('PROVIDER') })
  const mock = vi.spyOn(provider, 'generate').mockReturnValue(stalled)
  try {
    await once(ws, 'open')
    Object.assign(aiConfig, { AI_ENABLED: true, error: undefined, AI_TIMEOUT_MS: 5000 })
    const ai = generateText({ feature: 'commentary', prompt: 'fixture' })
    expect(mock).toHaveBeenCalledTimes(1)
    await sim.runOneDelivery(matchId)
    await vi.waitFor(() => expect(frames.map(frame => frame.seq)).toEqual([1]))
    release()
    expect(await ai).toEqual({ ok: false, error: 'PROVIDER' })
    await sim.runOneDelivery(matchId)
    await vi.waitFor(() => expect(frames.map(frame => frame.seq)).toEqual([1, 2]))
    expect(await stream.highWater('demo')).toBe(2)
  } finally {
    release()
    mock.mockRestore()
    Object.assign(aiConfig, original)
    ws.terminate()
  }
})

it('replays through a fixed cursor, buffers racing commits, deduplicates and resumes live', async () => {
  const persistence = new MatchPersistenceService()
  const { matchId } = await ensureDemo(persistence, 2500)
  const sim = new MatchSimulator(persistence, { next: () => 0.4 }, event => {
    native.publish(event)
    native.publish(event)
  }, undefined, 2500)
  const tick = () => sim.runOneDelivery(matchId)
  await tick()
  await tick()
  const read = stream.highWater
  let release!: () => void
  let captured!: () => void
  const ready = new Promise<void>(resolve => { captured = resolve })
  const held = new Promise<void>(resolve => { release = resolve })
  const watermark = vi.spyOn(stream, 'highWater').mockImplementationOnce(async id => {
    const end = await read(id)
    captured()
    await held
    return end
  })
  const client = nativeClient('matchId=demo&since=1')
  try {
    await once(client.ws, 'open')
    await ready
    await tick()
    expect(client.frames).toHaveLength(0)
    release()
    await vi.waitFor(() => expect(client.frames).toHaveLength(2))
    await tick()
    await vi.waitFor(() => expect(client.frames).toHaveLength(3))
    const response = await request(app).get('/api/matches/demo/balls?since=1').expect(200)
    expect(response.body).toEqual({ balls: client.frames })
    expect(client.frames.map(b => b.seq)).toEqual([2, 3, 4])
    expect(client.frames[0]).toMatchObject({ type: 'ball', matchId: 'demo', cycleId: matchId,
      score: { runs: 2, wickets: 0 } })
    const failure = vi.spyOn(BallEvent, 'create').mockRejectedValueOnce(new Error('failed insert'))
    try { await expect(tick()).rejects.toThrow('failed insert') } finally { failure.mockRestore() }
    expect(await read('demo')).toBe(4)
    expect(client.frames).toHaveLength(3)
  } finally {
    release()
    watermark.mockRestore()
    client.ws.terminate()
  }
  await vi.waitFor(() => expect(native.size).toBe(0))
})

it('rejects malformed cursors, denied origins, unknown streams and writes', async () => {
  await ensureDemo(new MatchPersistenceService(), 2500)
  for (const since of ['-1', '1.5', '1e2', '', '9007199254740992', '0&since=1']) {
    await request(app).get('/api/matches/demo/balls?since=' + since).expect(400)
    await expect(once(nativeClient('matchId=demo&since=' + since).ws, 'open')).rejects.toThrow('400')
  }
  await expect(once(nativeClient('matchId=no').ws, 'open')).rejects.toThrow('400')
  await expect(once(nativeClient(undefined, { origin: 'https://foreign.invalid' }).ws, 'open')).rejects.toThrow('403')
  const unknown = new Types.ObjectId()
  await request(app).get('/api/matches/' + unknown + '/balls?since=0').expect(404)
  expect((await once(nativeClient('matchId=' + unknown).ws, 'close'))[0]).toBe(1008)
  const { ws } = nativeClient()
  await once(ws, 'open')
  ws.send('score')
  expect((await once(ws, 'close'))[0]).toBe(1008)
  expect(await stream.highWater('demo')).toBe(0)
})

it('detects dead peers, bounds queued bytes and rejects gaps without skipping', async () => {
  const persistence = new MatchPersistenceService()
  const { matchId } = await ensureDemo(persistence, 2500)
  const sim = new MatchSimulator(persistence, { next: () => 0 }, event => native.publish(event), undefined, 2500)
  const dead = nativeClient(undefined, { autoPong: false })
  expect((await once(dead.ws, 'close'))[0]).toBe(1006)
  const slow = nativeClient()
  await once(slow.ws, 'open')
  const peer = [...native['wss'].clients][0]!
  Object.defineProperty(peer, 'bufferedAmount', { value: 1024 * 1024 })
  const closed = once(slow.ws, 'close')
  await sim.runOneDelivery(matchId)
  expect((await closed)[0]).toBe(1013)
  await sim.runOneDelivery(matchId)
  // Fault injection is confined to the generated test database.
  await BallEvent.deleteOne({ matchId, sequenceNumber: 1 })
  await request(app).get('/api/matches/demo/balls?since=0').expect(503)
  expect((await once(nativeClient().ws, 'close'))[0]).toBe(1013)
})

it('refuses a stray sequence 5 without rewriting the score or deleting evidence', async () => {
  const setup = new DemoScheduler(60, { next: () => 0 }, event => {
    if (event.type === 'ball.committed' && event.result.streamSequence === 4) void setup.stop()
  }, vi.fn())
  try {
    await setup.start()
    await vi.waitFor(async () => expect(await BallEvent.countDocuments()).toBe(4), { timeout: 3000 })
  } finally {
    await setup.stop()
  }
  const current = await latestDemo().orFail()
  const original = await BallEvent.findOne({ matchId: current._id }).lean().orFail()
  const marker = await BallEvent.create({ ...original, _id: new Types.ObjectId(),
    eventId: 'stray-test-marker', streamSequence: undefined, streamId: undefined, sequenceNumber: 5 })
  const loop = scheduler()
  await expect(loop.start()).rejects.toThrow('Demo cursor mismatch')
  expect(await BallEvent.exists({ _id: marker._id })).toBeTruthy()
  expect((await latestDemo().orFail()).lastEventSequence).toBe(current.lastEventSequence)
})
