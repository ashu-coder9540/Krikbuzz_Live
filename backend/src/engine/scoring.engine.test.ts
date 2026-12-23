import { describe, expect, it } from 'vitest'
import type {
  ScoringInningsState,
  ScoringMatchState,
  Extras,
} from '../types/cricket.types.js'
import {
  battingStrikeRate,
  bowlingEconomy,
  currentRunRate,
  legalBallsToOversNotation,
  remainingBalls,
  remainingRuns,
  requiredRunRate,
} from './cricket-calculations.js'
import { InvalidCricketEventError } from './event-validator.js'
import { applyBallEvent } from './scoring.engine.js'
import { initializeSecondInnings } from './innings.engine.js'

const TEAM_A = 'team-a'
const TEAM_B = 'team-b'
const XI_A = Array.from({ length: 11 }, (_, index) => `a-${index + 1}`)
const XI_B = Array.from({ length: 11 }, (_, index) => `b-${index + 1}`)

function emptyExtras(): Extras {
  return { wides: 0, noBalls: 0, byes: 0, legByes: 0 }
}

function firstInnings(overrides: Partial<ScoringInningsState> = {}): ScoringInningsState {
  return {
    inningsNumber: 1,
    battingTeam: TEAM_A,
    bowlingTeam: TEAM_B,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    striker: XI_A[0]!,
    nonStriker: XI_A[1]!,
    currentBowler: null,
    previousBowler: null,
    extras: emptyExtras(),
    battingStats: [],
    bowlingStats: [],
    target: null,
    isCompleted: false,
    battingOrder: [...XI_A],
    nextBatterIndex: 2,
    currentOverBowlerRuns: 0,
    currentOverLegalBalls: 0,
    ...overrides,
  }
}

function secondInnings(overrides: Partial<ScoringInningsState> = {}): ScoringInningsState {
  return {
    inningsNumber: 2,
    battingTeam: TEAM_B,
    bowlingTeam: TEAM_A,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    striker: XI_B[0]!,
    nonStriker: XI_B[1]!,
    currentBowler: null,
    previousBowler: null,
    extras: emptyExtras(),
    battingStats: [],
    bowlingStats: [],
    target: 101,
    isCompleted: false,
    battingOrder: [...XI_B],
    nextBatterIndex: 2,
    currentOverBowlerRuns: 0,
    currentOverLegalBalls: 0,
    ...overrides,
  }
}

function match(overrides: Partial<ScoringMatchState> = {}): ScoringMatchState {
  return {
    matchId: 'match-1',
    format: 'T20',
    status: 'live',
    teamA: TEAM_A,
    teamB: TEAM_B,
    teamAPlayingXI: [...XI_A],
    teamBPlayingXI: [...XI_B],
    innings: [firstInnings()],
    currentInnings: 1,
    maxOvers: 20,
    lastEventSequence: 0,
    result: { type: null, winnerTeamId: null, summary: '' },
    ...overrides,
  }
}

function event(
  state: ScoringMatchState,
  options: Partial<{
    runsOffBat: number
    extras: Extras
    isLegalDelivery: boolean
    wicket: {
      isWicket: boolean
      dismissalType?: 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped' | 'hit_wicket' | 'retired' | 'other'
      dismissedPlayerId?: string
    }
  }> = {},
) {
  const innings = state.innings.find((item) => item.inningsNumber === state.currentInnings)
  if (!innings) throw new Error('Test innings missing')
  const extras = options.extras ?? emptyExtras()
  const runsOffBat = options.runsOffBat ?? 0
  const overNumber = Math.floor(innings.legalBalls / 6)
  const ballNumber = (innings.legalBalls % 6) + 1
  const bowlingXI = innings.inningsNumber === 1 ? XI_B : XI_A
  return {
    sequenceNumber: state.lastEventSequence + 1,
    inningsNumber: innings.inningsNumber,
    overNumber,
    ballNumber,
    batterId: innings.striker ?? XI_A[0]!,
    bowlerId: bowlingXI[Math.floor(innings.legalBalls / 6) % bowlingXI.length]!,
    runsOffBat,
    extras,
    totalRuns: runsOffBat + extras.wides + extras.noBalls + extras.byes + extras.legByes,
    isLegalDelivery: options.isLegalDelivery ?? (extras.wides === 0 && extras.noBalls === 0),
    wicket: options.wicket ?? { isWicket: false },
  }
}

