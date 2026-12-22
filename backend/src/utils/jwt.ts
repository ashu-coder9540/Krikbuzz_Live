import jwt from 'jsonwebtoken'
import type { JwtPayload, SignOptions } from 'jsonwebtoken'
import { env } from '../config/env.js'

export interface AccessTokenPayload extends JwtPayload {
  sub: string
  role: 'user' | 'admin'
  email: string
  type: 'access'
}

export type JwtVerificationResult =
  | { valid: true; payload: AccessTokenPayload }
  | { valid: false; reason: 'expired' | 'invalid' }

const signingAlgorithm: SignOptions['algorithm'] = 'HS256'

export function generateAccessToken(
  user: { id: string; role: 'user' | 'admin'; email: string },
): string {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
      type: 'access',
    },
    env.JWT_SECRET,
    {
      algorithm: signingAlgorithm,
      expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
      issuer: 'krikbuzz-live',
    },
  )
}

export function verifyAccessToken(token: string): JwtVerificationResult {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'krikbuzz-live',
    }) as JwtPayload

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      (payload.role !== 'user' && payload.role !== 'admin') ||
      payload.type !== 'access'
    ) {
      return { valid: false, reason: 'invalid' }
    }

    return { valid: true, payload: payload as AccessTokenPayload }
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      error.name === 'TokenExpiredError'
    ) {
      return { valid: false, reason: 'expired' }
    }

    return { valid: false, reason: 'invalid' }
  }
}
