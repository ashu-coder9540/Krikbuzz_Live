import mongoose, {
  HydratedDocument,
  Model,
  Schema,
} from 'mongoose'

export interface ITeam {
  name: string
  shortName: string
  country: string
  logoUrl?: string
  primaryColor: string
  createdAt: Date
  updatedAt: Date
}

export type TeamDocument = HydratedDocument<ITeam>
type TeamModel = Model<ITeam>

const hexColorPattern = /^#[0-9a-f]{6}$/i
const httpUrlPattern = /^https?:\/\/.+/i

const teamSchema = new Schema<ITeam, TeamModel>(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: [2, 'Team name must be at least 2 characters'],
      maxlength: [100, 'Team name must not exceed 100 characters'],
    },
    shortName: {
      type: String,
      required: [true, 'Team short name is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Team short name must be at least 2 characters'],
      maxlength: [10, 'Team short name must not exceed 10 characters'],
    },
    country: {
      type: String,
      required: [true, 'Country is required'],
      trim: true,
      minlength: [2, 'Country must be at least 2 characters'],
      maxlength: [100, 'Country must not exceed 100 characters'],
    },
    logoUrl: {
      type: String,
      trim: true,
      validate: {
        validator: (value: string) =>
          value.length === 0 || httpUrlPattern.test(value),
        message: 'Logo URL must be a valid HTTP or HTTPS URL',
      },
    },
    primaryColor: {
      type: String,
      required: [true, 'Primary color is required'],
      trim: true,
      uppercase: true,
      default: '#0F172A',
      validate: {
        validator: (value: string) => hexColorPattern.test(value),
        message: 'Primary color must be a valid 6-digit hexadecimal color',
      },
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  },
)

teamSchema.index({ shortName: 1 }, { unique: true })
teamSchema.index({ name: 1 }, { unique: true })

export const Team = mongoose.model<ITeam, TeamModel>('Team', teamSchema)
