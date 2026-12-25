import 'dotenv/config'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { initializeSocketServer, closeSocketServer } from '../sockets/socket-server.js'
import { SettlementWorker } from '../services/settlement-worker.js'
import { PredictionEvaluator } from '../services/prediction-evaluation.service.js'
import mongoose, { Types } from 'mongoose'
import request from 'supertest'
import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest'
import app from '../app.js'
import { connectDB } from '../config/db.js'
import { User } from '../models/user.model.js'
import { Match } from '../models/match.model.js'
import { Team } from '../models/team.model.js'
import { Player } from '../models/player.model.js'
import { BallEvent } from '../models/ball-event.model.js'
import { Prediction } from '../models/prediction.model.js'
import { PredictionOpportunity as Window } from '../models/prediction-opportunity.model.js'
import { PointsLedger } from '../models/points-ledger.model.js'
import { matchBroadcaster } from '../sockets/match-broadcaster.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { MatchSimulator } from '../simulator/match-simulator.js'

const engine = new MatchPersistenceService()
const users: Types.ObjectId[] = []
const matches: string[] = []
let admin: string
let other: string
let fan: string
let matchId: string
let opportunityId: string
let selection: string
let fixture: Record<string, unknown>

async function account(role: 'admin' | 'user') {
  const password = new Types.ObjectId().toString() + 'Aa!'
  const user = await User.create({
    role, name: 'Prediction tester', email: new Types.ObjectId() + '@example.com',
    password,
  })
  users.push(user._id)
  const login = await request(app).post('/api/auth/login').send({ email: user.email, password }).expect(200)
  return 'Bearer ' + login.body.data.accessToken
}

const list = () => request(app).get('/api/matches/' + matchId + '/prediction-opportunities').expect(200)
const post = (body: object = { opportunityId, selection }, token = fan) =>
  request(app).post('/api/predictions').set('Authorization', token).send(body)
const get = (path: string, token = fan) =>
  request(app).get('/api/predictions/' + path).set('Authorization', token)

beforeAll(async () => {
  await connectDB()
  await Promise.all([Prediction.init(), Window.init(), PointsLedger.init(), Match.init(), BallEvent.init()])
  admin = await account('admin')
  other = await account('user')
  const a = await Team.findOne({ shortName: 'IND' }).orFail()
  const b = await Team.findOne({ shortName: 'AUS' }).orFail()
  const xi = async (teamId: Types.ObjectId) =>
    (await Player.find({ teamId }).limit(11)).map(player => String(player._id))
  selection = String(a._id)
  fixture = {
    title: 'Window test', venue: 'Test ground', format: 'T20', simulationEnabled: true,
    teamAId: selection, teamBId: String(b._id), teamAPlayingXI: await xi(a._id), teamBPlayingXI: await xi(b._id),
  }
})

beforeEach(async () => {
  fan = await account('user')
  const created = await request(app).post('/api/matches').set('Authorization', admin)
    .send({ ...fixture, scheduledAt: new Date(Date.now() + 120_000).toISOString() }).expect(201)
  matchId = created.body.data.match._id
  matches.push(matchId)
  opportunityId = (await list()).body.data.items[0].id
})

afterAll(async () => {
  if (mongoose.connection.readyState !== 1) return
  const filter = { matchId: { $in: matches } }
  await PointsLedger.deleteMany(filter)
  await Prediction.deleteMany(filter)
  await Window.deleteMany(filter)
  await BallEvent.deleteMany(filter)
  await Match.deleteMany({ _id: { $in: matches } })
  await User.deleteMany({ _id: { $in: users } })
  await mongoose.disconnect()
})

