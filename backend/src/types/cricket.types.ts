import type { Types } from 'mongoose'

export type PlayerRole =
  | 'batsman'
  | 'bowler'
  | 'all_rounder'
  | 'wicketkeeper'

export type BattingStyle = 'right_handed' | 'left_handed'

export type BowlingStyle = 'pace' | 'spin' | 'none'

export interface Team {
  _id: Types.ObjectId
  name: string
  shortName: string
  country: string
  logoUrl?: string
  primaryColor: string
  createdAt: Date
  updatedAt: Date
}

export interface Player {
  _id: Types.ObjectId
  teamId: Types.ObjectId
  name: string
  role: PlayerRole
  battingStyle: BattingStyle
  bowlingStyle: BowlingStyle
  jerseyNumber: number
  imageUrl?: string
  createdAt: Date
  updatedAt: Date
}

export type MatchFormat = 'T20'

export type MatchStatus =
  | 'scheduled'
  | 'live'
  | 'paused'
  | 'innings_break'
  | 'completed'
  | 'cancelled'

export type TossDecision = 'bat' | 'bowl'

export type MatchResultType = 'win' | 'tie' | 'no_result'

export interface MatchResult {
  type: MatchResultType | null
  winnerTeamId: Types.ObjectId | null
  summary: string
}

export interface ScoringMatchResult {
  type: MatchResultType | null
  winnerTeamId: string | null
  summary: string
}

export type DismissalType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket'
  | 'retired'
  | 'other'

export interface WicketDetails {
  isWicket: boolean
  dismissalType?: DismissalType
  dismissedPlayerId?: Types.ObjectId
  bowlerId?: Types.ObjectId
}

export interface ScoringWicketDetails {
  isWicket: boolean
  dismissalType?: DismissalType
  dismissedPlayerId?: string
  bowlerId?: string
}

export interface BattingStats {
  playerId: Types.ObjectId
  runs: number
  ballsFaced: number
  fours: number
  sixes: number
  isOut: boolean
  dismissalDetails?: WicketDetails
}

export interface BowlingStats {
  playerId: Types.ObjectId
  legalBalls: number
  runsConceded: number
  wickets: number
  maidens: number
  wides: number
  noBalls: number
}

export interface Extras {
  wides: number
  noBalls: number
  byes: number
  legByes: number
}

export interface InningsState {
  inningsNumber: 1 | 2
  battingTeam: Types.ObjectId
  bowlingTeam: Types.ObjectId
  runs: number
  wickets: number
  legalBalls: number
  striker: Types.ObjectId | null
  nonStriker: Types.ObjectId | null
  currentBowler: Types.ObjectId | null
  extras: Extras
  battingStats: BattingStats[]
  bowlingStats: BowlingStats[]
  target: number | null
  isCompleted: boolean
}

export interface BallEvent {
  commentarySource?: 'AI' | 'fallback'
  commentaryStatus?: 'pending' | 'done'
  commentaryAt?: Date
  commentaryLease?: Date
  commentaryAttempts?: number
  scoreAfter?: { runs: number; wickets: number }
  streamId?: 'demo'
  streamSequence?: number
  demoCycle?: number
  _id: Types.ObjectId
  matchId: Types.ObjectId
  eventId: string
  sequenceNumber: number
  inningsNumber: 1 | 2
  overNumber: number
  ballNumber: number
  batterId: Types.ObjectId
  bowlerId: Types.ObjectId
  runsOffBat: number
  extras: Extras
  totalRuns: number
  isLegalDelivery: boolean
  wicket: WicketDetails
  commentary: string
  createdAt: Date
  updatedAt: Date
}

export interface ScoringBattingStats {
  playerId: string
  runs: number
  ballsFaced: number
  fours: number
  sixes: number
  isOut: boolean
  dismissalDetails?: ScoringWicketDetails
}

export interface ScoringBowlingStats {
  playerId: string
  legalBalls: number
  runsConceded: number
  wickets: number
  maidens: number
  wides: number
  noBalls: number
}

export interface ScoringInningsState {
  inningsNumber: 1 | 2
  battingTeam: string
  bowlingTeam: string
  runs: number
  wickets: number
  legalBalls: number
  striker: string | null
  nonStriker: string | null
  currentBowler: string | null
  previousBowler: string | null
  extras: Extras
  battingStats: ScoringBattingStats[]
  bowlingStats: ScoringBowlingStats[]
  target: number | null
  isCompleted: boolean
  battingOrder: string[]
  nextBatterIndex: number
  currentOverBowlerRuns: number
  currentOverLegalBalls: number
}

export interface ScoringMatchState {
  matchId: string
  format: MatchFormat
  status: MatchStatus
  teamA: string
  teamB: string
  teamAPlayingXI: string[]
  teamBPlayingXI: string[]
  innings: ScoringInningsState[]
  currentInnings: 1 | 2 | null
  maxOvers: number
  lastEventSequence: number
  result: ScoringMatchResult
}
