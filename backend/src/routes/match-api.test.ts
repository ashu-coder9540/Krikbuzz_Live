import 'dotenv/config'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { initializeSocketServer, closeSocketServer } from '../sockets/socket-server.js'
import { matchBroadcaster } from '../sockets/match-broadcaster.js'
import { SimulationManager } from '../simulator/simulation-manager.js'
import { simulationManager } from '../simulator/simulation-runtime.js'
import mongoose, { Types } from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import jwt from 'jsonwebtoken'
import app from '../app.js'
import { connectDB } from '../config/db.js'
import { env } from '../config/env.js'
import { User } from '../models/user.model.js'
import { Team } from '../models/team.model.js'
import { Player } from '../models/player.model.js'
import { Match } from '../models/match.model.js'
import { PredictionOpportunity } from '../models/prediction-opportunity.model.js'
import { BallEvent } from '../models/ball-event.model.js'
import type { ValidatedScoringEvent } from '../engine/event-validator.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { generateAccessToken } from '../utils/jwt.js'
import { MatchSimulator } from '../simulator/match-simulator.js'
import { SeededRandomGenerator } from '../simulator/random-generator.js'

let adminUser: InstanceType<typeof User>
let normalUser: InstanceType<typeof User>
let adminToken = ''
let userToken = ''
let teamAId = ''
let teamBId = ''
let teamAPlayers: Types.ObjectId[] = []
let teamBPlayers: Types.ObjectId[] = []
let matchId = ''
const readModelIds: string[] = []

