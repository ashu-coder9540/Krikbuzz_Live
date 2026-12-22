import { User, type UserDocument, type UserRole } from '../models/user.model.js'
import { AppError } from '../utils/AppError.js'
import { generateAccessToken } from '../utils/jwt.js'

export interface SafeUser {
  id: string
  name: string
  email: string
  role: UserRole
  createdAt: Date
  updatedAt: Date
}

export interface AuthResult {
  user: SafeUser
  accessToken: string
}

function serializeUser(user: UserDocument): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

export async function registerUser(input: {
  name: string
  email: string
  password: string
}): Promise<AuthResult> {
  let user: UserDocument

  try {
    user = await User.create({
      name: input.name,
      email: input.email,
      password: input.password,
      role: 'user',
    })
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      throw new AppError('An account with this email already exists', 409)
    }

    throw error
  }

  const safeUser = serializeUser(user)
  return {
    user: safeUser,
    accessToken: generateAccessToken({
      id: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    }),
  }
}

export async function loginUser(input: {
  email: string
  password: string
}): Promise<AuthResult> {
  const user = await User.findOne({ email: input.email })
    .select('+password')
    .exec()

  if (!user || !(await user.comparePassword(input.password))) {
    throw new AppError('Invalid email or password', 401)
  }

  const safeUser = serializeUser(user)
  return {
    user: safeUser,
    accessToken: generateAccessToken({
      id: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
    }),
  }
}

export async function getCurrentUser(userId: string): Promise<SafeUser> {
  const user = await User.findById(userId).exec()

  if (!user) {
    throw new AppError('Authenticated user no longer exists', 401)
  }

  return serializeUser(user)
}