it('lists only public options and rejects unauthenticated, admin and forged fields', async () => {
  const { items, serverTime } = (await list()).body.data
  expect(Date.parse(serverTime)).toBeLessThan(Date.parse(items[0].closesAt))
  expect(items[0]).toMatchObject({ predictionType: 'MATCH_WINNER', rewardPoints: 100, available: true })
  expect(items[0]).not.toHaveProperty('actualOutcome')
  expect(items[0]).not.toHaveProperty('admissionCount')
  await request(app).post('/api/predictions').expect(401)
  await post({}, 'Bearer invalid').expect(401)
  await post({}, admin).expect(403)
  await post({ opportunityId: 'bad', selection }).expect(400)
  await post({ opportunityId: new Types.ObjectId(), selection }).expect(404)
  await post({ opportunityId, selection: new Types.ObjectId() }).expect(400)
  await post({ opportunityId, selection: { $ne: null } }).expect(400)
  await post({ opportunityId, selection, pointsAwarded: 10 }).expect(400)
  await post({ opportunityId, selection, userId: users[0], status: 'CORRECT' }).expect(400)
  expect(await Prediction.countDocuments({ matchId })).toBe(0)
})

it('admits exactly once per owner, rolls back duplicate increments and hides other accounts', async () => {
  const responses = await Promise.all([post(), post(), post()])
  expect(responses.map(r => r.status).sort()).toEqual([201, 409, 409])
  await post().expect(409)
  const pick = responses.find(r => r.status === 201)?.body.data.prediction
  expect(pick).toMatchObject({ selection, status: 'PENDING', pointsAwarded: 0 })
  const window = await Window.findById(opportunityId).orFail()
  expect(window.admissionCount).toBe(1)
  expect(window.updatedAt.toISOString()).toBe(pick.submittedAt)
  await get(pick.id).expect(200)
  await get(pick.id, other).expect(404)
  await get(pick.id, admin).expect(404)
  expect((await get('me?matchId=' + matchId, other)).body.data.items).toEqual([])
  await post(undefined, other).expect(201)
  expect(await Prediction.countDocuments({ matchId })).toBe(2)
  expect((await get('me/summary')).body.data).toMatchObject({
    pendingPredictions: 1, totalPredictions: 1, totalPoints: 0, accuracyPercent: 0,
  })
})

it('opens the next ball on the admission clock despite application clock skew', async () => {
  const localTime = Date.now()
  vi.useFakeTimers({ toFake: ['Date'] })
  try {
    vi.setSystemTime(localTime + 60_000)
    await engine.startMatch(matchId)
  } finally {
    vi.useRealTimers()
  }
  const { serverTime, items } = (await list()).body.data
  expect(items[0]).toMatchObject({ targetSequence: 1, available: true })
  expect(Date.parse(items[0].opensAt)).toBeLessThanOrEqual(Date.parse(serverTime))
  expect(Date.parse(items[0].closesAt) - Date.parse(items[0].opensAt)).toBe(7000)
})

it.each([-1, 1])('rejects outside the window (%i) even when stored OPEN', async direction => {
  const opensAt = new Date(Date.now() + direction * 60_000)
  await Window.collection.updateOne({ _id: new Types.ObjectId(opportunityId) },
    { $set: { opensAt, closesAt: new Date(opensAt.getTime() + 10_000) } })
  expect((await list()).body.data.items).toEqual([])
  await post().expect(409)
})

it('forces closure between the transaction snapshot and admission write', async () => {
  const original = Window.collection.findOneAndUpdate.bind(Window.collection)
  const hook = vi.spyOn(Window.collection, 'findOneAndUpdate').mockImplementationOnce(async (...args) => {
    await engine.startMatch(matchId)
    return original(...args)
  })
  try {
    await post().expect(409)
    expect(hook).toHaveBeenCalled()
    expect(await Prediction.countDocuments({ matchId })).toBe(0)
    expect(await Window.findById(opportunityId)).toMatchObject({ status: 'LOCKED', admissionCount: 0 })
  } finally {
    hook.mockRestore()
  }
})

