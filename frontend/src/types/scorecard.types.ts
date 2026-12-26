import type { MatchStatus } from './socket.types'

export type Innings = 1 | 2
interface Person { id: string; name: string }
interface Extras { wides: number; noBalls: number; byes: number; legByes: number; total: number }

export interface Delivery {
  sequenceNumber: number
  inningsNumber: Innings
  deliveryNotation: string
  commentary: string
  commentarySource?: 'AI' | 'fallback'
  eventId?: string
  timestamp?: string
  batter?: Person
  bowler?: Person
  batterId?: string
  bowlerId?: string
  outcome?: string
  runs: { total: number; offBat: number; extras: Pick<Extras, 'wides' | 'noBalls'> & Partial<Extras> }
  wicket: { isWicket: boolean; dismissalType?: string | null }
}

export interface InningsCard {
  inningsNumber: Innings
  battingTeam: Person
  bowlingTeam: Person
  totalRuns: number
  totalWickets: number
  legalBalls: number
  overs: number
  extras: Extras
  status: 'scheduled' | 'paused' | 'in_progress' | 'innings_break' | 'completed' | 'cancelled'
  target: number | null
  batting: {
    player: Person
    battingPosition: number
    runs: number
    ballsFaced: number
    fours: number
    sixes: number
    strikeRate: number
    dismissal: { type: string | null; bowler: Person | null } | null
    status: 'batting' | 'dismissed' | 'not_out' | 'yet_to_bat'
    isCurrentStriker: boolean
  }[]
  bowling: {
    player: Person
    overs: number
    maidens: number
    runsConceded: number
    wickets: number
    wides: number
    noBalls: number
    economy: number
    isCurrentBowler: boolean
  }[]
}

export interface Scorecard {
  matchVersion: number
  lastEventSequence: number
  matchId: string
  status: MatchStatus
  innings: InningsCard[]
}

interface Partnership {
  partnershipNumber: number
  players: (Person | null)[]
  runs: number
  legalBalls: number
}

export interface InningsStats {
  inningsNumber: Innings
  boundaryCount: { fours: number; sixes: number }
  dotBallCount: number
  extras: Extras
  fallOfWickets: {
    wicket: number
    runs: number
    deliveryNotation: string
    sequenceNumber: number
    dismissedPlayer: Person
  }[]
  currentPartnership: Partnership | null
  previousPartnerships: Partnership[]
  overByOver: { overNumber: number; runs: number; cumulativeRuns: number; overs: number; runRate: number }[]
}
export interface Statistics {
  matchVersion: number
  matchId: string
  lastEventSequence: number
  innings: InningsStats[]
}
