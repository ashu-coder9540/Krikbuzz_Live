import mongoose, {
  HydratedDocument,
  Model,
  Schema,
  Types,
} from 'mongoose'
import type {
  MatchFormat,
  MatchResult,
  MatchStatus,
  TossDecision,
} from '../types/cricket.types.js'

export interface IMatchInnings {
  inningsNumber: 1 | 2
  battingTeam: Types.ObjectId
  bowlingTeam: Types.ObjectId
  runs: number
  wickets: number
  legalBalls: number
  striker?: Types.ObjectId
  nonStriker?: Types.ObjectId
  currentBowler?: Types.ObjectId
  extras: {
    wides: number
    noBalls: number
    byes: number
    legByes: number
  }
  battingStats: Array<{
    playerId: Types.ObjectId
    runs: number
    ballsFaced: number
    fours: number
    sixes: number
    isOut: boolean
    dismissalDetails?: {
      isWicket: boolean
      dismissalType?: string
      dismissedPlayerId?: Types.ObjectId
      bowlerId?: Types.ObjectId
    }
  }>
  bowlingStats: Array<{
    playerId: Types.ObjectId
    legalBalls: number
    runsConceded: number
    wickets: number
    maidens: number
    wides: number
    noBalls: number
  }>
  target: number | null
  isCompleted: boolean
  battingOrder: Types.ObjectId[]
  nextBatterIndex: number
  previousBowler?: Types.ObjectId
  currentOverBowlerRuns: number
  currentOverLegalBalls: number
}

