import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { env } from '../config/env.js'
import { getMe, login, register } from '../controllers/auth.controller.js'
import { authenticate } from '../middleware/auth.middleware.js'
import { validateRequest } from '../middleware/validateRequest.middleware.js'
import { authValidators } from '../validators/auth.validator.js'

const authRouter = Router()

const createAuthRateLimiter = () =>
  rateLimit({
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    limit: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        success: false,
        message: 'Too many authentication attempts. Please try again later.',
        errors: [],
      })
    },
  })

const registerRateLimiter = createAuthRateLimiter()
const loginRateLimiter = createAuthRateLimiter()

authRouter.post(
  ['/register', '/signup'],
  registerRateLimiter,
  validateRequest({ body: authValidators.register }),
  register,
)

authRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest({ body: authValidators.login }),
  login,
)

authRouter.get('/me', authenticate, getMe)

export default authRouter
