export function legalBallsToOversNotation(legalBalls: number): number {
  if (!Number.isInteger(legalBalls) || legalBalls < 0) {
    throw new Error('Legal balls must be a non-negative integer')
  }
  return Math.floor(legalBalls / 6) + (legalBalls % 6) / 10
}

export function oversNotationToLegalBalls(overs: number): number {
  if (!Number.isFinite(overs) || overs < 0) {
    throw new Error('Overs must be a non-negative number')
  }
  const completeOvers = Math.floor(overs)
  const balls = Math.round((overs - completeOvers) * 10)
  if (balls > 5) {
    throw new Error('Cricket overs notation cannot contain more than 5 balls')
  }
  return completeOvers * 6 + balls
}

export function remainingBalls(legalBalls: number, maxLegalBalls = 120): number {
  if (!Number.isInteger(legalBalls) || legalBalls < 0) {
    throw new Error('Legal balls must be a non-negative integer')
  }
  return Math.max(maxLegalBalls - legalBalls, 0)
}

export function remainingRuns(target: number | null, currentRuns: number): number {
  if (target === null) return 0
  if (!Number.isInteger(currentRuns) || currentRuns < 0) {
    throw new Error('Current runs must be a non-negative integer')
  }
  return Math.max(target - currentRuns, 0)
}

export function currentRunRate(runs: number, legalBalls: number): number {
  if (runs < 0 || !Number.isInteger(runs)) throw new Error('Runs must be non-negative')
  if (legalBalls < 0 || !Number.isInteger(legalBalls)) throw new Error('Legal balls must be non-negative')
  return legalBalls === 0 ? 0 : (runs / legalBalls) * 6
}

export function requiredRunRate(target: number | null, runs: number, legalBalls: number, maxLegalBalls = 120): number {
  const ballsRemaining = remainingBalls(legalBalls, maxLegalBalls)
  const runsRemaining = remainingRuns(target, runs)
  if (runsRemaining === 0 || ballsRemaining === 0) return 0
  return (runsRemaining / ballsRemaining) * 6
}

export function battingStrikeRate(runs: number, ballsFaced: number): number {
  if (runs < 0 || ballsFaced < 0) throw new Error('Batting statistics must be non-negative')
  return ballsFaced === 0 ? 0 : (runs / ballsFaced) * 100
}

export function bowlingEconomy(runsConceded: number, legalBalls: number): number {
  if (runsConceded < 0 || legalBalls < 0) throw new Error('Bowling statistics must be non-negative')
  return legalBalls === 0 ? 0 : (runsConceded / legalBalls) * 6
}
