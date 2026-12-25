import 'dotenv/config'
import mongoose, { Types } from 'mongoose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { connectDB } from '../config/db.js'
import { predictionRewards, scoringVersion } from '../config/prediction.config.js'
import { deliveryOutcomes, overRunBands, overWicketOptions } from '../types/prediction.types.js'
import { BallEvent } from './ball-event.model.js'
import { Match } from './match.model.js'
import { User } from './user.model.js'
import { PredictionOpportunity } from './prediction-opportunity.model.js'
import { Prediction } from './prediction.model.js'
import { PointsLedger } from './points-ledger.model.js'

const id = () => new Types.ObjectId()
const matchId = id()
const teams = [id().toHexString(), id().toHexString()]
const opensAt = new Date('2026-12-25T10:00:00Z')
const closesAt = new Date('2026-12-25T10:00:07Z')
const evaluatedAt = new Date('2026-12-25T10:00:10Z')
const windowData = {
  matchId, predictionType: 'NEXT_BALL' as const, opportunityKey: 'ball:43', targetSequence: 43,
  inningsNumber: 1 as const, opensAt, closesAt, allowedSelections: [...deliveryOutcomes],
}
const winner = {
  matchId, predictionType: 'MATCH_WINNER', opportunityKey: 'winner',
  opensAt, closesAt, allowedSelections: teams,
}
const pick = {
  matchId, userId: id(), opportunityId: id(), predictionType: 'NEXT_BALL' as const, selection: 'WIDE' as const,
  targetSequence: 43, submittedAt: opensAt, lockDeadline: closesAt,
}
const ledger = {
  matchId, userId: pick.userId, predictionId: id(), opportunityId: pick.opportunityId,
  points: predictionRewards.NEXT_BALL, reason: 'CORRECT' as const, scoringVersion,
}

describe('prediction opportunity validation', () => {
  it('defaults open windows to the versioned rewards', async () => {
    const next = new PredictionOpportunity(windowData)
    const match = new PredictionOpportunity(winner)
    await Promise.all([next.validate(), match.validate()])
    expect(next).toMatchObject({ rewardPoints: 10, scoringVersion, status: 'OPEN', admissionCount: 0, revision: 1 })
    expect(match.rewardPoints).toBe(100)
  })

  it.each([
    { predictionType: 'TOSS_WINNER', opportunityKey: 'toss', allowedSelections: teams },
    { predictionType: 'NEXT_OVER_RUNS', opportunityKey: 'over-runs:2:0', inningsNumber: 2,
      overNumber: 0, allowedSelections: [...overRunBands] },
    { predictionType: 'WICKET_IN_OVER', opportunityKey: 'over-wicket:2:19', inningsNumber: 2,
      overNumber: 19, allowedSelections: [...overWicketOptions] },
  ])('supports the optional $predictionType shape', async data => {
    await new PredictionOpportunity({ matchId, opensAt, closesAt, ...data }).validate()
  })

  it.each([
    { matchId: undefined }, { predictionType: 'UNKNOWN' }, { status: 'PENDING' },
    { opportunityKey: 'ball:44' }, { closesAt: opensAt }, { opensAt: evaluatedAt },
    { targetSequence: 0 }, { targetSequence: 1.5 }, { targetSequence: undefined },
    { inningsNumber: 3 }, { inningsNumber: undefined }, { overNumber: 1 },
    { allowedSelections: undefined }, { allowedSelections: [] },
    { allowedSelections: ['WIDE', 'WIDE'] }, { allowedSelections: ['INVALID', ...deliveryOutcomes.slice(1)] },
    { rewardPoints: -1 }, { rewardPoints: 0.5 }, { scoringVersion: 0 },
    { status: 'LOCKED' }, { status: 'RESOLVED' }, { status: 'VOID' }, { actualOutcome: 'WIDE' },
    { workStatus: 'READY' }, { ...winner, targetSequence: 1, inningsNumber: undefined },
  ])('rejects invalid window %j', async change => {
    await expect(new PredictionOpportunity({ ...windowData, ...change }).validate())
      .rejects.toBeInstanceOf(mongoose.Error.ValidationError)
  })

  it('checks winner options and delivery evidence', async () => {
    for (const allowedSelections of [[teams[0], teams[0]], ['a', 'b'], [...teams, id().toHexString()]]) {
      await expect(new PredictionOpportunity({ ...winner, allowedSelections }).validate()).rejects.toThrow()
    }
    const resolved = {
      ...windowData, status: 'RESOLVED', lockedAt: closesAt, lockReason: 'deadline',
      resolvedAt: evaluatedAt, actualOutcome: 'WIDE', workStatus: 'READY', outcomeEventId: 'sim-' + matchId + '-43',
    }
    await new PredictionOpportunity(resolved).validate()
    await expect(new PredictionOpportunity({ ...resolved, actualOutcome: 'YES' }).validate()).rejects.toThrow()
    await expect(new PredictionOpportunity({ ...resolved, outcomeEventId: undefined }).validate()).rejects.toThrow()
    await new PredictionOpportunity({ ...winner, status: 'VOID', voidReason: 'Cancelled',
      resolvedAt: evaluatedAt, workStatus: 'DONE' }).validate()
  })
})