describe('cricket calculations', () => {
  it('uses integer legal deliveries for overs notation', () => {
    expect(legalBallsToOversNotation(14)).toBe(2.2)
  })

  it('handles zero-ball rates', () => {
    expect(currentRunRate(0, 0)).toBe(0)
    expect(requiredRunRate(101, 0, 0)).toBe(5.05)
    expect(battingStrikeRate(0, 0)).toBe(0)
    expect(bowlingEconomy(0, 0)).toBe(0)
  })

  it('calculates remaining balls and runs', () => {
    expect(remainingBalls(114)).toBe(6)
    expect(remainingRuns(151, 145)).toBe(6)
  })

  it('returns zero required run rate after target or balls complete', () => {
    expect(requiredRunRate(101, 101, 100)).toBe(0)
    expect(requiredRunRate(101, 50, 120)).toBe(0)
  })

  it('calculates batting strike rate and bowling economy', () => {
    expect(battingStrikeRate(50, 40)).toBe(125)
    expect(bowlingEconomy(24, 24)).toBe(6)
  })
})

describe('applyBallEvent outcome updates', () => {
  it.each([
    ['dot', 0],
    ['single', 1],
    ['double', 2],
    ['triple', 3],
    ['four', 4],
    ['six', 6],
  ])('applies %s delivery', (_name, runs) => {
    const original = match()
    const result = applyBallEvent(original, event(original, { runsOffBat: runs }))
    expect(result.match.innings[0]!.runs).toBe(runs)
    expect(result.match.innings[0]!.legalBalls).toBe(1)
    expect(original.innings[0]!.runs).toBe(0)
  })

  it('applies a wide without a legal ball', () => {
    const state = match()
    const result = applyBallEvent(state, event(state, {
      extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
      isLegalDelivery: false,
    }))
    expect(result.match.innings[0]!.runs).toBe(1)
    expect(result.match.innings[0]!.legalBalls).toBe(0)
  })

  it('applies a no-ball without a legal ball and charges it to the bowler', () => {
    const state = match()
    const result = applyBallEvent(state, event(state, {
      runsOffBat: 2,
      extras: { wides: 0, noBalls: 1, byes: 0, legByes: 0 },
      isLegalDelivery: false,
    }))
    const innings = result.match.innings[0]!
    expect(innings.runs).toBe(3)
    expect(innings.legalBalls).toBe(0)
    expect(innings.battingStats[0]!.runs).toBe(2)
    expect(innings.bowlingStats[0]!.runsConceded).toBe(3)
  })

  it('applies byes and leg-byes as team extras', () => {
    for (const extras of [
      { wides: 0, noBalls: 0, byes: 2, legByes: 0 },
      { wides: 0, noBalls: 0, byes: 0, legByes: 1 },
    ]) {
      const state = match()
      const result = applyBallEvent(state, event(state, { extras }))
      expect(result.match.innings[0]!.runs).toBe(extras.byes + extras.legByes)
      expect(result.match.innings[0]!.legalBalls).toBe(1)
    }
  })
})

describe('strike rotation and wickets', () => {
  it('rotates strike for odd batter runs', () => {
    const state = match()
    const result = applyBallEvent(state, event(state, { runsOffBat: 1 }))
    expect(result.match.innings[0]!.striker).toBe(XI_A[1])
  })

  it('does not rotate strike for even runs', () => {
    const state = match()
    const result = applyBallEvent(state, event(state, { runsOffBat: 2 }))
    expect(result.match.innings[0]!.striker).toBe(XI_A[0])
  })

  it('rotates strike at the end of an over', () => {
    let state = match()
    for (let index = 0; index < 6; index += 1) {
      state = applyBallEvent(state, event(state)).match
    }
    expect(state.innings[0]!.striker).toBe(XI_A[1])
  })

  it('combines odd final-ball run with end-of-over rotation', () => {
    let state = match()
    for (let index = 0; index < 5; index += 1) {
      state = applyBallEvent(state, event(state)).match
    }
    state = applyBallEvent(state, event(state, { runsOffBat: 1 })).match
    expect(state.innings[0]!.striker).toBe(XI_A[0])
  })

  it('replaces a dismissed batter and prevents repeat active use', () => {
    const state = match()
    const result = applyBallEvent(state, event(state, {
      wicket: { isWicket: true, dismissalType: 'bowled', dismissedPlayerId: XI_A[0]! },
    }))
    const innings = result.match.innings[0]!
    expect(innings.wickets).toBe(1)
    expect(innings.battingStats.find((item) => item.playerId === XI_A[0])?.isOut).toBe(true)
    expect(innings.striker).toBe(XI_A[2])
  })

  it('supports run-out without crediting the bowler with a wicket', () => {
    const state = match()
    const result = applyBallEvent(state, event(state, {
      wicket: { isWicket: true, dismissalType: 'run_out', dismissedPlayerId: XI_A[1]! },
    }))
    const innings = result.match.innings[0]!
    expect(innings.wickets).toBe(1)
    expect(innings.bowlingStats[0]!.wickets).toBe(0)
  })

  it('completes an innings at ten wickets', () => {
    let state = match()
    for (let wicket = 0; wicket < 10; wicket += 1) {
      const innings = state.innings[0]!
      const dismissed = innings.striker ?? XI_A[wicket]!
      state = applyBallEvent(state, event(state, {
        wicket: { isWicket: true, dismissalType: 'bowled', dismissedPlayerId: dismissed },
      })).match
    }
    expect(state.innings[0]!.wickets).toBe(10)
    expect(state.innings[0]!.isCompleted).toBe(true)
  })

  it('completes an innings after 120 legal deliveries', () => {
    let state = match()
    for (let ball = 0; ball < 120; ball += 1) {
      state = applyBallEvent(state, event(state)).match
    }
    expect(state.status).toBe('innings_break')
    expect(state.innings[0]!.isCompleted).toBe(true)
    expect(state.innings[1]!.target).toBe(1)
  })
})

