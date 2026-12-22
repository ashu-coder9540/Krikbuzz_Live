import type { Request, RequestHandler } from 'express'
import { User, type UserDocument, type UserRole } from '../models/user.model.js'
import { AppError } from '../utils/AppError.js'
import { verifyAccessToken } from '../utils/jwt.js'

export interface AuthenticatedRequest extends Request {
  user: UserDocument
}

export const authenticate: RequestHandler = async (request, _response, next) => {
  const authorization = request.headers.authorization

  if (!authorization?.startsWith('Bearer ')) {
    next(new AppError('Authentication required', 401))
    return
  }

  const token = authorization.slice('Bearer '.length).trim()

  if (!token) {
    next(new AppError('Authentication required', 401))
    return
  }

  const result = verifyAccessToken(token)

  if (!result.valid) {
    next(
      new AppError(
        result.reason === 'expired'
          ? 'Authentication token has expired'
          : 'Invalid authentication token',
        401,
      ),
    )
    return
  }

  const user = await User.findById(result.payload.sub).exec()

  if (!user) {
    next(new AppError('Authenticated user no longer exists', 401))
    return
  }

  ;(request as AuthenticatedRequest).user = user
  next()
}

export function authorizeRoles(...allowedRoles: UserRole[]): RequestHandler {
  return (request, _response, next) => {
    const authenticatedRequest = request as AuthenticatedRequest

    if (!authenticatedRequest.user) {
      next(new AppError('Authentication required', 401))
      return
    }

    if (!allowedRoles.includes(authenticatedRequest.user.role)) {
      next(new AppError('Insufficient permissions', 403))
      return
    }

    next()
  }
}