it('locks before drawing, advances on wides and no-balls, and never reopens a paused target', async () => {
  await engine.startMatch(matchId)
  await post().expect(409)
  const first = (await list()).body.data.items[0]
  expect(first).toMatchObject({ targetSequence: 1, predictionType: 'NEXT_BALL', rewardPoints: 10 })
  const pick = { opportunityId: first.id, selection: 'WIDE' }
  await post(pick).expect(201)
  await engine.prepareDelivery(matchId)
  await post(pick, other).expect(409)
  for (const [index, roll] of [0.98, 0.995].entries()) {
    const result = await new MatchSimulator(engine, { next: () => roll }).runOneDelivery(matchId)
    expect(result?.event.isLegalDelivery).toBe(false)
    expect((await list()).body.data.items[0].targetSequence).toBe(index + 2)
  }
  await post(pick, other).expect(409)
  const current = (await list()).body.data.items[0]
  await engine.pauseMatch(matchId)
  await post({ opportunityId: current.id, selection: 'DOT' }).expect(409)
  await engine.resumeMatch(matchId)
  expect((await list()).body.data.items).toEqual([])
  await new MatchSimulator(engine, { next: () => 0 }).runOneDelivery(matchId)
  expect((await list()).body.data.items[0].targetSequence).toBe(4)
})

it('filters and pages owner history and reads only ledger points', async () => {
  const winner = (await post().expect(201)).body.data.prediction
  await engine.startMatch(matchId)
  const ball = (await list()).body.data.items[0]
  await post({ opportunityId: ball.id, selection: 'DOT' }).expect(201)
  const page = (await get('me?limit=1')).body.data
  const next = (await get('me?limit=1&cursor=' + page.pagination.nextCursor)).body.data
  expect(next.items[0].id).toBe(winner.id)
  expect(next.pagination.hasMore).toBe(false)
  expect((await get('me?matchId=' + matchId + '&status=PENDING&predictionType=NEXT_BALL')).body.data.items).toHaveLength(1)
  await get('me?limit=51').expect(400)
  await get('me?cursor=bogus').expect(400)
  await get('me?userId=other').expect(400)
  const userId = users.at(-1)
  // Historical fixtures only. No evaluation runs in the API.
  await Prediction.updateOne({ _id: winner.id }, { status: 'CORRECT', pointsAwarded: 100, actualOutcome: selection, evaluatedAt: new Date() })
  expect((await get('me/summary')).body.data.totalPoints).toBe(0)
  await PointsLedger.create({ userId, matchId, predictionId: winner.id, opportunityId, reason: 'CORRECT', points: 100, scoringVersion: 1 })
  expect((await get('me/summary')).body.data).toEqual({
    totalPredictions: 2, correctPredictions: 1, adjacentPredictions: 0, pendingPredictions: 1, incorrectPredictions: 0,
    voidPredictions: 0, totalPoints: 100, accuracyPercent: 100,
  })
})

it('skips the break, opens the second innings at the next sequence and closes on completion', async () => {
  await engine.startMatch(matchId)
  const wickets = new MatchSimulator(engine, { next: () => 0.95 })
  for (let i = 0; i < 10; i++) await wickets.runOneDelivery(matchId)
  expect((await list()).body.data.items).toEqual([])
  await engine.resumeAfterInningsBreak(matchId)
  const ball = (await list()).body.data.items[0]
  expect(ball).toMatchObject({ inningsNumber: 2, targetSequence: 11 })
  const result = await new MatchSimulator(engine, { next: () => 0.4 }).runOneDelivery(matchId)
  expect(result?.matchCompleted).toBe(true)
  expect((await list()).body.data.items).toEqual([])
  await post({ opportunityId: ball.id, selection: 'RUNS' }).expect(409)
  expect(await Window.countDocuments({ matchId, status: 'OPEN' })).toBe(0)
})

it('closes scheduled winner picks on cancellation', async () => {
  await engine.cancelMatch(matchId)
  expect(await Window.findById(opportunityId)).toMatchObject({ status: 'LOCKED' })
  expect((await list()).body.data.items).toEqual([])
  await post().expect(409)
})

it('skips fast simulation targets', async () => {
  await engine.startMatch(matchId, 10)
  expect((await list()).body.data.items).toMatchObject([{ predictionType: 'OVER_RUNS_BUCKET', over: 1 }])
  expect(await Window.countDocuments({ matchId, predictionType: 'NEXT_BALL' })).toBe(0)
})

