import 'dotenv/config'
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
import { generateAccessToken } from '../utils/jwt.js'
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
  const user = await User.create({
    role, name: 'Prediction tester', email: new Types.ObjectId() + '@example.com',
    password: new Types.ObjectId().toString() + 'Aa!',
  })
  users.push(user._id)
  return 'Bearer ' + generateAccessToken({ id: String(user._id), email: user.email, role })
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
    pendingPredictions: 1, totalPredictions: 1, totalPoints: 0, accuracyPercent: null,
  })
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
    totalPredictions: 2, correctPredictions: 1, pendingPredictions: 1, incorrectPredictions: 0,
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
  expect((await list()).body.data.items).toEqual([])
  expect(await Window.countDocuments({ matchId, predictionType: 'NEXT_BALL' })).toBe(0)
})

it('throttles invalid attempts per authenticated account', async () => {
  for (let i = 0; i < 10; i++) await post({}).expect(400)
  await post().expect(429)
})
