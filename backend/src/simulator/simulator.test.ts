import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ScoringMatchState } from '../types/cricket.types.js'
import { generateBallEvent, generateBallOutcome } from './ball-generator.js'
import { defaultBallProbabilityConfig, validateProbabilityConfig } from './probability.config.js'
import { NormalRandomGenerator, SeededRandomGenerator } from './random-generator.js'
import { MatchPersistenceService } from '../services/match-persistence.service.js'
import { SimulationManager } from './simulation-manager.js'

const XI_A = Array.from({ length: 11 }, (_, index) => `team-a-${index + 1}`)
const XI_B = Array.from({ length: 11 }, (_, index) => `team-b-${index + 1}`)

function liveMatch(): ScoringMatchState {
  return {
    matchId: '507f1f77bcf86cd799439011',
    format: 'T20',
    status: 'live',
    teamA: '507f1f77bcf86cd799439012',
    teamB: '507f1f77bcf86cd799439013',
    teamAPlayingXI: XI_A,
    teamBPlayingXI: XI_B,
    innings: [
      {
        inningsNumber: 1,
        battingTeam: '507f1f77bcf86cd799439012',
        bowlingTeam: '507f1f77bcf86cd799439013',
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        striker: XI_A[0]!,
        nonStriker: XI_A[1]!,
        currentBowler: XI_B[0]!,
        previousBowler: null,
        extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
        battingStats: [],
        bowlingStats: [],
        target: null,
        isCompleted: false,
        battingOrder: XI_A,
        nextBatterIndex: 2,
        currentOverBowlerRuns: 0,
        currentOverLegalBalls: 0,
      },
    ],
    currentInnings: 1,
    maxOvers: 20,
    lastEventSequence: 0,
    result: { type: null, winnerTeamId: null, summary: '' },
  }
}

describe('weighted ball generation', () => {
  it('accepts the configured 100 percent distribution', () => {
    expect(() => validateProbabilityConfig(defaultBallProbabilityConfig)).not.toThrow()
  })

  it('rejects invalid probability totals', () => {
    expect(() =>
      validateProbabilityConfig({ ...defaultBallProbabilityConfig, dot: 31 }),
    ).toThrow(/sum to 100/)
  })

  it('rejects negative probability values', () => {
    expect(() =>
      validateProbabilityConfig({ ...defaultBallProbabilityConfig, dot: -1 }),
    ).toThrow(/non-negative/)
  })

  it('produces reproducible outcomes with identical seeds', () => {
    const first = new SeededRandomGenerator(12345)
    const second = new SeededRandomGenerator(12345)
    const firstOutcomes = Array.from({ length: 25 }, () =>
      generateBallOutcome(defaultBallProbabilityConfig, first),
    )
    const secondOutcomes = Array.from({ length: 25 }, () =>
      generateBallOutcome(defaultBallProbabilityConfig, second),
    )
    expect(firstOutcomes).toEqual(secondOutcomes)
  })

  it('generates valid supported events', () => {
    const event = generateBallEvent(
      liveMatch(),
      new SeededRandomGenerator(42),
      defaultBallProbabilityConfig,
    )
    expect(event.sequenceNumber).toBe(1)
    expect(event.inningsNumber).toBe(1)
    expect(XI_A).toContain(event.batterId)
    expect(XI_B).toContain(event.bowlerId)
    expect(event.totalRuns).toBe(
      event.runsOffBat +
        event.extras.wides +
        event.extras.noBalls +
        event.extras.byes +
        event.extras.legByes,
    )
  })

  it('supports normal random generation', () => {
    expect(new NormalRandomGenerator().next()).toBeGreaterThanOrEqual(0)
  })
})

describe('simulation manager lifecycle', () => {
  it('owns only one timer across concurrent starts and resumes', async () => {
    vi.useFakeTimers()
    const persistence = {
      loadMatch: vi.fn(async () => ({ status: 'live', simulationEnabled: true })),
      resumeMatch: vi.fn(async () => liveMatch()),
      pauseMatch: vi.fn(),
    } as unknown as MatchPersistenceService
    const manager = new SimulationManager(persistence, new SeededRandomGenerator(1))
    expect(await Promise.all([manager.start('a'), manager.start('a')])).toEqual([true, false])
    expect(vi.getTimerCount()).toBe(1)
    await manager.pause('a')
    expect(vi.getTimerCount()).toBe(0)
    expect(await Promise.all([manager.resume('a'), manager.resume('a')])).toEqual([true, false])
    expect(vi.getTimerCount()).toBe(1)
    await manager.stopAll()
    expect(vi.getTimerCount()).toBe(0)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('prevents duplicate starts', async () => {
    vi.useFakeTimers()
    const scheduledMatch = {
      _id: '507f1f77bcf86cd799439011',
      status: 'scheduled',
      simulationEnabled: true,
    }
    const livePersistedMatch = {
      _id: '507f1f77bcf86cd799439011',
      status: 'live',
      simulationEnabled: true,
    }
    const loadMatch = vi
      .fn()
      .mockResolvedValueOnce(scheduledMatch)
      .mockResolvedValue(livePersistedMatch)
    const persistence = {
      loadMatch,
      startMatch: vi.fn(async () => liveMatch()),
      pauseMatch: vi.fn(async () => undefined),
    } as unknown as MatchPersistenceService

    const manager = new SimulationManager(
      persistence,
      new SeededRandomGenerator(1),
      undefined,
      undefined,
      100,
      100,
    )
    const first = await manager.start('507f1f77bcf86cd799439011')
    const second = await manager.start('507f1f77bcf86cd799439011')
    expect(first).toBe(true)
    expect(second).toBe(false)
    expect(manager.isRunning('507f1f77bcf86cd799439011')).toBe(true)
    await manager.stopAll()
    expect(manager.isRunning(livePersistedMatch._id)).toBe(false)
    expect(persistence.pauseMatch).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not start paused, completed or cancelled matches', async () => {
    const persistence = {
      loadMatch: vi.fn(async () => ({
        _id: '507f1f77bcf86cd799439011',
        status: 'paused',
        simulationEnabled: true,
      })),
    } as unknown as MatchPersistenceService
    const manager = new SimulationManager(
      persistence,
      new SeededRandomGenerator(1),
    )
    expect(
      await manager.start('507f1f77bcf86cd799439011'),
    ).toBe(false)
  })

  it('pauses and resumes without duplicate scheduler starts', async () => {
    vi.useFakeTimers()
    const persistence = {
      loadMatch: vi.fn(async () => ({
        _id: '507f1f77bcf86cd799439011',
        status: 'live',
        simulationEnabled: true,
      })),
      pauseMatch: vi.fn(async () => undefined),
      resumeMatch: vi.fn(async () => liveMatch()),
    } as unknown as MatchPersistenceService
    const manager = new SimulationManager(
      persistence,
      new SeededRandomGenerator(1),
      undefined,
      undefined,
      100,
      100,
    )

    expect(await manager.start('507f1f77bcf86cd799439011')).toBe(true)
    await manager.pause('507f1f77bcf86cd799439011')
    expect(manager.isRunning('507f1f77bcf86cd799439011')).toBe(false)
    expect(await manager.resume('507f1f77bcf86cd799439011')).toBe(true)
    expect(manager.isRunning('507f1f77bcf86cd799439011')).toBe(true)
    await manager.stopAll()
  })
})