describe('innings and match results', () => {
  it('sets the second innings target and prepares it after the first innings', () => {
    const innings = [firstInnings({ runs: 150, isCompleted: true, legalBalls: 120 })]
    const prepared = initializeSecondInnings(
      innings,
      150,
      TEAM_A,
      TEAM_B,
      XI_A,
      XI_B,
    )
    expect(prepared).toHaveLength(2)
    expect(prepared[1]!.target).toBe(151)
    expect(prepared[1]!.striker).toBe(XI_B[0])
  })

  it('completes a chase by target', () => {
    const state = match({
      currentInnings: 2,
      innings: [firstInnings({ runs: 100, isCompleted: true, legalBalls: 120 }), secondInnings({ runs: 100 })],
    })
    const result = applyBallEvent(state, event(state, {
      extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
      isLegalDelivery: false,
    }))
    expect(result.match.status).toBe('completed')
    expect(result.match.result.type).toBe('win')
    expect(result.match.result.winnerTeamId).toBe(TEAM_B)
  })

  it('returns victory by wickets', () => {
    const state = match({
      currentInnings: 2,
      innings: [firstInnings({ runs: 100, isCompleted: true }), secondInnings({ runs: 100, wickets: 4 })],
    })
    const result = applyBallEvent(state, event(state, {
      extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
      isLegalDelivery: false,
    }))
    expect(result.match.result.summary).toContain('wickets')
  })

  it('returns victory by runs', () => {
    const state = match({
      status: 'live',
      currentInnings: 2,
      innings: [
        firstInnings({ runs: 150, isCompleted: true, legalBalls: 120 }),
        secondInnings({ runs: 149, legalBalls: 119, target: 151 }),
      ],
    })
    const result = applyBallEvent(state, event(state))
    expect(result.match.status).toBe('completed')
    expect(result.match.result.type).toBe('win')
    expect(result.match.result.winnerTeamId).toBe(TEAM_A)
    expect(result.match.result.summary).toContain('runs')
  })

  it('returns a tie at equal scores after second innings completion', () => {
    const state = match({
      currentInnings: 2,
      innings: [
        firstInnings({ runs: 150, isCompleted: true, legalBalls: 120 }),
        secondInnings({ runs: 150, legalBalls: 119, target: 151 }),
      ],
    })
    const result = applyBallEvent(state, event(state))
    expect(result.match.status).toBe('completed')
    expect(result.match.result.type).toBe('tie')
  })
})

describe('event rejection', () => {
  it('rejects an event after match completion', () => {
    const state = match({ status: 'completed', currentInnings: 1 })
    expect(() => applyBallEvent(state, event(state))).toThrow(InvalidCricketEventError)
  })

  it('rejects an invalid sequence', () => {
    const state = match({ lastEventSequence: 5 })
    const invalidEvent = event(state)
    invalidEvent.sequenceNumber = 7
    expect(() => applyBallEvent(state, invalidEvent)).toThrow(InvalidCricketEventError)
  })

  it('rejects inconsistent total runs', () => {
    const state = match()
    const invalidEvent = event(state, { runsOffBat: 1 })
    invalidEvent.totalRuns = 5
    expect(() => applyBallEvent(state, invalidEvent)).toThrow(InvalidCricketEventError)
  })

  it('rejects unsupported wide and wicket combinations', () => {
    const state = match()
    const invalidEvent = event(state, {
      extras: { wides: 1, noBalls: 0, byes: 0, legByes: 0 },
      isLegalDelivery: false,
      wicket: { isWicket: true, dismissalType: 'bowled' },
    })
    expect(() => applyBallEvent(state, invalidEvent)).toThrow(InvalidCricketEventError)
  })

  it('rejects a retired batter dismissal', () => {
    const state = match()
    const invalidEvent = event(state, {
      wicket: { isWicket: true, dismissalType: 'retired' },
    })
    expect(() => applyBallEvent(state, invalidEvent)).toThrow(InvalidCricketEventError)
  })
})
