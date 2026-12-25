import type { BroadcastMatchResult, MatchStatus } from './socket.types'

export interface Team {
  _id: string
  name: string
  shortName: string
  logoUrl?: string
  primaryColor?: string
}

export interface Player { _id: string; name: string; role?: string; jerseyNumber?: number }

export interface Match {
  publicId?: 'demo'
  demoCycle?: number
  _id: string
  __v: number
  title: string
  teamA: Team
  teamB: Team
  teamAPlayingXI: Player[]
  teamBPlayingXI: Player[]
  status: MatchStatus
  format: string
  venue: string
  scheduledAt: string
  toss?: { tossWinner?: string; tossDecision?: 'bat' | 'bowl' }
  currentInnings: 1 | 2 | null
  innings: {
    inningsNumber: 1 | 2
    battingTeam: string
    bowlingTeam: string
    runs: number
    wickets: number
    legalBalls: number
    target: number | null
    striker?: string
    nonStriker?: string
    currentBowler?: string
  }[]
  lastEventSequence: number
  result: BroadcastMatchResult
}

export interface MatchPage {
  items: Match[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

export const filters = {
  All: undefined, Live: 'live', Upcoming: 'scheduled', Completed: 'completed',
} as const
export type Filter = keyof typeof filters