async function openBallPick(choice = 'DOT') {
  await engine.startMatch(matchId)
  const target = (await list()).body.data.items[0]
  const response = await post({ opportunityId: target.id, selection: choice }).expect(201)
  return { id: new Types.ObjectId(target.id), predictionId: response.body.data.prediction.id }
}

const deliver = (roll = 0) => new MatchSimulator(engine, { next: () => roll }).runOneDelivery(matchId)

it('settles a deterministic full match, winner and final ball using committed results', async () => {
  const winner = (await post({ opportunityId, selection: fixture.teamBId }).expect(201)).body.data.prediction
  await post({ opportunityId, selection }, other).expect(201)
  await engine.startMatch(matchId)
  for (let i = 0; i < 10; i++) await deliver(0.95)
  await engine.resumeAfterInningsBreak(matchId)
  const ball = (await list()).body.data.items[0]
  await post({ opportunityId: ball.id, selection: 'RUNS' }).expect(201)
  const worker = new SettlementWorker()
  const scan = worker.reconcile.bind(worker)
  vi.spyOn(worker, 'reconcile').mockImplementation(() => scan(matchId))
  worker.start()
  try {
    const simulator = new MatchSimulator(engine, { next: () => 0.4 }, event => worker.signal(event))
    expect((await simulator.runOneDelivery(matchId))?.matchCompleted).toBe(true)
    await vi.waitFor(async () => {
      expect(await PointsLedger.countDocuments({ matchId })).toBe(3)
    }, { timeout: 3000 })
  } finally {
    await worker.stop()
  }
  for (const scope of ['', '/matches/' + matchId]) {
    const board = await request(app).get('/api/leaderboard' + scope + '/me').set('Authorization', fan).expect(200)
    expect(board.body.data.entry).toMatchObject({ totalPoints: 110, accuracyPercent: 100, rank: scope ? 1 : expect.any(Number) })
  }
  expect((await get(winner.id)).body.data.prediction).toMatchObject({
    status: 'CORRECT', actualOutcome: fixture.teamBId, pointsAwarded: 100, evaluatedAt: expect.any(String),
  })
  expect((await get('me/summary')).body.data).toMatchObject({ totalPoints: 110, accuracyPercent: 100 })
  expect((await get('me?matchId=' + matchId, other)).body.data.items[0]).toMatchObject({
    status: 'INCORRECT', pointsAwarded: 0,
  })
  expect(await PointsLedger.countDocuments({ matchId })).toBe(3)
})

it.each([[0.98, 'WIDE'], [0.995, 'NO_BALL']] as const)('grades illegal delivery %s once across racing workers', async (roll, choice) => {
  const { id } = await openBallPick(choice)
  await post({ opportunityId: id, selection: 'DOT' }, other).expect(201)
  await deliver(roll)
  const notify = vi.fn()
  const one = new PredictionEvaluator(notify, 1)
  await one.evaluate(id)
  expect(await Window.findById(id)).toMatchObject({ workStatus: 'READY' })
  await Promise.all([one.evaluate(id), new PredictionEvaluator(notify).evaluate(id)])
  await one.evaluate(id)
  expect(notify).toHaveBeenCalledTimes(2)
  expect(await Window.findById(id)).toMatchObject({ workStatus: 'DONE' })
  expect(await PointsLedger.distinct('points', { matchId })).toEqual([0, 10])
  expect((await get('me/summary')).body.data.totalPoints).toBe(10)
})

