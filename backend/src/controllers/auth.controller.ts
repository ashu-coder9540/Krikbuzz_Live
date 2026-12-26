import type { RequestHandler } from 'express'
import type { RegistrationInput, LoginInput } from '../validators/auth.validator.js'
import {
  getCurrentUser,
  loginUser,
  registerUser,
  type SafeUser,
} from '../services/auth.service.js'

type AuthenticatedRequest = Parameters<RequestHandler>[0] & {
  user: SafeUser
}

export const register: RequestHandler = async (request, response) => {
  const input = request.body as RegistrationInput
  const result = await registerUser(input)

  if (request.path === '/signup') {
    response.status(201).json({ token: result.accessToken, user: result.user })
    return
  }
  response.status(201).json({
    success: true,
    message: 'Registration successful',
    data: result,
  })
}

export const login: RequestHandler = async (request, response) => {
  const input = request.body as LoginInput
  const result = await loginUser(input)

  response.status(200).json({ token: result.accessToken, user: result.user })
}

export const getMe: RequestHandler = async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest
  const user = await getCurrentUser(authenticatedRequest.user.id)

  response.status(200).json({
    success: true,
    message: 'Authenticated user retrieved',
    data: { user },
  })
}
