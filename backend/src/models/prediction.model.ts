import mongoose, { Schema, type HydratedDocument } from 'mongoose'
import { predictionStatuses, predictionTypes, type PredictionData } from '../types/prediction.types.js'
import { gradeBucket, runBucket } from '../utils/over-bucket.js'
import { validSelection } from '../validators/prediction.validator.js'

export type PredictionDocument = HydratedDocument<PredictionData>

const schema = new Schema<PredictionData>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  matchId: { type: Schema.Types.ObjectId, ref: 'Match', required: true, immutable: true },
  opportunityId: { type: Schema.Types.ObjectId, ref: 'PredictionOpportunity', required: true, immutable: true },
  predictionType: { type: String, enum: predictionTypes, required: true, immutable: true },
  inningsNumber: { type: Number, enum: [1, 2], immutable: true },
  overNumber: { type: Number, min: 0, max: 19, validate: Number.isSafeInteger, immutable: true },
  actualRuns: { type: Number, min: 0, cast: false, validate: Number.isSafeInteger },
  targetSequence: { type: Number, cast: false, min: 1, validate: Number.isSafeInteger, immutable: true },
  selection: { type: String, cast: false, required: true, immutable: true },
  submittedAt: { type: Date, required: true, immutable: true, default: Date.now },
  lockDeadline: { type: Date, required: true, immutable: true },
  status: { type: String, enum: predictionStatuses, required: true, default: 'PENDING' },
  actualOutcome: { type: String, cast: false },
  pointsAwarded: {
    type: Number, cast: false, required: true, default: 0, min: 0, validate: Number.isSafeInteger,
  },
  evaluatedAt: Date,
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true, toJSON: { versionKey: false } })

schema.pre('validate', function () {
  if ((this.predictionType === 'NEXT_BALL') !== (this.targetSequence != null)) {
    this.invalidate('targetSequence', 'Only next-ball predictions require a target sequence')
  }
  if (!validSelection(this.predictionType, this.selection)) {
    this.invalidate('selection', 'Selection does not match the prediction type')
  }
  if (this.submittedAt >= this.lockDeadline) {
    this.invalidate('submittedAt', 'Submission must precede the deadline')
  }
  const pending = this.status === 'PENDING'
  const correct = this.status === 'CORRECT'
  if (pending === (this.evaluatedAt != null) || (this.evaluatedAt && this.evaluatedAt < this.submittedAt)) {
    this.invalidate('evaluatedAt', 'Only final predictions require an evaluation at or after submission')
  }
  const bucket = this.predictionType === 'OVER_RUNS_BUCKET'
  const adjacent = this.status === 'ADJACENT'
  if (bucket !== (this.inningsNumber != null) || bucket !== (this.overNumber != null)) {
    this.invalidate('overNumber', 'Only over picks require innings and over')
  }
  const graded = correct || adjacent || this.status === 'INCORRECT'
  if (bucket && graded) {
    if (this.actualRuns == null || this.actualOutcome !== runBucket(this.actualRuns) ||
        this.status !== gradeBucket(this.selection, this.actualOutcome)) {
      this.invalidate('actualOutcome', 'Over runs and grade must agree')
    }
  } else if (this.actualRuns != null || adjacent) this.invalidate('actualRuns', 'Unexpected over result')
  if (graded) {
    if (this.actualOutcome == null || !validSelection(this.predictionType, this.actualOutcome) ||
        (this.selection === this.actualOutcome) !== correct) {
      this.invalidate('actualOutcome', 'Outcome must agree with the selection and grade')
    }
  } else if (this.actualOutcome != null) {
    this.invalidate('actualOutcome', 'Pending and void predictions have no outcome')
  }
  if (correct || adjacent ? this.pointsAwarded <= 0 : this.pointsAwarded !== 0) {
    this.invalidate('pointsAwarded', 'Only correct or adjacent picks earn points')
  }
})

schema.index({ userId: 1, opportunityId: 1 }, { unique: true })
schema.index({ opportunityId: 1, status: 1, _id: 1 })
schema.index({ userId: 1, submittedAt: -1, _id: -1 })
schema.index({ userId: 1, matchId: 1, submittedAt: -1, _id: -1 })
schema.index({ matchId: 1, submittedAt: -1, _id: -1 })

export const Prediction = mongoose.model<PredictionData>('Prediction', schema)
