import mongoose, { Schema, type HydratedDocument } from 'mongoose'
import { predictionRewards, scoringVersion } from '../config/prediction.config.js'
import {
  opportunityStatuses, predictionTypes, type PredictionOpportunityData,
} from '../types/prediction.types.js'
import { validOptions } from '../validators/prediction.validator.js'

export type PredictionOpportunityDocument = HydratedDocument<PredictionOpportunityData>

const count = { type: Number, cast: false, min: 0, validate: Number.isSafeInteger } as const
const positive = { ...count, min: 1 }
const schema = new Schema<PredictionOpportunityData>({
  matchId: { type: Schema.Types.ObjectId, ref: 'Match', required: true, immutable: true },
  predictionType: { type: String, enum: predictionTypes, required: true, immutable: true },
  opportunityKey: { type: String, required: true, immutable: true, maxlength: 64 },
  targetSequence: { ...positive, immutable: true },
  inningsNumber: { type: Number, cast: false, enum: [1, 2], immutable: true },
  actualRuns: count,
  demoCycle: { ...positive, immutable: true },
  adjacentPoints: { ...positive, immutable: true },
  overNumber: { ...count, max: 19, immutable: true },
  allowedSelections: {
    type: [{ type: String, cast: false }], required: true, default: undefined,
    castNonArrays: false, immutable: true,
  },
  opensAt: { type: Date, required: true, immutable: true },
  closesAt: { type: Date, required: true, immutable: true },
  status: { type: String, enum: opportunityStatuses, required: true, default: 'OPEN' },
  rewardPoints: {
    ...count, required: true, immutable: true,
    default: function (this: PredictionOpportunityData) {
      return predictionRewards[this.predictionType]
    },
  },
  // Defer the immutable default until after hydration, like rewardPoints.
  scoringVersion: { ...positive, required: true, default: () => scoringVersion, immutable: true },
  admissionCount: { ...count, required: true, default: 0 },
  revision: { ...positive, required: true, default: 1 },
  lockedAt: Date,
  lockReason: { type: String, enum: ['deadline', 'early', 'void'] },
  actualOutcome: { type: String, cast: false },
  outcomeEventId: { type: String, trim: true, minlength: 1, maxlength: 128 },
  outcomeMatchVersion: count,
  firstSequence: positive,
  lastSequence: positive,
  voidReason: { type: String, trim: true, minlength: 1, maxlength: 200 },
  resolvedAt: Date,
  workStatus: { type: String, enum: ['READY', 'DONE'] },
  nextAttemptAt: Date,
  attempts: { ...count, default: 0, required: true },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true, toJSON: { versionKey: false } })

schema.pre('validate', function () {
  const type = this.predictionType
  const ball = type === 'NEXT_BALL'
  const bucket = type === 'OVER_RUNS_BUCKET'
  const over = bucket || type === 'NEXT_OVER_RUNS' || type === 'WICKET_IN_OVER'
  const requireField = (field: keyof PredictionOpportunityData, needed: boolean) => {
    if ((this[field] != null) !== needed) {
      this.invalidate(field, needed ? 'Required for this opportunity' : 'Unexpected for this opportunity')
    }
  }

  requireField('targetSequence', ball)
  requireField('inningsNumber', ball || over)
  requireField('overNumber', over)
  requireField('adjacentPoints', bucket)
  const key = {
    MATCH_WINNER: 'winner',
    TOSS_WINNER: 'toss',
    NEXT_BALL: `ball:${this.targetSequence}`,
    OVER_RUNS_BUCKET: `bucket:${this.inningsNumber}:${this.overNumber}`,
    NEXT_OVER_RUNS: `over-runs:${this.inningsNumber}:${this.overNumber}`,
    WICKET_IN_OVER: `over-wicket:${this.inningsNumber}:${this.overNumber}`,
  }[type]
  if (this.opportunityKey !== key) this.invalidate('opportunityKey', 'Key must identify the target')
  if (!validOptions(type, this.allowedSelections)) {
    this.invalidate('allowedSelections', 'Supply the distinct options for this prediction type')
  }
  if (this.closesAt <= this.opensAt) this.invalidate('closesAt', 'Closing must follow opening')

  const resolved = this.status === 'RESOLVED'
  const voided = this.status === 'VOID'
  const terminal = resolved || voided
  const locked = this.status !== 'OPEN' && (!voided || this.lockedAt != null)
  requireField('lockedAt', locked)
  requireField('lockReason', locked)
  requireField('actualOutcome', resolved)
  requireField('actualRuns', bucket && resolved)
  requireField('resolvedAt', terminal)
  requireField('workStatus', terminal)
  requireField('voidReason', voided)
  requireField('outcomeEventId', resolved && (ball || over))
  requireField('outcomeMatchVersion', resolved && !ball && !over)
  requireField('firstSequence', resolved && over)
  requireField('lastSequence', resolved && over)
  if (this.lockReason === 'void' && !voided) this.invalidate('lockReason', 'Only void windows can use void')
  if (this.lockedAt && this.lockedAt < this.opensAt) this.invalidate('lockedAt', 'Lock precedes opening')
  if (this.resolvedAt && this.resolvedAt < (this.lockedAt ?? this.opensAt)) {
    this.invalidate('resolvedAt', 'Resolution precedes the window or lock')
  }
  if (this.actualOutcome != null && !this.allowedSelections?.includes(this.actualOutcome)) {
    this.invalidate('actualOutcome', 'Outcome must be an offered option')
  }
  if (this.firstSequence != null && this.lastSequence != null && this.lastSequence < this.firstSequence + 5) {
    this.invalidate('lastSequence', 'A completed over requires at least six deliveries')
  }
  if (this.nextAttemptAt && this.workStatus !== 'READY') {
    this.invalidate('nextAttemptAt', 'Only ready work can be retried')
  }
  if (!terminal && this.attempts > 0) this.invalidate('attempts', 'Only terminal windows can be graded')
})

schema.index({ matchId: 1, opportunityKey: 1 }, { unique: true })
schema.index({ matchId: 1, status: 1, closesAt: 1 })
schema.index({ status: 1, closesAt: 1, _id: 1 })
schema.index({ matchId: 1, targetSequence: 1 }, { partialFilterExpression: { predictionType: 'NEXT_BALL' } })
schema.index({ workStatus: 1, nextAttemptAt: 1, _id: 1 })

export const PredictionOpportunity = mongoose.model<PredictionOpportunityData>('PredictionOpportunity', schema)