export interface IMatch {
  title: string
  teamA: Types.ObjectId
  teamB: Types.ObjectId
  teamAPlayingXI: Types.ObjectId[]
  teamBPlayingXI: Types.ObjectId[]
  format: MatchFormat
  venue: string
  scheduledAt: Date
  status: MatchStatus
  toss: {
    tossWinner?: Types.ObjectId
    tossDecision?: TossDecision
  }
  innings: IMatchInnings[]
  currentInnings: 1 | 2 | null
  maxOvers: number
  lastEventSequence: number
  result: MatchResult
  simulationEnabled: boolean
  startedAt?: Date
  completedAt?: Date
  demoCycle?: number
  demoOffset?: number
  createdBy?: Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

export type MatchDocument = HydratedDocument<IMatch>
type MatchModel = Model<IMatch>

const nonNegativeInteger = {
  type: Number,
  min: [0, 'Value must not be negative'],
  validate: {
    validator: Number.isInteger,
    message: 'Value must be an integer',
  },
}

const wicketDetailsSchema = new Schema(
  {
    isWicket: {
      type: Boolean,
      required: true,
      default: false,
    },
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

const extrasSchema = new Schema(
  {
    wides: nonNegativeInteger,
    noBalls: nonNegativeInteger,
    byes: nonNegativeInteger,
    legByes: nonNegativeInteger,
  },
  { _id: false },
)

const battingStatsSchema = new Schema(
  {
    playerId: {
      type: Schema.Types.ObjectId,
      ref: 'Player',
      required: true,
    },
    runs: nonNegativeInteger,
    ballsFaced: nonNegativeInteger,
    fours: nonNegativeInteger,
    sixes: nonNegativeInteger,
    isOut: { type: Boolean, required: true, default: false },
    dismissalDetails: { type: wicketDetailsSchema, required: false },
  },
  { _id: false },
)

const bowlingStatsSchema = new Schema(
  {
    playerId: {
      type: Schema.Types.ObjectId,
      ref: 'Player',
      required: true,
    },
    legalBalls: nonNegativeInteger,
    runsConceded: nonNegativeInteger,
    wickets: nonNegativeInteger,
    maidens: nonNegativeInteger,
    wides: nonNegativeInteger,
    noBalls: nonNegativeInteger,
  },
  { _id: false },
)

const inningsSchema = new Schema<IMatchInnings>(
  {
    inningsNumber: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    battingTeam: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    bowlingTeam: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    runs: {
      type: Number,
      default: 0,
      min: [0, 'Value must not be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Value must be an integer',
      },
    },
    wickets: {
      type: Number,
      default: 0,
      min: [0, 'Value must not be negative'],
      max: [10, 'Wickets cannot exceed 10'],
      validate: {
        validator: Number.isInteger,
        message: 'Value must be an integer',
      },
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: [0, 'Value must not be negative'],
      max: [120, 'Legal balls cannot exceed 120 in a T20 innings'],
      validate: {
        validator: Number.isInteger,
        message: 'Value must be an integer',
      },
    },
    striker: { type: Schema.Types.ObjectId, ref: 'Player', default: null },
    nonStriker: { type: Schema.Types.ObjectId, ref: 'Player', default: null },
    currentBowler: { type: Schema.Types.ObjectId, ref: 'Player', default: null },
    extras: { type: extrasSchema, default: () => ({ wides: 0, noBalls: 0, byes: 0, legByes: 0 }) },
    battingStats: { type: [battingStatsSchema], default: [] },
    bowlingStats: { type: [bowlingStatsSchema], default: [] },
    target: { type: Number, default: null, min: [1, 'Target must be at least 1'] },
    isCompleted: { type: Boolean, required: true, default: false },
    battingOrder: { type: [{ type: Schema.Types.ObjectId, ref: 'Player' }], default: [] },
    nextBatterIndex: { type: Number, default: 0, min: 0 },
    previousBowler: { type: Schema.Types.ObjectId, ref: 'Player', default: null },
    currentOverBowlerRuns: { type: Number, default: 0, min: 0 },
    currentOverLegalBalls: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
)

const matchSchema = new Schema<IMatch, MatchModel>(
  {
    title: {
      type: String,
      required: [true, 'Match title is required'],
      trim: true,
      minlength: [3, 'Match title must be at least 3 characters'],
      maxlength: [150, 'Match title must not exceed 150 characters'],
    },
    teamA: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'Team A is required'],
    },
    teamB: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'Team B is required'],
      validate: {
        validator: function (value: Types.ObjectId) {
          const match = this as unknown as IMatch
          return !match.teamA || String(match.teamA) !== String(value)
        },
        message: 'Team A and Team B must be different teams',
      },
    },
    teamAPlayingXI: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Player' }],
      required: true,
      validate: {
        validator: (players: Types.ObjectId[]) =>
          players.length === 11 && new Set(players.map(String)).size === 11,
        message: 'Team A playing XI must contain exactly 11 unique players',
      },
    },
    teamBPlayingXI: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Player' }],
      required: true,
      validate: {
        validator: (players: Types.ObjectId[]) =>
          players.length === 11 && new Set(players.map(String)).size === 11,
        message: 'Team B playing XI must contain exactly 11 unique players',
      },
    },
    format: {
      type: String,
      enum: ['T20'],
      required: [true, 'Match format is required'],
      default: 'T20',
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
      maxlength: [150, 'Venue must not exceed 150 characters'],
    },
    scheduledAt: {
      type: Date,
      required: [true, 'Scheduled time is required'],
    },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'paused', 'innings_break', 'completed', 'cancelled'],
      required: true,
      default: 'scheduled',
    },
    toss: {
      tossWinner: { type: Schema.Types.ObjectId, ref: 'Team' },
      tossDecision: { type: String, enum: ['bat', 'bowl'] },
    },
    innings: {
      type: [inningsSchema],
      default: [],
      validate: {
        validator: (innings: IMatchInnings[]) =>
          innings.length <= 2 &&
          new Set(innings.map((item) => item.inningsNumber)).size === innings.length &&
          innings.every((item) => item.inningsNumber === (innings.indexOf(item) + 1)),
        message: 'A match can have at most two ordered innings',
      },
    },
    currentInnings: {
      type: Number,
      enum: [1, 2],
      default: null,
    },
    maxOvers: {
      type: Number,
      enum: [20],
      required: true,
      default: 20,
    },
    lastEventSequence: {
      type: Number,
      default: 0,
      min: [0, 'Value must not be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Value must be an integer',
      },
    },
    result: {
      type: {
        type: String,
        enum: ['win', 'tie', 'no_result', null],
        default: null,
      },
      winnerTeamId: { type: Schema.Types.ObjectId, ref: 'Team', default: null },
      summary: { type: String, trim: true, maxlength: 500, default: '' },
    },
    simulationEnabled: {
      type: Boolean,
      required: true,
      default: false,
      index: true,
    },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    demoCycle: { type: Number, min: 1, immutable: true, validate: Number.isSafeInteger },
    demoOffset: { type: Number, min: 0, immutable: true, validate: Number.isSafeInteger,
      required(this: IMatch) { return this.demoCycle !== undefined } },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required(this: IMatch) { return this.demoCycle === undefined },
    },
  },
  {
    timestamps: true,
    strict: 'throw',
    optimisticConcurrency: true,
  },
)

matchSchema.pre('validate', function () {
  const match = this as unknown as IMatch & {
    invalidate: (path: string, error: string) => void
  }

  if (
    match.teamA &&
    match.teamB &&
    String(match.teamA) === String(match.teamB)
  ) {
    match.invalidate('teamB', 'Team A and Team B must be different teams')
  }

  if (
    match.toss.tossWinner &&
    String(match.toss.tossWinner) !== String(match.teamA) &&
    String(match.toss.tossWinner) !== String(match.teamB)
  ) {
    match.invalidate(
      'toss.tossWinner',
      'Toss winner must be one of the match teams',
    )
  }
})

matchSchema.index({ demoCycle: -1 }, { unique: true, partialFilterExpression: { demoCycle: { $exists: true } } })
matchSchema.index({ status: 1, scheduledAt: -1 })
matchSchema.index({ teamA: 1, scheduledAt: -1 })
matchSchema.index({ teamB: 1, scheduledAt: -1 })
matchSchema.index({ createdBy: 1, createdAt: -1 })

export const Match = mongoose.model<IMatch, MatchModel>('Match', matchSchema)
