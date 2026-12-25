import type { MatchStatus } from '../types/cricket.types.js'
import type { Extras } from '../types/cricket.types.js'

export interface BroadcastMatchResult {
  type: 'win' | 'tie' | 'no_result' | null
  winnerTeamId: string | null
  summary: string
}

export interface MatchScoreSnapshot {
  runs: number
  wickets: number
  legalBalls: number
  overs: number
  target: number | null
  runsRequired: number
  remainingLegalBalls: number
  currentRunRate: number
  requiredRunRate: number
}

export interface MatchBallPayload {
  streamSequence?: number
  demoCycle?: number
  matchId: string
  eventId: string
  matchVersion: number
  sequenceNumber: number
  inningsNumber: 1 | 2
  overNumber: number
  ballNumber: number
  deliveryNotation: string
  batterId: string
  bowlerId: string
  runsOffBat: number
  extras: Extras
  totalRuns: number
  isLegalDelivery: boolean
  wicket: {
    isWicket: boolean
    dismissalType?: string
    dismissedPlayerId?: string
  }
  commentary: string
  timestamp: string
}

export interface MatchScoreUpdatePayload {
  matchId: string
  matchVersion: number
  sequenceNumber: number
  inningsNumber: 1 | 2
  status: MatchStatus
  score: MatchScoreSnapshot
  strikerId: string | null
  nonStrikerId: string | null
  currentBowlerId: string | null
  timestamp: string
}

export interface MatchWicketPayload {
  matchId: string
  eventId: string
  matchVersion: number
  sequenceNumber: number
  inningsNumber: 1 | 2
  wicket: {
    isWicket: true
    dismissalType?: string
    dismissedPlayerId?: string
  }
  score: MatchScoreSnapshot
  timestamp: string
}

export interface MatchOverCompletePayload {
  matchId: string
  eventId: string
  matchVersion: number
  sequenceNumber: number
  inningsNumber: 1 | 2
  overNumber: number
  score: MatchScoreSnapshot
  timestamp: string
}

export interface MatchInningsCompletePayload {
  matchId: string
  eventId: string
  matchVersion: number
  sequenceNumber: number
  inningsNumber: 1 | 2
  status: MatchStatus
  score: MatchScoreSnapshot
  nextInnings: 2 | null
  target: number | null
  timestamp: string
}

export interface MatchStatusUpdatePayload {
  matchId: string
  matchVersion: number
  status: MatchStatus
  sequenceNumber: number | null
  timestamp: string
  result: BroadcastMatchResult | null
}

export interface MatchCompletePayload {
  matchId: string
  eventId: string
  matchVersion: number
  sequenceNumber: number
  status: 'completed'
  result: BroadcastMatchResult
  timestamp: string
}
