import 'dotenv/config'
import mongoose, { Types } from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import app from '../app.js'
import { connectDB } from '../config/db.js'
import { User } from '../models/user.model.js'
import { Team } from '../models/team.model.js'
import { Player } from '../models/player.model.js'
import { Match } from '../models/match.model.js'
import { BallEvent } from '../models/ball-event.model.js'
import { generateAccessToken } from '../utils/jwt.js'

let adminUser: InstanceType<typeof User>
let normalUser: InstanceType<typeof User>
let adminToken = ''
let userToken = ''
let teamAId = ''
let teamBId = ''
let teamAPlayers: Types.ObjectId[] = []
let teamBPlayers: Types.ObjectId[] = []
let matchId = ''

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

    const duplicateStart = await request(app)
      .post(`/api/matches/${matchId}/start`)
      .set('Authorization', `Bearer ${adminToken}`)
    expect(duplicateStart.status).toBe(200)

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
