import type { Types } from 'mongoose'

export const predictionTypes = [
  'MATCH_WINNER', 'NEXT_BALL', 'OVER_RUNS_BUCKET', 'TOSS_WINNER', 'NEXT_OVER_RUNS', 'WICKET_IN_OVER',
] as const
export type PredictionType = typeof predictionTypes[number]

export const opportunityStatuses = ['OPEN', 'LOCKED', 'RESOLVED', 'VOID'] as const
export type PredictionOpportunityStatus = typeof opportunityStatuses[number]
export const ledgerReasons = ['CORRECT', 'ADJACENT', 'INCORRECT', 'VOID'] as const
export type PointsLedgerReason = typeof ledgerReasons[number]
export const predictionStatuses = ['PENDING', ...ledgerReasons] as const
export type PredictionStatus = typeof predictionStatuses[number]

// In classification order. An illegal delivery still consumes one sequence.
export const deliveryOutcomes = ['WICKET', 'WIDE', 'NO_BALL', 'BOUNDARY', 'DOT', 'RUNS'] as const
export const buckets = ['0-5', '6-10', '11+'] as const
export type Bucket = typeof buckets[number]
export const overRunBands = ['0_5', '6_10', '11_15', '16_PLUS'] as const
export const overWicketOptions = ['YES', 'NO'] as const
export type TeamSelection = string & { readonly __teamId: unique symbol }
export type PredictionSelection = TeamSelection | typeof deliveryOutcomes[number]
  | Bucket | typeof overRunBands[number] | typeof overWicketOptions[number]

interface PredictionTarget {
  matchId: Types.ObjectId
  predictionType: PredictionType
  targetSequence?: number
  actualRuns?: number
}

export interface PredictionOpportunityData extends PredictionTarget {
  opportunityKey: string
  inningsNumber?: 1 | 2
  overNumber?: number
  allowedSelections: PredictionSelection[]
  opensAt: Date
  closesAt: Date
  status: PredictionOpportunityStatus
  scoringVersion: number
  rewardPoints: number
  adjacentPoints?: number
  demoCycle?: number
  admissionCount: number
  revision: number
  lockedAt?: Date
  lockReason?: 'deadline' | 'early' | 'void'
  actualOutcome?: PredictionSelection
  outcomeEventId?: string
  outcomeMatchVersion?: number
  firstSequence?: number
  lastSequence?: number
  voidReason?: string
  resolvedAt?: Date
  workStatus?: 'READY' | 'DONE'
  nextAttemptAt?: Date
  attempts: number
  createdAt: Date
  updatedAt: Date
}

interface PredictionOwner {
  userId: Types.ObjectId
  opportunityId: Types.ObjectId
}

export interface PredictionData extends PredictionTarget, PredictionOwner {
  inningsNumber?: 1 | 2
  overNumber?: number
  selection: PredictionSelection
  submittedAt: Date
  lockDeadline: Date
  status: PredictionStatus
  actualOutcome?: PredictionSelection
  pointsAwarded: number
  evaluatedAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface PointsLedgerData extends PredictionOwner {
  matchId: Types.ObjectId
  predictionType?: PredictionType
  predictionId: Types.ObjectId
  reason: PointsLedgerReason
  points: number
  scoringVersion: number
  createdAt: Date
}
