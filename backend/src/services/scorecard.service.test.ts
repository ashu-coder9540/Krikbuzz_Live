import { Types } from 'mongoose'
import { describe, expect, it } from 'vitest'
import type { IMatchInnings } from '../models/match.model.js'
import type { BallEvent as BallEventData } from '../types/cricket.types.js'
import { buildAdvancedInningsStatistics } from './scorecard.service.js'

const batterA = new Types.ObjectId()
const batterB = new Types.ObjectId()
const batterC = new Types.ObjectId()
const bowler = new Types.ObjectId()

function createInnings(overrides: Partial<IMatchInnings> = {}): IMatchInnings {
  return {
    inningsNumber: 1,
    battingTeam: new Types.ObjectId(),
    bowlingTeam: new Types.ObjectId(),
    runs: 6,
    wickets: 1,
    legalBalls: 2,
    striker: batterA,
    nonStriker: batterC,
    currentBowler: bowler,
    extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
    battingStats: [],
    bowlingStats: [],
    target: null,
    isCompleted: false,
    battingOrder: [batterA, batterB, batterC],
    nextBatterIndex: 3,
    previousBowler: undefined,
    currentOverBowlerRuns: 5,
    currentOverLegalBalls: 2,
    ...overrides,
  }
}

function createEvent(
  sequenceNumber: number,
  overrides: Partial<BallEventData> = {},
): BallEventData {
  return {
    _id: new Types.ObjectId(),
    matchId: new Types.ObjectId(),
    eventId: `event-${sequenceNumber}`,
    sequenceNumber,
    inningsNumber: 1,
    overNumber: 0,
    ballNumber: sequenceNumber,
    batterId: batterA,
    bowlerId: bowler,
    runsOffBat: 0,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    totalRuns: 0,
    isLegalDelivery: true,
    wicket: { isWicket: false },
    commentary: `Delivery ${sequenceNumber}`,
    createdAt: new Date('2026-12-24T00:00:00.000Z'),
    updatedAt: new Date('2026-12-24T00:00:00.000Z'),
    ...overrides,
  }
}

const players = new Map([
  [String(batterA), { _id: batterA, name: 'Batter A' }],
  [String(batterB), { _id: batterB, name: 'Batter B' }],
  [String(batterC), { _id: batterC, name: 'Batter C' }],
  [String(bowler), { _id: bowler, name: 'Bowler' }],
])

describe('scorecard derived statistics', () => {
  it('derives boundaries, extras, fall of wicket, partnerships and over progression', () => {
    const events = [
      createEvent(1, { batterId: batterA, runsOffBat: 1, totalRuns: 1 }),
      createEvent(2, {
        batterId: batterB,
        ballNumber: 2,
        runsOffBat: 4,
        totalRuns: 4,
        wicket: {
          isWicket: true,
          dismissalType: 'caught',
          dismissedPlayerId: batterB,
          bowlerId: bowler,
        },
      }),
      createEvent(3, {
        batterId: batterA,
        ballNumber: 3,
        extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
        totalRuns: 1,
        isLegalDelivery: false,
      }),
    ]

    const stats = buildAdvancedInningsStatistics(createInnings(), events, players)

    expect(stats.boundaryCount).toEqual({ fours: 1, sixes: 0, total: 1 })
    expect(stats.dotBallCount).toBe(0)
    expect(stats.extras).toEqual({
      wides: 1,
      noBalls: 0,
      byes: 0,
      legByes: 0,
      total: 1,
    })
    expect(stats.fallOfWickets).toEqual([
      expect.objectContaining({
        wicket: 1,
        runs: 5,
        deliveryNotation: '0.2',
        dismissedPlayer: { id: String(batterB), name: 'Batter B' },
      }),
    ])
    expect(stats.previousPartnerships).toEqual([
      expect.objectContaining({
        partnershipNumber: 1,
        runs: 5,
        legalBalls: 2,
        players: [
          { id: String(batterA), name: 'Batter A' },
          { id: String(batterB), name: 'Batter B' },
        ],
      }),
    ])
    expect(stats.currentPartnership).toEqual(
      expect.objectContaining({
        partnershipNumber: 2,
        runs: 1,
        legalBalls: 0,
        players: [
          { id: String(batterA), name: 'Batter A' },
          { id: String(batterC), name: 'Batter C' },
        ],
      }),
    )
    expect(stats.overByOver).toEqual([
      expect.objectContaining({
        overNumber: 0,
        runs: 6,
        legalBalls: 2,
        cumulativeRuns: 6,
        cumulativeLegalBalls: 2,
        runRate: 18,
      }),
    ])
  })

  it('returns empty advanced metrics for an innings with no deliveries', () => {
    const emptyInnings = createInnings({
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      isCompleted: true,
    })

    const stats = buildAdvancedInningsStatistics(emptyInnings, [], players)

    expect(stats.boundaryCount).toEqual({ fours: 0, sixes: 0, total: 0 })
    expect(stats.dotBallCount).toBe(0)
    expect(stats.extras.total).toBe(0)
    expect(stats.fallOfWickets).toEqual([])
    expect(stats.currentPartnership).toBeNull()
    expect(stats.previousPartnerships).toEqual([])
    expect(stats.overByOver).toEqual([])
  })

  it('records the final unbeaten partnership as previous when an innings ends', () => {
    const completedInnings = createInnings({
      runs: 1,
      wickets: 0,
      legalBalls: 2,
      extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      isCompleted: true,
    })
    const events = [
      createEvent(1, { runsOffBat: 1, totalRuns: 1 }),
      createEvent(2, { ballNumber: 2 }),
    ]

    const stats = buildAdvancedInningsStatistics(
      completedInnings,
      events,
      players,
    )

    expect(stats.currentPartnership).toBeNull()
    expect(stats.previousPartnerships).toEqual([
      expect.objectContaining({
        partnershipNumber: 1,
        runs: 1,
        legalBalls: 2,
      }),
    ])
  })
})
