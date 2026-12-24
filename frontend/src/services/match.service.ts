import type { BroadcastMatchResult, MatchStatus } from '../types/socket.types'
import { api } from './api'
import type { Delivery, Innings, Scorecard, Statistics } from '../types/scorecard.types'
import { filters, type Filter, type Match, type MatchPage } from '../types/match.types'

export async function fetchMatches(filter: Filter, page: number, signal: AbortSignal, limit = 9) {
  const response = await api.get<{ data: MatchPage }>('/matches', {
    params: { page, limit, status: filters[filter], sort: filter === 'Upcoming' ? 'scheduledAt' : '-scheduledAt' },
    signal,
  })
  return response.data.data
}

export async function fetchMatch(id: string, signal: AbortSignal) {
  const response = await api.get<{ data: { match: Match } }>('/matches/' + encodeURIComponent(id), { signal })
  return response.data.data.match
}

interface PlayerRef { id: string; name?: string }

// Subset used by the live viewer. Summary deliveries differ from match:ball.
export interface Summary {
  matchVersion: number
  matchId: string
  title: string
  status: MatchStatus
  currentInnings: 1 | 2 | null
  currentScore: { runs: number; wickets: number } | null
  currentOvers: number | null
  currentRunRate: number | null
  requiredRunRate: number | null
  runsRequired: number | null
  remainingLegalBalls: number | null
  target: number | null
  currentStriker: PlayerRef | null
  nonStriker: PlayerRef | null
  currentBowler: PlayerRef | null
  recentDeliveries: Delivery[]
  lastEventSequence: number
  result: {
    type: BroadcastMatchResult['type']
    winner: { id: string } | null
    summary: string
  }
}

export async function fetchSummary(matchId: string, signal: AbortSignal) {
  const response = await api.get<{ data: { summary: Summary } }>(
    '/matches/' + encodeURIComponent(matchId) + '/summary', { signal },
  )
  const summary = response.data.data.summary
  if (summary.matchId !== matchId) throw new Error('Unexpected match snapshot')
  return summary
}

export async function fetchScorecard(id: string, signal: AbortSignal) {
  const response = await api.get<{ data: { scorecard: Scorecard } }>(
    '/matches/' + encodeURIComponent(id) + '/scorecard', { signal },
  )
  return response.data.data.scorecard
}

export async function fetchStatistics(id: string, signal: AbortSignal) {
  const response = await api.get<{ data: { statistics: Statistics } }>(
    '/matches/' + encodeURIComponent(id) + '/statistics', { signal },
  )
  return response.data.data.statistics
}

export async function fetchCommentary(
  id: string, inningsNumber: Innings, afterSequence: number, limit: number, signal: AbortSignal,
) {
  const response = await api.get<{ data: { items: Delivery[] } }>(
    '/matches/' + encodeURIComponent(id) + '/commentary',
    { params: { inningsNumber, afterSequence, limit }, signal },
  )
  return response.data.data.items
}
