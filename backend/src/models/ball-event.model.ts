import mongoose, {
  HydratedDocument,
  Model,
  Schema,
} from 'mongoose'
import type {
  BallEvent as BallEventData,
  Extras,
  WicketDetails,
} from '../types/cricket.types.js'

export type BallEventDocument = HydratedDocument<BallEventData>
type BallEventModel = Model<BallEventData>

const extrasSchema = new Schema<Extras>(
  {
    wides: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Wides must be an integer' },
    },
    noBalls: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'No-balls must be an integer' },
    },
    byes: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Byes must be an integer' },
    },
    legByes: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Leg-byes must be an integer' },
    },
  },
  { _id: false },
)

const wicketDetailsSchema = new Schema<WicketDetails>(
  {
    isWicket: { type: Boolean, required: true, default: false },
    dismissalType: {
      type: String,
      enum: [
        'bowled',
        'caught',
        'lbw',
        'run_out',
        'stumped',
        'hit_wicket',
        'retired',
        'other',
      ],
    },
    dismissedPlayerId: { type: Schema.Types.ObjectId, ref: 'Player' },
    bowlerId: { type: Schema.Types.ObjectId, ref: 'Player' },
  },
  { _id: false },
)

const ballEventSchema = new Schema<BallEventData, BallEventModel>(
  {
    streamId: { type: String, enum: ['demo'], immutable: true },
    scoreAfter: { type: new Schema({ runs: Number, wickets: Number }, { _id: false }), immutable: true },
    streamSequence: { type: Number, min: 1, immutable: true, validate: Number.isSafeInteger },
    demoCycle: { type: Number, min: 1, immutable: true, validate: Number.isSafeInteger },
    matchId: {
      type: Schema.Types.ObjectId,
      ref: 'Match',
      required: [true, 'Match reference is required'],
      index: true,
    },
    eventId: {
      type: String,
      required: [true, 'Unique event ID is required'],
      trim: true,
      minlength: [1, 'Event ID must not be empty'],
    },
    sequenceNumber: {
      type: Number,
      required: [true, 'Sequence number is required'],
      min: [1, 'Sequence number must be positive'],
      validate: {
        validator: Number.isInteger,
        message: 'Sequence number must be an integer',
      },
    },
    inningsNumber: {
      type: Number,
      enum: [1, 2],
      required: [true, 'Innings number is required'],
    },
    overNumber: {
      type: Number,
      required: [true, 'Over number is required'],
      min: [0, 'Over number must not be negative'],
      max: [19, 'Over number must not exceed 19'],
      validate: {
        validator: Number.isInteger,
        message: 'Over number must be an integer',
      },
    },
    ballNumber: {
      type: Number,
      required: [true, 'Ball number is required'],
      min: [0, 'Ball number must not be negative'],
      max: [6, 'Ball number must not exceed 6'],
      validate: {
        validator: Number.isInteger,
        message: 'Ball number must be an integer',
      },
    },
    batterId: {
      type: Schema.Types.ObjectId,
      ref: 'Player',
      required: [true, 'Batter reference is required'],
    },
    bowlerId: {
      type: Schema.Types.ObjectId,
      ref: 'Player',
      required: [true, 'Bowler reference is required'],
    },
    runsOffBat: {
      type: Number,
      required: [true, 'Runs off bat is required'],
      min: [0, 'Runs off bat must not be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Runs off bat must be an integer',
      },
    },
    extras: {
      type: extrasSchema,
      required: true,
      default: () => ({ wides: 0, noBalls: 0, byes: 0, legByes: 0 }),
    },
    totalRuns: {
      type: Number,
      required: [true, 'Total runs is required'],
      min: [0, 'Total runs must not be negative'],
      validate: {
        validator: function (value: number) {
          if (!Number.isInteger(value)) {
            return false
          }
          const event = this as unknown as BallEventData
          const extras = event.extras
          const extrasTotal =
            extras.wides + extras.noBalls + extras.byes + extras.legByes
          return value === event.runsOffBat + extrasTotal
        },
        message: 'Total runs must equal runs off bat plus all extra runs',
      },
    },
    isLegalDelivery: {
      type: Boolean,
      required: [true, 'Legal delivery classification is required'],
      validate: {
        validator: function (value: boolean) {
          const event = this as unknown as BallEventData
          const extras = event.extras
          const hasWideOrNoBall = extras.wides > 0 || extras.noBalls > 0
          return value ? !hasWideOrNoBall : hasWideOrNoBall
        },
        message:
          'Legal delivery classification must match wide/no-ball extras',
      },
    },
    wicket: {
      type: wicketDetailsSchema,
      required: true,
      default: () => ({ isWicket: false }),
    },
    commentarySource: { type: String, enum: ['AI', 'fallback'] },
    commentaryStatus: { type: String, enum: ['pending', 'done'] },
    commentaryAt: Date,
    commentaryLease: Date,
    commentaryAttempts: Number,
    commentary: {
      type: String,
      trim: true,
      maxlength: [500, 'Commentary must not exceed 500 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  },
)

ballEventSchema.pre('validate', function () {
  const event = this as unknown as BallEventData & {
    invalidate: (path: string, error: string) => void
  }
  const extras = event.extras
  const extrasTotal =
    extras.wides + extras.noBalls + extras.byes + extras.legByes
  const calculatedTotal = event.runsOffBat + extrasTotal

  if (event.totalRuns !== calculatedTotal) {
    event.invalidate(
      'totalRuns',
      'totalRuns must equal runsOffBat plus all extra runs',
    )
  }

  if (event.isLegalDelivery && (extras.wides > 0 || extras.noBalls > 0)) {
    event.invalidate(
      'isLegalDelivery',
      'A wide or no-ball cannot be classified as a legal delivery',
    )
  }

  if (!event.isLegalDelivery && extras.wides === 0 && extras.noBalls === 0) {
    event.invalidate(
      'isLegalDelivery',
      'An illegal delivery must contain a wide or no-ball',
    )
  }

  if (event.wicket.isWicket && !event.wicket.dismissalType) {
    event.invalidate(
      'wicket.dismissalType',
      'Dismissal type is required for a wicket',
    )
  }

  if (!event.wicket.isWicket && event.wicket.dismissalType) {
    event.invalidate(
      'wicket.dismissalType',
      'Dismissal type requires isWicket to be true',
    )
  }
})

ballEventSchema.index({ streamId: 1, streamSequence: 1 }, {
  unique: true, partialFilterExpression: { streamId: 'demo' },
})
ballEventSchema.index({ commentaryStatus: 1, createdAt: 1 }, {
  partialFilterExpression: { commentaryStatus: 'pending' },
})
ballEventSchema.index({ eventId: 1 }, { unique: true })
ballEventSchema.index({ matchId: 1, sequenceNumber: 1 }, { unique: true })
ballEventSchema.index({ matchId: 1, inningsNumber: 1, sequenceNumber: 1 })
ballEventSchema.index({ matchId: 1, createdAt: -1 })

export const BallEvent =
  mongoose.model<BallEventData, BallEventModel>('BallEvent', ballEventSchema)
