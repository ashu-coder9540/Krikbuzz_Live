import engagementRouter from './routes/engagement.routes.js'
import cors from 'cors'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import helmet from 'helmet'
import { env } from './config/env.js'
import errorMiddleware from './middleware/error.middleware.js'
import notFoundMiddleware from './middleware/notFound.middleware.js'
import authRouter from './routes/auth.routes.js'
import healthRouter from './routes/health.routes.js'
import teamRouter from './routes/team.routes.js'
import leaderboardRouter from './routes/leaderboard.routes.js'
import predictionRouter from './routes/prediction.routes.js'
import matchRouter from './routes/match.routes.js'

const app = express()

app.use(helmet())
app.use(
  cors({
    origin: env.CLIENT_URL,
  }),
)
app.use(express.json({ limit: '1mb' }))

app.get('/', (_request, response) => {
  response.status(200).json({ message: 'Krikbuzz Live API is running' })
})

const apiRateLimiter = rateLimit({
  windowMs: env.API_RATE_LIMIT_WINDOW_MS,
  limit: env.API_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_request, response) => {
    response.status(429).json({
      success: false,
      message: 'Too many requests. Please try again later.',
      errors: [],
    })
  },
})

app.use('/api', apiRateLimiter)
app.use('/api', healthRouter)
app.use('/api/auth', authRouter)
app.use('/api/teams', teamRouter)
app.use('/api/matches', engagementRouter)
app.use('/api/matches', matchRouter)
app.use('/api/predictions', predictionRouter)
app.use('/api', leaderboardRouter)
app.use(notFoundMiddleware)
app.use(errorMiddleware)

export default app
