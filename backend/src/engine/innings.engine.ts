import type { ScoringInningsState } from '../types/cricket.types.js'

export function initializeSecondInnings(
  innings: ScoringInningsState[],
  firstInningsRuns: number,
  teamA: string,
  teamB: string,
  teamAPlayingXI: string[],
  teamBPlayingXI: string[],
): ScoringInningsState[] {
  const first = innings.find((item) => item.inningsNumber === 1)
  if (!first) throw new Error('First innings is missing')

  const secondBattingTeam = first.battingTeam === teamA ? teamB : teamA
  const secondBattingXI = secondBattingTeam === teamA ? teamAPlayingXI : teamBPlayingXI
  const secondBowlingTeam = first.battingTeam
  const second: ScoringInningsState = {
    inningsNumber: 2,
    battingTeam: secondBattingTeam,
    bowlingTeam: secondBowlingTeam,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    striker: secondBattingXI[0] ?? null,
    nonStriker: secondBattingXI[1] ?? null,
    currentBowler: null,
    previousBowler: null,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    battingStats: [],
    bowlingStats: [],
    target: firstInningsRuns + 1,
    isCompleted: false,
    battingOrder: [...secondBattingXI],
    nextBatterIndex: 2,
    currentOverBowlerRuns: 0,
    currentOverLegalBalls: 0,
  }
  return [...innings, second]
}
