export type PredictionType = 'MATCH_WINNER' | 'NEXT_BALL'
export type Grade = 'CORRECT' | 'INCORRECT' | 'VOID'
export type PickStatus = 'PENDING' | Grade

interface Target {
  matchId: string
  predictionType: PredictionType
  targetSequence?: number
}

export interface Opportunity extends Target {
  id: string
  allowedSelections: string[]
  inningsNumber?: 1 | 2
  opensAt: string
  closesAt: string
  rewardPoints: number
  available: boolean
  status: 'OPEN'
}

export interface Prediction extends Target {
  id: string
  opportunityId: string
  selection: string
  submittedAt: string
  lockDeadline: string
  status: PickStatus
  pointsAwarded: number
  actualOutcome?: string
  evaluatedAt?: string
}

export interface PointsUpdate {
  ledgerId: string
  matchId: string
  predictionId: string
  pointsAwarded: number
  evaluatedAt: string
}

export interface Evaluation extends PointsUpdate, Target {
  opportunityId: string
  selection: string
  actualOutcome: string | null
  status: Grade
}

export interface Totals {
  totalPoints: number
  totalPredictions: number
  correctPredictions: number
  incorrectPredictions: number
  pendingPredictions: number
  voidPredictions: number
  accuracyPercent: number
}

export interface Standing extends Totals {
  rank: number | null
  userId: string
  displayName: string
}

export interface Board {
  totalParticipants: number
  items: Standing[]
  pagination: { page: number; limit: number; totalPages: number; hasMore: boolean }
}

export interface History {
  items: Prediction[]
  pagination: { nextCursor: string | null; hasMore: boolean }
}