it('rolls back a failed ledger insert and resumes after restart without a duplicate grant', async () => {
  const { id } = await openBallPick()
  await deliver()
  const notify = vi.fn()
  const fail = vi.spyOn(PointsLedger.prototype, 'save').mockRejectedValueOnce(new Error('injected ledger failure'))
  try {
    await expect(new PredictionEvaluator(notify).evaluate(id)).rejects.toThrow('injected ledger failure')
  } finally {
    fail.mockRestore()
  }
  expect(notify).not.toHaveBeenCalled()
  expect(await Prediction.findOne({ matchId })).toMatchObject({ status: 'PENDING', pointsAwarded: 0 })
  expect(await PointsLedger.countDocuments({ matchId })).toBe(0)
  const restarted = new SettlementWorker()
  // Scope the startup scan to this fixture in the shared test database.
  const scan = restarted.reconcile.bind(restarted)
  vi.spyOn(restarted, 'reconcile').mockImplementation(() => scan(matchId))
  restarted.start()
  restarted.start()
  await restarted.stop()
  expect(restarted.reconcile).toHaveBeenCalledTimes(1)
  expect(await PointsLedger.countDocuments({ matchId, points: 10 })).toBe(1)
})

it('recovers a missed signal, preserves committed runs and voids unplayed targets after cancellation', async () => {
  await post().expect(201)
  await openBallPick('RUNS')
  await deliver(0.4)
  const next = (await list()).body.data.items[0]
  await post({ opportunityId: next.id, selection: 'DOT' }).expect(201)
  await engine.cancelMatch(matchId)
  const worker = new SettlementWorker()
  await worker.reconcile(matchId)
  await worker.reconcile(matchId)
  expect(await PointsLedger.countDocuments({ matchId, reason: 'VOID', points: 0 })).toBe(2)
  expect((await get('me/summary')).body.data).toMatchObject({
    totalPoints: 10, correctPredictions: 1, voidPredictions: 2, accuracyPercent: 100,
  })
})

it.each(['tie', 'no_result'])('voids winner predictions for %s', async type => {
  await post().expect(201)
  await engine.startMatch(matchId)
  await Match.updateOne({ _id: matchId }, { status: 'completed', 'result.type': type })
  await new SettlementWorker().reconcile(matchId)
  expect((await get('me/summary')).body.data).toMatchObject({ totalPoints: 0, voidPredictions: 1, accuracyPercent: 0 })
})

it('does not invent a grade when committed evidence is missing', async () => {
  const { id } = await openBallPick()
  await engine.prepareDelivery(matchId)
  await Match.updateOne({ _id: matchId }, { lastEventSequence: 1 })
  await expect(new PredictionEvaluator().evaluate(id)).rejects.toThrow()
  expect(await Prediction.findOne({ matchId })).toMatchObject({ status: 'PENDING' })
})

it('preserves the frozen reward and records a single credit after a retryable database failure', async () => {
  await engine.startMatch(matchId)
  const id = new Types.ObjectId((await list()).body.data.items[0].id)
  // Represent a window opened under an earlier scoring configuration.
  await Window.collection.updateOne({ _id: id }, { $set: { rewardPoints: 17, scoringVersion: 2 } })
  await post({ opportunityId: id, selection: 'DOT' }).expect(201)
  await deliver()
  const error = new mongoose.mongo.MongoServerError({ message: 'injected conflict', code: 112 })
  error.addErrorLabel('TransientTransactionError')
  const save = vi.spyOn(PointsLedger.prototype, 'save').mockRejectedValueOnce(error)
  const notify = vi.fn()
  try {
    await new PredictionEvaluator(notify).evaluate(id)
    expect(save).toHaveBeenCalledTimes(2)
  } finally {
    save.mockRestore()
  }
  expect(notify).toHaveBeenCalledTimes(1)
  expect(await PointsLedger.findOne({ matchId })).toMatchObject({ scoringVersion: 2, points: 17 })
  expect((await get('me/summary')).body.data.totalPoints).toBe(17)
})

