import bcrypt from 'bcrypt'
import mongoose, {
  HydratedDocument,
  Model,
  Schema,
} from 'mongoose'

export type UserRole = 'user' | 'admin'

export interface IUser {
  name: string
  email: string
  password: string
  role: UserRole
  createdAt: Date
  updatedAt: Date
  comparePassword(candidatePassword: string): Promise<boolean>
}

export type UserDocument = HydratedDocument<IUser>

interface IUserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>
}

type UserModel = Model<IUser, Record<string, never>, IUserMethods>
const passwordHashLocalKey = 'passwordHashForSave'

const userSchema = new Schema<IUser, UserModel, IUserMethods>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name must not exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      index: true,
      trim: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
      maxlength: [72, 'Password must not exceed 72 bytes'],
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
      required: true,
    },
  },
  {
    timestamps: true,
    strict: 'throw',
  },
)

userSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return
  }

  if (this.$locals[passwordHashLocalKey] === this.password) {
    return
  }

  this.password = await bcrypt.hash(this.password, 12)
  this.$locals[passwordHashLocalKey] = this.password
})

userSchema.methods.comparePassword = async function (
  this: UserDocument,
  candidatePassword: string,
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password)
}

userSchema.set('toJSON', {
  transform: (_document, returned: unknown) => {
    const plain = returned as Record<string, unknown>
    delete plain.password
    delete plain.__v
    return plain
  },
})

export const User = mongoose.model<IUser, UserModel>('User', userSchema)
