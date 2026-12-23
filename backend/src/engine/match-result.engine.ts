import type { ScoringMatchResult, ScoringMatchState } from '../types/cricket.types.js'

export function determineMatchResult(match: ScoringMatchState): ScoringMatchResult {
  const first = match.innings.find((item) => item.inningsNumber === 1)
  const second = match.innings.find((item) => item.inningsNumber === 2)
  if (!first) {
    return { type: null, winnerTeamId: null, summary: '' }
  }

  if (!second) {
    return { type: null, winnerTeamId: null, summary: '' }
  }

  if (second.runs >= (second.target ?? first.runs + 1)) {
    return {
      type: 'win',
      winnerTeamId: second.battingTeam,
      summary: `${second.battingTeam} won by ${10 - second.wickets} wickets`,
    }
  }

  if (second.isCompleted) {
    if (second.runs === first.runs) {
      return { type: 'tie', winnerTeamId: null, summary: 'Match tied' }
    }
    return {
      type: 'win',
      winnerTeamId: first.battingTeam,
      summary: `${first.battingTeam} won by ${first.runs - second.runs} runs`,
    }
  }

  return { type: null, winnerTeamId: null, summary: '' }
}