it('reports an orphan ledger conflict and leaves the inconsistent pick pending for repair', async () => {
  const { id, predictionId } = await openBallPick()
  await post({ opportunityId: id, selection: 'DOT' }, other).expect(201)
  await deliver()
  await PointsLedger.create({ userId: users.at(-1), matchId, predictionId, opportunityId: id,
    reason: 'CORRECT', points: 10, scoringVersion: 1 })
  const notify = vi.fn()
  const log = vi.spyOn(console, 'error')
  try {
    await new SettlementWorker(new PredictionEvaluator(notify)).reconcile(matchId)
    expect(log).toHaveBeenCalledWith('Ledger conflict requires review', String(id))
  } finally {
    log.mockRestore()
  }
  expect(await Window.findById(id)).toMatchObject({ attempts: 1, nextAttemptAt: expect.any(Date), workStatus: 'READY' })
  expect(await Prediction.findById(predictionId)).toMatchObject({ status: 'PENDING', pointsAwarded: 0 })
  expect(await PointsLedger.countDocuments({ matchId })).toBe(2)
  expect(notify).toHaveBeenCalledTimes(1)
  expect(notify.mock.calls[0]?.[1].predictionId).not.toBe(predictionId)
})

it('keeps history authoritative when socket delivery fails', async () => {
  const { id, predictionId } = await openBallPick()
  await deliver()
  const notify = vi.fn(() => { throw new Error('offline') })
  const worker = new PredictionEvaluator(notify)
  await worker.evaluate(id)
  await worker.evaluate(id)
  expect(notify).toHaveBeenCalledTimes(1)
  expect((await get(predictionId)).body.data.prediction).toMatchObject({ actualOutcome: 'DOT', pointsAwarded: 10 })
  expect(await PointsLedger.countDocuments({ matchId })).toBe(1)
})

