import mongoose, {
  HydratedDocument,
  Model,
  Schema,
  Types,
} from 'mongoose'
import type {
  BattingStyle,
  BowlingStyle,
  PlayerRole,
} from '../types/cricket.types.js'

export interface IPlayer {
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

export type PlayerDocument = HydratedDocument<IPlayer>
type PlayerModel = Model<IPlayer>

const httpUrlPattern = /^https?:\/\/.+/i

const playerSchema = new Schema<IPlayer, PlayerModel>(
  {
    teamId: {
      type: Schema.Types.ObjectId,
      ref: 'Team',
      required: [true, 'Team reference is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Player name is required'],
      trim: true,
      minlength: [2, 'Player name must be at least 2 characters'],
      maxlength: [100, 'Player name must not exceed 100 characters'],
    },
    role: {
      type: String,
      enum: ['batsman', 'bowler', 'all_rounder', 'wicketkeeper'],
      required: [true, 'Player role is required'],
    },
    battingStyle: {
      type: String,
      enum: ['right_handed', 'left_handed'],
      required: [true, 'Batting style is required'],
    },
    bowlingStyle: {
      type: String,
      enum: ['pace', 'spin', 'none'],
      required: [true, 'Bowling style is required'],
    },
    jerseyNumber: {
      type: Number,
      required: [true, 'Jersey number is required'],
      min: [1, 'Jersey number must be at least 1'],
      max: [999, 'Jersey number must not exceed 999'],
      validate: {
        validator: Number.isInteger,
        message: 'Jersey number must be an integer',
      },
    },
    imageUrl: {
      type: String,
      trim: true,
      validate: {
        validator: (value: string) =>
          value.length === 0 || httpUrlPattern.test(value),
        message: 'Image URL must be a valid HTTP or HTTPS URL',
      },
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  },
)

playerSchema.index({ teamId: 1, name: 1 }, { unique: true })
playerSchema.index({ teamId: 1, jerseyNumber: 1 }, { unique: true })

export const Player = mongoose.model<IPlayer, PlayerModel>('Player', playerSchema)