describe('Match and Team REST API integration', () => {
  beforeAll(async () => {
    await connectDB()
    await Promise.all([Team.init(), Player.init(), Match.init(), BallEvent.init(), User.init()])

    const suffix = Date.now()
    adminUser = await User.create({
      name: 'Temporary API Admin',
      email: `api-admin-${suffix}@example.com`,
      password: 'TemporaryApiPassword!123',
      role: 'admin',
    })
    normalUser = await User.create({
      name: 'Temporary API User',
      email: `api-user-${suffix}@example.com`,
      password: 'TemporaryApiPassword!123',
      role: 'user',
    })
    adminToken = generateAccessToken({
      id: String(adminUser._id),
      role: 'admin',
      email: adminUser.email,
    })
    userToken = generateAccessToken({
      id: String(normalUser._id),
      role: 'user',
      email: normalUser.email,
    })

    const teamA = await Team.findOne({ shortName: 'IND' }).exec()
    const teamB = await Team.findOne({ shortName: 'AUS' }).exec()
    if (!teamA || !teamB) throw new Error('Seeded demonstration teams are unavailable')
    teamAId = String(teamA._id)
    teamBId = String(teamB._id)
    teamAPlayers = (
      await Player.find({ teamId: teamA._id }).limit(11).select('_id').lean().exec()
    ).map((player) => player._id)
    teamBPlayers = (
      await Player.find({ teamId: teamB._id }).limit(11).select('_id').lean().exec()
    ).map((player) => player._id)
  })

  afterAll(async () => {
    if (mongoose.connection.readyState !== 1) return
    await simulationManager.stopAll()
    await PredictionOpportunity.deleteMany({ matchId: { $in: [...readModelIds, matchId].filter(Boolean) } })
    await BallEvent.deleteMany({ matchId: { $in: readModelIds } })
    await Match.deleteMany({ _id: { $in: readModelIds } })
    if (matchId) {
      await BallEvent.deleteMany({ matchId }).exec()
      await Match.deleteOne({ _id: matchId }).exec()
    }
    await User.deleteMany({
      _id: { $in: [adminUser?._id, normalUser?._id].filter(Boolean) },
    }).exec()
    await mongoose.disconnect()
  })

  it('retrieves teams and team players', async () => {
    const teams = await request(app).get('/api/teams').query({ page: 1, limit: 20 })
    expect(teams.status).toBe(200)
    expect(teams.body.success).toBe(true)

    const players = await request(app)
      .get(`/api/teams/${teamAId}/players`)
      .query({ page: 1, limit: 20 })
    expect(players.status).toBe(200)
    expect(players.body.data.items.length).toBeGreaterThanOrEqual(11)

    const missing = await request(app).get('/api/teams/507f1f77bcf86cd799439099')
    expect(missing.status).toBe(404)
  })

  it('returns scorecard, summary, statistics, and commentary for a scheduled match', async ({ onTestFinished }) => {
    const body = {
      title: 'Scheduled Statistics Test',
      teamAId,
      teamBId,
      teamAPlayingXI: teamAPlayers.map(String),
      teamBPlayingXI: teamBPlayers.map(String),
      format: 'T20',
      venue: 'API Test Venue',
      scheduledAt: new Date(Date.now() + 60_000).toISOString(),
      simulationEnabled: false,
    }
    const created = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(body)
    expect(created.status).toBe(201)
    const scheduledMatchId = created.body.data.match._id as string
    readModelIds.push(scheduledMatchId)

    const [scorecard, summary, statistics, commentary] = await Promise.all([
      request(app).get(`/api/matches/${scheduledMatchId}/scorecard`),
      request(app).get(`/api/matches/${scheduledMatchId}/summary`),
      request(app).get(`/api/matches/${scheduledMatchId}/statistics`),
      request(app)
        .get(`/api/matches/${scheduledMatchId}/commentary`)
        .query({ afterSequence: 0, limit: 10 }),
    ])

    expect(scorecard.status).toBe(200)
    expect(scorecard.body.data.scorecard.status).toBe('scheduled')
    expect(scorecard.body.data.scorecard.innings).toEqual([])

    expect(summary.status).toBe(200)
    expect(summary.body.data.summary.matchId).toBe(scheduledMatchId)
    expect(summary.body.data.summary.currentInnings).toBeNull()
    expect(summary.body.data.summary.currentScore).toBeNull()

    expect(statistics.status).toBe(200)
    expect(statistics.body.data.statistics.innings).toEqual([])

    expect(commentary.status).toBe(200)
    expect(commentary.body.data.items).toEqual([])
    expect(commentary.body.data.pagination).toMatchObject({
      afterSequence: 0,
      limit: 10,
      hasMore: false,
    })

    const persistence = new MatchPersistenceService()
    const started = await persistence.startMatch(scheduledMatchId)
    expect(started?.status).toBe('live')
    const zeroBallSummary = await request(app)
      .get(`/api/matches/${scheduledMatchId}/summary`)
    expect(zeroBallSummary.body.data.summary.currentRunRate).toBe(0)

    const events: ValidatedScoringEvent[] = [
      {
        sequenceNumber: 1,
        inningsNumber: 1,
        overNumber: 0,
        ballNumber: 1,
        batterId: String(teamAPlayers[0]),
        bowlerId: String(teamBPlayers[0]),
        runsOffBat: 1,
        extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
        totalRuns: 1,
        isLegalDelivery: true,
        wicket: { isWicket: false },
        commentary: 'A single from the first batter.',
      },
      {
        sequenceNumber: 2,
        inningsNumber: 1,
        overNumber: 0,
        ballNumber: 2,
        batterId: String(teamAPlayers[1]),
        bowlerId: String(teamBPlayers[0]),
        runsOffBat: 4,
        extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
        totalRuns: 4,
        isLegalDelivery: true,
        wicket: {
          isWicket: true,
          dismissalType: 'caught',
          dismissedPlayerId: String(teamAPlayers[1]),
        },
        commentary: 'Four and a wicket.',
      },
      {
        sequenceNumber: 3,
        inningsNumber: 1,
        overNumber: 0,
        ballNumber: 3,
        batterId: String(teamAPlayers[2]),
        bowlerId: String(teamBPlayers[0]),
        runsOffBat: 0,
        extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
        totalRuns: 1,
        isLegalDelivery: false,
        wicket: { isWicket: false },
        commentary: 'Wide.',
      },
      {
        sequenceNumber: 4,
        inningsNumber: 1,
        overNumber: 0,
        ballNumber: 3,
        batterId: String(teamAPlayers[2]),
        bowlerId: String(teamBPlayers[0]),
        runsOffBat: 0,
        extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
        totalRuns: 0,
        isLegalDelivery: true,
        wicket: { isWicket: false },
        commentary: 'Dot ball.',
      },
    ]
    const publish = vi.fn()
    const insert = vi.spyOn(BallEvent, 'create').mockRejectedValueOnce(new Error('Insert failed'))
    try {
      const simulator = new MatchSimulator(persistence, new SeededRandomGenerator(1), publish)
      await expect(simulator.runOneDelivery(scheduledMatchId)).rejects.toThrow('Insert failed')
      expect(publish).not.toHaveBeenCalled()
      expect((await Match.findById(scheduledMatchId))?.lastEventSequence).toBe(0)
      expect(await BallEvent.countDocuments({ matchId: scheduledMatchId })).toBe(0)
    } finally {
      insert.mockRestore()
    }
    for (const event of events) {
      expect(await persistence.persistBallEvent(scheduledMatchId, event)).not.toBeNull()
    }

    const [scoredScorecard, scoredSummary, scoredStatistics, firstCommentaryPage] =
      await Promise.all([
        request(app).get(`/api/matches/${scheduledMatchId}/scorecard`),
        request(app).get(`/api/matches/${scheduledMatchId}/summary`),
        request(app).get(`/api/matches/${scheduledMatchId}/statistics`),
        request(app)
          .get(`/api/matches/${scheduledMatchId}/commentary`)
          .query({ afterSequence: 0, limit: 2 }),
      ])
    const scoredInnings = scoredScorecard.body.data.scorecard.innings[0]
    expect(scoredInnings.totalRuns).toBe(6)
    expect(scoredInnings.totalWickets).toBe(1)
    expect(scoredInnings.legalBalls).toBe(3)
    expect(scoredInnings.overs).toBe(0.3)
    expect(scoredInnings.extras.total).toBe(1)
    expect(scoredInnings.batting[0]).toMatchObject({
      battingPosition: 1,
      runs: 1,
      ballsFaced: 1,
      strikeRate: 100,
      status: 'batting',
    })
    expect(scoredInnings.batting[1]).toMatchObject({
      runs: 4,
      fours: 1,
      strikeRate: 400,
      status: 'dismissed',
      dismissal: { type: 'caught' },
    })
    expect(scoredInnings.batting[2].isCurrentStriker).toBe(true)
    expect(scoredInnings.bowling[0]).toMatchObject({
      legalBalls: 3,
      runsConceded: 6,
      wickets: 1,
      wides: 1,
      economy: 12,
      isCurrentBowler: true,
    })
    expect(scoredSummary.body.data.summary.currentScore).toEqual({
      runs: 6,
      wickets: 1,
    })
    expect(scoredSummary.body.data.summary.currentRunRate).toBe(12)
    expect(scoredSummary.body.data.summary.recentDeliveries).toHaveLength(4)
    expect(scoredSummary.body.data.summary.lastEventSequence).toBe(4)
    const { matchVersion } = scoredSummary.body.data.summary
    expect(matchVersion).toBeGreaterThan(0)
    expect(scoredScorecard.body.data.scorecard).toMatchObject({ matchVersion, lastEventSequence: 4 })
    expect(scoredStatistics.body.data.statistics.matchVersion).toBe(matchVersion)
    expect(scoredSummary.body.data.summary.recentDeliveries[3].eventId).toEqual(expect.any(String))
    expect(scoredStatistics.body.data.statistics.innings[0]).toMatchObject({
      boundaryCount: { fours: 1, sixes: 0, total: 1 },
      dotBallCount: 1,
      extras: { wides: 1, total: 1 },
      fallOfWickets: [
        { wicket: 1, runs: 5, deliveryNotation: '0.2' },
      ],
      previousPartnerships: [{ runs: 5, legalBalls: 2 }],
      currentPartnership: { runs: 1, legalBalls: 1 },
      overByOver: [
        { overNumber: 0, runs: 6, legalBalls: 3, runRate: 12 },
      ],
    })
    expect(firstCommentaryPage.body.data.items).toHaveLength(2)
    expect(firstCommentaryPage.body.data.items[1]).toMatchObject({
      sequenceNumber: 2,
      deliveryNotation: '0.2',
      outcome: 'Wicket (caught)',
      commentary: 'Four and a wicket.',
    })
    expect(firstCommentaryPage.body.data.pagination.hasMore).toBe(true)

    const secondCommentaryPage = await request(app)
      .get(`/api/matches/${scheduledMatchId}/commentary`)
      .query({ afterSequence: 2, limit: 2 })
    expect(secondCommentaryPage.body.data.items.map(
      (item: { sequenceNumber: number }) => item.sequenceNumber,
    )).toEqual([3, 4])
    expect(secondCommentaryPage.body.data.pagination.nextAfterSequence).toBe(4)

    // Keep this deliberately inconsistent fixture out of simulator recovery
    // even if the test process exits before suite teardown.
    await Match.updateOne({ _id: scheduledMatchId }, { $set: { simulationEnabled: false } })
    const marker = await BallEvent.create({
      matchId: scheduledMatchId,
      eventId: `uncommitted-event-${Date.now()}`,
      sequenceNumber: 5,
      inningsNumber: 1,
      overNumber: 0,
      ballNumber: 4,
      batterId: teamAPlayers[2],
      bowlerId: teamBPlayers[0],
      runsOffBat: 6,
      extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      totalRuns: 6,
      isLegalDelivery: true,
      wicket: { isWicket: false },
      commentary: 'Uncommitted test event.',
    })
    onTestFinished(async () => {
      await BallEvent.deleteOne({ _id: marker._id, matchId: scheduledMatchId })
    })
    const [afterCommittedCursor, statsAfterUncommittedInsert] = await Promise.all([
      request(app)
        .get(`/api/matches/${scheduledMatchId}/commentary`)
        .query({ afterSequence: 4, limit: 2 }),
      request(app).get(`/api/matches/${scheduledMatchId}/statistics`),
    ])
    expect(afterCommittedCursor.body.data.items).toEqual([])
    const recovery = await request(app).get(`/api/matches/${scheduledMatchId}/events`)
      .query({ afterSequence: 4, limit: 2 }).expect(200)
    expect(recovery.body.data.items).toEqual([])
    expect(statsAfterUncommittedInsert.status).toBe(200)
    expect(statsAfterUncommittedInsert.body.data.statistics.innings[0].boundaryCount)
      .toEqual({ fours: 1, sixes: 0, total: 1 })

    // A leftover marker would block the first real tick after restart.
    const manager = new SimulationManager(persistence, new SeededRandomGenerator(5))
    expect(await manager.start(scheduledMatchId)).toBe(false)
    await expect(BallEvent.create({ ...marker.toObject(), _id: new Types.ObjectId(),
      eventId: 'duplicate-' + marker.id })).rejects.toMatchObject({ code: 11000, keyPattern: { sequenceNumber: 1 } })
    await BallEvent.deleteOne({ _id: marker._id, matchId: scheduledMatchId })
    await Match.updateOne({ _id: scheduledMatchId }, { $set: { simulationEnabled: true } })
    const tick = await new MatchSimulator(persistence, new SeededRandomGenerator(5)).runOneDelivery(scheduledMatchId)
    expect(tick?.match.lastEventSequence).toBe(5)
    expect(await BallEvent.countDocuments({ matchId: scheduledMatchId, sequenceNumber: 5 })).toBe(1)
    const replay = await request(app).get(`/api/matches/${scheduledMatchId}/events`)
      .query({ afterSequence: 4, limit: 2 }).expect(200)
    expect(replay.body.data.items).toHaveLength(1)
  })

  it('validates match IDs and returns 404 for missing match read models', async () => {
    const invalid = await request(app).get('/api/matches/not-an-object-id/scorecard')
    expect(invalid.status).toBe(400)

    const missingId = '507f1f77bcf86cd799439099'
    const [scorecard, summary, statistics, commentary] = await Promise.all([
      request(app).get(`/api/matches/${missingId}/scorecard`),
      request(app).get(`/api/matches/${missingId}/summary`),
      request(app).get(`/api/matches/${missingId}/statistics`),
      request(app).get(`/api/matches/${missingId}/commentary`),
    ])

    expect(scorecard.status).toBe(404)
    expect(summary.status).toBe(404)
    expect(statistics.status).toBe(404)
    expect(commentary.status).toBe(404)
  })

  it('rejects unauthenticated and normal-user match creation', async () => {
    const body = {
      title: 'Temporary API Match',
      teamAId,
      teamBId,
      teamAPlayingXI: teamAPlayers.map(String),
      teamBPlayingXI: teamBPlayers.map(String),
      format: 'T20',
      venue: 'API Test Venue',
      scheduledAt: new Date(Date.now() + 60_000).toISOString(),
      simulationEnabled: true,
    }
    const unauthenticated = await request(app).post('/api/matches').send(body)
    expect(unauthenticated.status).toBe(401)

    const normalUserResult = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${userToken}`)
      .send(body)
    expect(normalUserResult.status).toBe(403)
  })

  it('rejects invalid and expired JWTs and normal-user match control', async () => {
    const expiredToken = jwt.sign(
      {
        sub: String(normalUser._id),
        role: 'user',
        email: normalUser.email,
        type: 'access',
      },
      env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: -1,
        issuer: 'krikbuzz-live',
      },
    )

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-valid-jwt')
    expect(invalid.status).toBe(401)

    const expired = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
    expect(expired.status).toBe(401)

    const start = await request(app)
      .post(`/api/matches/${matchId || '507f1f77bcf86cd799439099'}/start`)
      .set('Authorization', `Bearer ${userToken}`)
    expect([401, 403, 404]).toContain(start.status)
  })

  it('rejects identical teams and invalid playing XIs', async () => {
    const identical = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Identical Team Test',
        teamAId,
        teamBId: teamAId,
        teamAPlayingXI: teamAPlayers.map(String),
        teamBPlayingXI: teamAPlayers.map(String),
        format: 'T20',
        venue: 'API Test Venue',
        scheduledAt: new Date(Date.now() + 60_000).toISOString(),
        simulationEnabled: true,
      })
    expect(identical.status).toBe(400)

    const invalidXI = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Invalid XI Test',
        teamAId,
        teamBId,
        teamAPlayingXI: teamAPlayers.slice(0, 10).map(String),
        teamBPlayingXI: teamBPlayers.map(String),
        format: 'T20',
        venue: 'API Test Venue',
        scheduledAt: new Date(Date.now() + 60_000).toISOString(),
        simulationEnabled: true,
      })
    expect(invalidXI.status).toBe(400)
  })

  it('completes a deterministic two-innings match and preserves database consistency', async () => {
    const login = await request(app).post('/api/auth/login')
      .send({ email: adminUser.email, password: 'TemporaryApiPassword!123' }).expect(200)
    const authorization = 'Bearer ' + login.body.data.accessToken
    const created = await request(app)
      .post('/api/matches')
      .set('Authorization', authorization)
      .send({
        title: 'Deterministic Full Match',
        teamAId,
        teamBId,
        teamAPlayingXI: teamAPlayers.map(String),
        teamBPlayingXI: teamBPlayers.map(String),
        format: 'T20',
        venue: 'Deterministic Test Ground',
        scheduledAt: new Date(Date.now() + 60_000).toISOString(),
        simulationEnabled: true,
        toss: { tossWinnerId: teamAId, tossDecision: 'bat' },
      })
    expect(created.status).toBe(201)
    const fullMatchId = created.body.data.match._id as string
    readModelIds.push(fullMatchId)
    const server = createServer(app)
    initializeSocketServer(server)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Missing test port')
    const manager = new SimulationManager(new MatchPersistenceService(),
      new SeededRandomGenerator(20261224), event => matchBroadcaster.publish(event), undefined, 10, 30)
    const viewers = [{}, { token: userToken }, { token: login.body.data.accessToken }].map(auth => ({
      socket: io('http://127.0.0.1:' + address.port, { auth, autoConnect: false, transports: ['websocket'] }),
      balls: [] as number[], scores: [] as number[], commentary: [] as string[],
      totals: [] as number[], order: [] as string[],
      innings: [] as number[], results: [] as string[], statuses: [] as string[],
    }))
    try {
      for (const method of ['start', 'pause', 'resume'] as const) {
        vi.spyOn(simulationManager, method).mockImplementation(manager[method].bind(manager))
      }
      for (const viewer of viewers) {
        const socket = viewer.socket
        socket.on('match:ball', ball => {
          viewer.order.push('ball')
          viewer.balls.push(ball.sequenceNumber)
          viewer.commentary.push(ball.commentary)
        })
        socket.on('match:score:update', update => {
          viewer.order.push('score')
          viewer.scores.push(update.sequenceNumber)
          viewer.totals.push(update.score.runs)
        })
        socket.on('match:innings:complete', update => viewer.innings.push(update.inningsNumber))
        socket.on('match:status:update', update => viewer.statuses.push(update.status))
        socket.on('match:complete', update => viewer.results.push(update.result.summary))
        socket.connect()
        expect(await socket.timeout(3000).emitWithAck('match:join', { matchId: fullMatchId }))
          .toMatchObject({ success: true })
      }
      const control = (action: string) => request(server).post('/api/matches/' +
        (action === 'start' ? fullMatchId.toUpperCase() : fullMatchId) + '/' + action)
        .set('Authorization', authorization).expect(200)
      await control('start')
      await vi.waitFor(() => {
        for (const viewer of viewers) expect(viewer.scores.length).toBeGreaterThan(0)
      })
      await control('pause')
      expect(manager.isRunning(fullMatchId)).toBe(false)
      const paused = await Match.findById(fullMatchId)
      expect(paused?.status).toBe('paused')
      expect(await BallEvent.countDocuments({ matchId: fullMatchId })).toBe(paused?.lastEventSequence)
      await control('resume')
      await vi.waitFor(() => {
        for (const viewer of viewers) expect(viewer.results).toHaveLength(1)
      }, { timeout: 100_000, interval: 100 })
      expect(manager.isRunning(fullMatchId)).toBe(false)
    } finally {
      viewers.forEach(viewer => viewer.socket.disconnect())
      vi.restoreAllMocks()
      await manager.stopAll()
      await closeSocketServer()
    }

    const [match, eventDocuments] = await Promise.all([
      Match.findById(fullMatchId).lean().exec(),
      BallEvent.find({ matchId: fullMatchId })
        .sort({ sequenceNumber: 1 })
        .lean()
        .exec(),
    ])
    expect(match).not.toBeNull()
    expect(match?.status).toBe('completed')
    expect(match?.innings).toHaveLength(2)
    expect(match?.currentInnings).toBeNull()
    expect(match?.result.type).not.toBeNull()
    expect(match?.lastEventSequence).toBe(eventDocuments.length)
    expect(eventDocuments.length).toBeGreaterThan(0)

    const sequences = eventDocuments.map((event) => event.sequenceNumber)
    const totals = new Map<number, number>()
    const runningScores = eventDocuments.map(event => {
      const runs = (totals.get(event.inningsNumber) ?? 0) + event.totalRuns
      totals.set(event.inningsNumber, runs)
      return runs
    })
    expect(sequences).toEqual(Array.from({ length: sequences.length }, (_, i) => i + 1))
    for (const viewer of viewers) {
      expect(viewer.order).toEqual(sequences.flatMap(() => ['ball', 'score']))
      expect(viewer.totals).toEqual(runningScores)
      expect(viewer.balls).toEqual(sequences)
      expect(viewer.scores).toEqual(sequences)
      expect(viewer.commentary).toEqual(eventDocuments.map(event => event.commentary))
      expect(viewer.innings).toEqual([1, 2])
      expect(viewer.statuses).toEqual(['live', 'paused', 'live', 'completed'])
      expect(viewer.results).toEqual([match?.result.summary])
    }
    expect(sequences).toEqual([...sequences].sort((left, right) => left - right))
    expect(new Set(sequences).size).toBe(sequences.length)

    for (const innings of match?.innings ?? []) {
      const inningsEvents = eventDocuments.filter(
        (event) => event.inningsNumber === innings.inningsNumber,
      )
      const runs = inningsEvents.reduce(
        (total, event) => total + event.totalRuns,
        0,
      )
      const legalBalls = inningsEvents.reduce(
        (total, event) => total + Number(event.isLegalDelivery),
        0,
      )
      const wickets = inningsEvents.reduce(
        (total, event) => total + Number(event.wicket.isWicket),
        0,
      )
      expect(runs).toBe(innings.runs)
      expect(legalBalls).toBe(innings.legalBalls)
      expect(wickets).toBe(innings.wickets)
    }

    const [summary, scorecard, statistics, commentary] = await Promise.all([
      request(app).get(`/api/matches/${fullMatchId}/summary`),
      request(app).get(`/api/matches/${fullMatchId}/scorecard`),
      request(app).get(`/api/matches/${fullMatchId}/statistics`),
      request(app)
        .get(`/api/matches/${fullMatchId}/commentary`)
        .query({ afterSequence: 0, limit: 100 }),
    ])
    expect(summary.status).toBe(200)
    expect(scorecard.status).toBe(200)
    expect(statistics.status).toBe(200)
    expect(commentary.status).toBe(200)
    expect(summary.body.data.summary.status).toBe('completed')
    expect(scorecard.body.data.scorecard.innings).toHaveLength(2)
    expect(statistics.body.data.statistics.innings).toHaveLength(2)
    for (const card of scorecard.body.data.scorecard.innings) {
      const rows = eventDocuments.filter(event => event.inningsNumber === card.inningsNumber)
      expect(card.batting.reduce((sum: number, row: { runs: number }) => sum + row.runs, 0))
        .toBe(rows.reduce((sum, row) => sum + row.runsOffBat, 0))
      expect(card.bowling.reduce((sum: number, row: { legalBalls: number }) => sum + row.legalBalls, 0))
        .toBe(rows.filter(row => row.isLegalDelivery).length)
    }
    expect(commentary.body.data.items.map((row: { commentary: string }) => row.commentary))
      .toEqual(eventDocuments.slice(0, 100).map(row => row.commentary))
  }, 120_000)

  it('creates a match and enforces lifecycle controls', async () => {
    const created = await request(app)
      .post('/api/matches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Temporary API Match',
        teamAId,
        teamBId,
        teamAPlayingXI: teamAPlayers.map(String),
        teamBPlayingXI: teamBPlayers.map(String),
        format: 'T20',
        venue: 'API Test Venue',
        scheduledAt: new Date(Date.now() + 60_000).toISOString(),
        simulationEnabled: true,
        toss: { tossWinnerId: teamAId, tossDecision: 'bat' },
      })
    expect(created.status).toBe(201)
    matchId = created.body.data.match._id

    const normalStart = await request(app)
      .post(`/api/matches/${matchId}/start`)
      .set('Authorization', `Bearer ${userToken}`)
    expect(normalStart.status).toBe(403)

    const duplicateStart = await request(app)
      .post(`/api/matches/${matchId}/start`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(duplicateStart.status).toBe(200)

    const [liveScorecard, liveSummary] = await Promise.all([
      request(app).get(`/api/matches/${matchId}/scorecard`),
      request(app).get(`/api/matches/${matchId}/summary`),
    ])
    expect(liveScorecard.status).toBe(200)
    expect(liveScorecard.body.data.scorecard.innings).toHaveLength(1)
    expect(liveScorecard.body.data.scorecard.innings[0].batting).toHaveLength(11)
    expect(liveScorecard.body.data.scorecard.innings[0].batting[0].battingPosition)
      .toBe(1)
    expect(liveScorecard.body.data.scorecard.innings[0].batting[0].status)
      .toBe('batting')
    expect(liveScorecard.body.data.scorecard.innings[0].batting[2].status)
      .toBe('yet_to_bat')
    expect(liveScorecard.body.data.scorecard.innings[0].bowling).toHaveLength(1)
    expect(liveScorecard.body.data.scorecard.innings[0].bowling[0].isCurrentBowler)
      .toBe(true)
    expect(liveSummary.status).toBe(200)
    expect(liveSummary.body.data.summary.status).toBe('live')
    expect(liveSummary.body.data.summary.currentInnings).toBe(1)
    expect(Number.isFinite(liveSummary.body.data.summary.currentRunRate)).toBe(true)

    const startConflict = await request(app)
      .post(`/api/matches/${matchId}/start`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(startConflict.status).toBe(409)

    const paused = await request(app)
      .post(`/api/matches/${matchId}/pause`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(paused.status).toBe(200)

    const resumed = await request(app)
      .post(`/api/matches/${matchId}/resume`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(resumed.status).toBe(200)

    const cancelled = await request(app)
      .post(`/api/matches/${matchId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(cancelled.status).toBe(200)

    const restartConflict = await request(app)
      .post(`/api/matches/${matchId}/start`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(restartConflict.status).toBe(409)
  })

  it('lists matches and retrieves committed event history with sequence filtering', async () => {
    const list = await request(app)
      .get('/api/matches')
      .query({ status: 'scheduled', page: 1, limit: 20 })
    expect(list.status).toBe(200)

    if (matchId) {
      await BallEvent.create([
        {
          matchId,
          eventId: `api-test-event-${Date.now()}-1`,
          sequenceNumber: 1,
          inningsNumber: 1,
          overNumber: 0,
          ballNumber: 1,
          batterId: teamAPlayers[0],
          bowlerId: teamBPlayers[0],
          runsOffBat: 1,
          extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
          totalRuns: 1,
          isLegalDelivery: true,
          wicket: { isWicket: false },
          commentary: 'API test delivery',
        },
        {
          matchId,
          eventId: `api-test-event-${Date.now()}-2`,
          sequenceNumber: 2,
          inningsNumber: 1,
          overNumber: 0,
          ballNumber: 2,
          batterId: teamAPlayers[1],
          bowlerId: teamBPlayers[0],
          runsOffBat: 4,
          extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
          totalRuns: 4,
          isLegalDelivery: true,
          wicket: { isWicket: false },
          commentary: 'API test boundary',
        },
      ])
      await Match.updateOne({ _id: matchId }, { $set: { lastEventSequence: 2 } })
    }

    const events = await request(app)
      .get(`/api/matches/${matchId}/events`)
      .query({ afterSequence: 0, limit: 50 })
    expect(events.status).toBe(200)
    expect(events.body.data.items.map((event: { sequenceNumber: number }) => event.sequenceNumber))
      .toEqual([1, 2])

    const afterOne = await request(app)
      .get(`/api/matches/${matchId}/events`)
      .query({ afterSequence: 1, limit: 50 })
    expect(afterOne.body.data.items.map((event: { sequenceNumber: number }) => event.sequenceNumber))
      .toEqual([2])
  })
})