it('publishes grades only to the verified owner after the transaction commits', async () => {
  const { predictionId } = await openBallPick()
  const server = createServer(app)
  initializeSocketServer(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing socket port')
  const viewers = [fan, other, ''].map(token => ({
    socket: io('http://127.0.0.1:' + address.port, {
      auth: token ? { token: token.slice(7) } : {}, autoConnect: false, transports: ['websocket'],
    }), events: [] as string[],
  }))
  const worker = new SettlementWorker()
  const scan = worker.reconcile.bind(worker)
  vi.spyOn(worker, 'reconcile').mockImplementation(() => scan(matchId))
  try {
    for (const { socket, events } of viewers) {
      socket.onAny(name => { if (name.startsWith('prediction:')) events.push(name) })
      const ready = new Promise<void>(resolve => socket.once('connect', resolve))
      socket.connect()
      await ready
      expect((await socket.timeout(2000).emitWithAck('match:join', { matchId })).success).toBe(true)
    }
    const owner = viewers[0]!.socket
    const reconnected = new Promise<void>(resolve => owner.once('connect', resolve))
    owner.io.engine.close()
    await reconnected
    expect((await owner.timeout(2000).emitWithAck('match:join', { matchId })).success).toBe(true)
    const live = ['match:ball', 'match:score:update', 'leaderboard:updated'].map(name =>
      new Promise<void>(resolve => owner.once(name, () => resolve())))
    const grade = new Promise<unknown>(resolve => owner.once('prediction:evaluated', resolve)).then(async payload => {
      expect(await PointsLedger.exists({ predictionId })).toBeTruthy()
      expect(payload).toMatchObject({ predictionId, actualOutcome: 'DOT', status: 'CORRECT', pointsAwarded: 10 })
    })
    const points = new Promise<unknown>(resolve => owner.once('prediction:points:updated', resolve))
    worker.start()
    await new MatchSimulator(engine, { next: () => 0 }, event => {
      worker.signal(event)
      worker.signal(event)
      matchBroadcaster.publish(event)
    }).runOneDelivery(matchId)
    await Promise.all([grade, points, ...live])
    await worker.stop()
    await Promise.all(viewers.map(({ socket }) => socket.timeout(2000).emitWithAck('connection:ping')))
    expect(viewers.map(v => v.events)).toEqual([['prediction:evaluated', 'prediction:points:updated'], [], []])
  } finally {
    await worker.stop()
    viewers.forEach(({ socket }) => socket.disconnect())
    await closeSocketServer()
    if (server.listening) server.close()
  }
})

const over = (body: object, token = fan) => request(app).post('/api/matches/' + matchId + '/predictions')
  .set('Authorization', token).send(body)
const firstOver = { innings: 1, over: 1, bucket: '6-10' }

it('enforces strict M4 fields, roles, one-based targets and concurrent uniqueness', async () => {
  await over(firstOver).expect(409)
  await engine.startMatch(matchId)
  await request(app).post('/api/matches/' + matchId + '/predictions').send(firstOver).expect(401)
  await over(firstOver, admin).expect(403)
  for (const changes of [{ bucket: '6_10' }, { innings: 3 }, { over: 0 }, { over: 21 }, { points: 10 }]) {
    await over({ ...firstOver, ...changes }).expect(400)
  }
  await over({ ...firstOver, over: 2 }).expect(409)
  expect((await Promise.all([over(firstOver), over(firstOver)])).map(r => r.status).sort()).toEqual([201, 409])
  expect(await Prediction.countDocuments({ matchId })).toBe(1)
  const original = Window.collection.findOneAndUpdate.bind(Window.collection)
  const hook = vi.spyOn(Window.collection, 'findOneAndUpdate').mockImplementationOnce(async (...args) => {
    await engine.prepareDelivery(matchId)
    return original(...args)
  })
  try {
    await over(firstOver, other).expect(409)
    expect(hook).toHaveBeenCalled()
    expect(await BallEvent.countDocuments({ matchId })).toBe(0)
  } finally { hook.mockRestore() }
})

it('counts extras and waits for six legal balls, then reconciles exactly once', async () => {
  await engine.startMatch(matchId)
  const pick = (await over(firstOver).expect(201)).body.data.prediction
  const adjacentFan = await account('user')
  await over({ ...firstOver, bucket: '11+' }, adjacentFan).expect(201)
  await deliver(0.98)
  await over(firstOver, await account('user')).expect(409)
  const next = (await list()).body.data.items.find((w: { over?: number }) => w.over === 2)
  expect(next).toMatchObject({ innings: 1, cycleId: matchId, allowedSelections: ['0-5', '6-10', '11+'] })
  await deliver(0.995)
  for (let i = 0; i < 5; i++) await deliver(0.4)
  await new SettlementWorker().reconcile(matchId)
  expect((await get(pick.id)).body.data.prediction.status).toBe('PENDING')
  await deliver(0.4)
  const fail = vi.spyOn(PointsLedger.prototype, 'save').mockRejectedValueOnce(new Error('rollback'))
  try {
    await expect(new PredictionEvaluator().evaluate(new Types.ObjectId(pick.opportunityId))).rejects.toThrow('rollback')
  } finally { fail.mockRestore() }
  expect(await Prediction.findById(pick.id)).toMatchObject({ status: 'PENDING', pointsAwarded: 0 })
  await Promise.all([new SettlementWorker().reconcile(matchId), new SettlementWorker().reconcile(matchId)])
  await new SettlementWorker().reconcile(matchId)
  expect((await get(pick.id)).body.data.prediction).toMatchObject({
    actualOutcome: '6-10', actualRuns: 8, pointsAwarded: 10, status: 'CORRECT', over: 1,
  })
  const board = await request(app).get('/api/matches/' + matchId + '/leaderboard').expect(200)
  expect(board.body.data.items).toMatchObject([{ totalPoints: 10, rank: 1 },
    { totalPoints: 3, rank: 2, adjacentPredictions: 1, correctPredictions: 0, accuracyPercent: 0 }])
  expect(await PointsLedger.countDocuments({ matchId })).toBe(2)
  expect((await get('me/summary', adjacentFan)).body.data).toMatchObject({ adjacentPredictions: 1, totalPoints: 3 })
  await over({ ...firstOver, over: 2 }).expect(201)
  await deliver(0.995)
  await over({ ...firstOver, over: 2 }, other).expect(409)
  await engine.cancelMatch(matchId)
  await new SettlementWorker().reconcile(matchId)
  expect(await Prediction.findOne({ matchId, overNumber: 1 })).toMatchObject({ status: 'VOID', pointsAwarded: 0 })
}, 12000)

it('throttles invalid attempts per authenticated account', async () => {
  for (let i = 0; i < 10; i++) await post({}).expect(400)
  await post().expect(429)
})
