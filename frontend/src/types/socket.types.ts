import type { Evaluation, PointsUpdate } from './prediction.types'
import type { Socket } from 'socket.io-client'

// Wire contracts from backend/src/sockets/match-broadcast.types.ts.
export type MatchStatus = 'scheduled' | 'live' | 'paused' | 'innings_break' | 'completed' | 'cancelled'
interface Extras { wides: number; noBalls: number; byes: number; legByes: number }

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

export interface Broadcasts {
  'match:ball': MatchBallPayload
  'match:score:update': MatchScoreUpdatePayload
  'match:wicket': MatchWicketPayload
  'match:over:complete': MatchOverCompletePayload
  'match:innings:complete': MatchInningsCompletePayload
  'match:status:update': MatchStatusUpdatePayload
  'match:complete': MatchCompletePayload
}

export type MatchEvent = {
  [K in keyof Broadcasts]: { type: K; payload: Broadcasts[K] }
}[keyof Broadcasts]

export interface ChatMessage {
  id: string; matchId: string; cycleId: string; name: string; text: string; createdAt: string
}
export interface CommentaryUpdate {
  cycleId: string; sequenceNumber: number; commentary: string; commentarySource: 'AI' | 'fallback'
}

type ServerEvents = {
  [K in keyof Broadcasts]: (payload: Broadcasts[K]) => void
} & {
  'match:chat:message': (message: ChatMessage) => void
  'match:commentary:update': (update: CommentaryUpdate) => void
  'demo:cycle': (event: { matchId: string; cycle: number; streamSequence: number }) => void
  'prediction:evaluated': (payload: Evaluation) => void
  'prediction:points:updated': (payload: PointsUpdate) => void
  'leaderboard:updated': (payload: { matchId: string }) => void
  'connection:ready': (data: { serverTimestamp: string }) => void
  'auth:expired': () => void
}

type Ack = { success: true; data: { matchId: string; room: string } }
  | { success: false; error: { code: string; message: string } }
type Subscribe = (payload: { matchId: string }, ack: (result: Ack) => void) => void
interface ClientEvents {
  'match:join': Subscribe
  'match:leave': Subscribe
  'connection:ping': (ack: (response: { ok: true; serverTimestamp: string }) => void) => void
}
export type LiveSocket = Socket<ServerEvents, ClientEvents>
