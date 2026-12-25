import type { RequestHandler } from 'express'
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js'
import { leaderboard } from '../services/leaderboard.service.js'

export const listRankings: RequestHandler = async (_request, response) => {
  const { params, query } = response.locals.validated
  const data = await leaderboard(query, params?.matchId, response.locals.competition)
  response.set('Cache-Control', 'no-store').json({ success: true, message: 'Leaderboard retrieved', data })
}

export const personalRanking: RequestHandler = async (request, response) => {
  const user = (request as AuthenticatedRequest).user
  const data = await leaderboard({ userId: user._id, name: user.name }, response.locals.validated.params?.matchId)
  response.set('Cache-Control', 'private, no-store').json({ success: true, message: 'Personal ranking retrieved', data })
}
