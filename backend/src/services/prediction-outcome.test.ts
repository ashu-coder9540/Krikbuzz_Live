import { expect, it } from 'vitest'
import { deliveryOutcome } from './prediction-outcome.js'

const ball = (runsOffBat: number, wides = 0, noBalls = 0, byes = 0) => ({
  runsOffBat, extras: { wides, noBalls, byes, legByes: 0 },
  totalRuns: runsOffBat + wides + noBalls + byes,
  isLegalDelivery: !wides && !noBalls, wicket: { isWicket: false },
})

it.each([
  [ball(0), 'DOT'], [ball(1), 'RUNS'], [ball(2), 'RUNS'], [ball(3), 'RUNS'],
  [ball(4), 'BOUNDARY'], [ball(6), 'BOUNDARY'], [ball(0, 0, 0, 4), 'RUNS'],
  [ball(0, 1), 'WIDE'], [ball(4, 0, 1), 'NO_BALL'],
] as const)('classifies persisted evidence %#', (event, outcome) => {
  expect(deliveryOutcome(event)).toBe(outcome)
})

it('prioritizes team wickets and rejects invalid evidence', () => {
  expect(deliveryOutcome({ ...ball(0, 1), wicket: { isWicket: true, dismissalType: 'run_out' } })).toBe('WICKET')
  expect(() => deliveryOutcome({ ...ball(4), totalRuns: 1 })).toThrow()
  expect(() => deliveryOutcome(ball(0, 1, 1))).toThrow()
})