describe('prediction grades', () => {
  it('validates a team selection and defaults a next-ball prediction to pending', async () => {
    await new Prediction({ ...pick, predictionType: 'MATCH_WINNER', selection: teams[0],
      targetSequence: undefined }).validate()
    const next = new Prediction(pick)
    await next.validate()
    expect(next).toMatchObject({ status: 'PENDING', pointsAwarded: 0 })
    for (const selection of deliveryOutcomes) await new Prediction({ ...pick, selection }).validate()
  })

  it.each([
    { userId: undefined }, { matchId: undefined }, { opportunityId: undefined }, { opportunityId: 'bad-id' },
    { predictionType: 'INVALID' }, { targetSequence: undefined }, { targetSequence: -1 },
    { selection: undefined }, { selection: 'SIX' }, { selection: { runs: 4 } }, { selection: ['DOT'] },
    { selection: teams[0] }, { lockDeadline: undefined }, { submittedAt: closesAt },
    { status: 'LOCKED' }, { pointsAwarded: -1 }, { pointsAwarded: 1 }, { actualOutcome: 'WIDE' },
    { evaluatedAt }, { status: 'CORRECT', actualOutcome: 'DOT', pointsAwarded: 10, evaluatedAt },
    { status: 'INCORRECT', actualOutcome: 'WIDE', evaluatedAt }, { status: 'VOID', pointsAwarded: 1, evaluatedAt },
    { status: 'CORRECT', actualOutcome: 'WIDE', pointsAwarded: 0.5, evaluatedAt },
    { status: 'INCORRECT', actualOutcome: 'DOT' }, { status: 'VOID', evaluatedAt: new Date(0) },
  ])('rejects invalid prediction %j', async change => {
    await expect(new Prediction({ ...pick, ...change }).validate()).rejects.toBeInstanceOf(mongoose.Error.ValidationError)
  })

  it('accepts consistent terminal results', async () => {
    await new Prediction({ ...pick, status: 'CORRECT', actualOutcome: 'WIDE', pointsAwarded: 10, evaluatedAt }).validate()
    await new Prediction({ ...pick, status: 'INCORRECT', actualOutcome: 'NO_BALL', evaluatedAt }).validate()
    await new Prediction({ ...pick, status: 'VOID', evaluatedAt }).validate()
  })
})

describe('ledger validation', () => {
  it.each([
    { points: -1 }, { points: 0 }, { points: 2.5 }, { points: Number.MAX_SAFE_INTEGER + 1 },
    { points: '10' }, { points: true }, { points: undefined }, { reason: 'BONUS' },
    { reason: 'INCORRECT' }, { reason: 'VOID' }, { predictionId: undefined }, { scoringVersion: 0 },
  ])('rejects invalid entry %j', async change => {
    await expect(new PointsLedger({ ...ledger, ...change }).validate()).rejects.toBeInstanceOf(mongoose.Error.ValidationError)
  })

  it('records zero only for incorrect and void outcomes', async () => {
    for (const reason of ['INCORRECT', 'VOID']) await new PointsLedger({ ...ledger, reason, points: 0 }).validate()
  })
})

