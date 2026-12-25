import mongoose, { Schema, type HydratedDocument } from 'mongoose'
import { predictionTypes, ledgerReasons, type PointsLedgerData } from '../types/prediction.types.js'

export type PointsLedgerDocument = HydratedDocument<PointsLedgerData>

const schema = new Schema<PointsLedgerData>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  matchId: { type: Schema.Types.ObjectId, ref: 'Match', required: true, immutable: true },
  predictionType: { type: String, enum: predictionTypes, immutable: true },
  predictionId: { type: Schema.Types.ObjectId, ref: 'Prediction', required: true, immutable: true },
  opportunityId: { type: Schema.Types.ObjectId, ref: 'PredictionOpportunity', required: true, immutable: true },
  reason: { type: String, enum: ledgerReasons, required: true, immutable: true },
  points: { type: Number, cast: false, required: true, min: 0, validate: Number.isSafeInteger, immutable: true },
  // Copy the opportunity's version at settlement, even after a configuration change.
  scoringVersion: { type: Number, cast: false, required: true, min: 1, validate: Number.isSafeInteger, immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false }, strict: 'throw', versionKey: false })

schema.pre('validate', function () {
  if (this.reason === 'ADJACENT' && this.predictionType !== 'OVER_RUNS_BUCKET') {
    this.invalidate('reason', 'Only over picks can receive partial credit')
  }
  if (this.reason === 'CORRECT' || this.reason === 'ADJACENT' ? this.points <= 0 : this.points !== 0) {
    this.invalidate('points', 'Rewards must be positive and incorrect or void entries must record zero')
  }
})

schema.index({ predictionId: 1 }, { unique: true })
schema.index({ userId: 1, createdAt: -1, _id: -1 })
schema.index({ userId: 1, matchId: 1, createdAt: 1 })
schema.index({ matchId: 1, userId: 1, createdAt: 1 })

export const PointsLedger = mongoose.model<PointsLedgerData>('PointsLedger', schema)