describe('MongoDB prediction indexes and persistence', () => {
  beforeAll(async () => {
    await connectDB()
    await Promise.all([PredictionOpportunity.init(), Prediction.init(), PointsLedger.init()])
  })
  afterAll(async () => {
    if (mongoose.connection.readyState !== 1) return
    try {
      await PointsLedger.deleteMany({ matchId })
      await Prediction.deleteMany({ matchId })
      await PredictionOpportunity.deleteMany({ matchId })
    } finally {
      await mongoose.disconnect()
    }
  })

  it('uses the existing connection and reference model names', () => {
    expect(Prediction.db).toBe(Match.db)
    expect(Prediction.schema.path('userId').options.ref).toBe(User.modelName)
    expect(PredictionOpportunity.schema.path('matchId').options.ref).toBe(Match.modelName)
    expect(Prediction.schema.path('opportunityId').options.ref).toBe(PredictionOpportunity.modelName)
    expect(PointsLedger.schema.path('predictionId').options.ref).toBe(Prediction.modelName)
    expect(BallEvent.schema.path('sequenceNumber')).toBeDefined()
  })

  it('builds the declared indexes without TTL', async () => {
    for (const model of [PredictionOpportunity, Prediction, PointsLedger]) {
      const indexes = await model.collection.indexes()
      for (const [key, options] of model.schema.indexes()) {
        expect(indexes).toContainEqual(expect.objectContaining({
          key, ...(options.unique ? { unique: true } : {}),
          ...(options.partialFilterExpression ? { partialFilterExpression: options.partialFilterExpression } : {}),
        }))
      }
      expect(indexes.every(index => index.expireAfterSeconds == null)).toBe(true)
    }
  })

  it('supports the expected compound queries in field order', async () => {
    const keys = async (model: typeof PredictionOpportunity | typeof Prediction | typeof PointsLedger) =>
      (await model.collection.indexes()).map(index => Object.entries(index.key)
        .map(([field, direction]) => direction === -1 ? '-' + field : field).join(' '))
    expect(await keys(PredictionOpportunity)).toEqual(expect.arrayContaining([
      'matchId opportunityKey', 'matchId status closesAt', 'status closesAt _id',
      'matchId targetSequence', 'workStatus nextAttemptAt _id',
    ]))
    expect(await keys(Prediction)).toEqual(expect.arrayContaining([
      'userId opportunityId', 'opportunityId status _id', 'userId -submittedAt -_id',
      'matchId -submittedAt -_id', 'userId matchId -submittedAt -_id',
    ]))
    expect(await keys(PointsLedger)).toEqual(expect.arrayContaining([
      'predictionId', 'userId -createdAt -_id', 'userId matchId createdAt', 'matchId userId createdAt',
    ]))
  })

  it('preserves a custom reward snapshot and rejects a duplicate window', async () => {
    const entry = await PredictionOpportunity.create({ ...windowData, rewardPoints: 15, scoringVersion: 2 })
    expect(entry.createdAt).toBeInstanceOf(Date)
    expect(entry.toJSON()).not.toHaveProperty('__v')
    entry.rewardPoints = 300
    entry.scoringVersion = 3
    await expect(entry.save()).rejects.toMatchObject({
      errors: { rewardPoints: expect.anything(), scoringVersion: expect.anything() },
    })
    expect(await PredictionOpportunity.findById(entry._id).lean()).toMatchObject({ rewardPoints: 15, scoringVersion: 2 })
    await expect(PredictionOpportunity.create(windowData)).rejects.toMatchObject({ code: 11000 })
  })

  it('permits different fans but rejects another pick for the same fan and opportunity', async () => {
    await Prediction.create(pick)
    await Prediction.create({ ...pick, userId: id() })
    await expect(Prediction.create({ ...pick, selection: 'DOT' })).rejects.toMatchObject({ code: 11000 })
  })

  it('inserts only one ledger entry per prediction', async () => {
    const row = await PointsLedger.create(ledger)
    expect(row.createdAt).toBeInstanceOf(Date)
    expect(row.toJSON()).not.toHaveProperty('updatedAt')
    row.points = 200
    await expect(row.save()).rejects.toMatchObject({ errors: { points: expect.anything() } })
    expect((await PointsLedger.findById(row._id))?.points).toBe(ledger.points)
    await expect(PointsLedger.create({ ...ledger, reason: 'VOID', points: 0 })).rejects.toMatchObject({ code: 11000 })
  })

  it('populates the stored prediction and opportunity from ledger references', async () => {
    const window = await PredictionOpportunity.create({
      ...windowData, opportunityKey: 'ball:44', targetSequence: 44,
      status: 'VOID', workStatus: 'DONE', voidReason: 'Cancelled', resolvedAt: evaluatedAt,
    })
    const prediction = await Prediction.create({
      ...pick, opportunityId: window._id, targetSequence: 44, status: 'VOID', evaluatedAt,
    })
    const row = await PointsLedger.create({
      ...ledger, opportunityId: window._id, predictionId: prediction._id, reason: 'VOID', points: 0,
    })
    const stored = await PointsLedger.findById(row._id)
      .populate('predictionId', 'status').populate('opportunityId', 'opportunityKey').lean()
    expect(stored).toMatchObject({
      predictionId: { status: 'VOID' }, opportunityId: { opportunityKey: 'ball:44' },
    })
  })
})
