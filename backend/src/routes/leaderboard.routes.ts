import { Router } from 'express'
import { latestDemo } from '../services/demo-match.service.js'
import { AppError } from '../utils/AppError.js'
import { z } from 'zod'
import { listRankings, personalRanking } from '../controllers/leaderboard.controller.js'
import { authenticate } from '../middleware/auth.middleware.js'
import { validateRequest } from '../middleware/validateRequest.middleware.js'
import { matchValidators } from '../validators/match.validator.js'

const params = z.strictObject({ matchId: matchValidators.objectIdParam.shape.id })
const query = z.strictObject({
  page: z.string().regex(/^[1-9]\d{0,5}$/).transform(Number).default(1),
  limit: z.string().regex(/^[1-9]\d?$/).transform(Number).pipe(z.number().max(50)).default(20),
})
const personal = z.strictObject({})

const router = Router()
router.param('matchId', async (request, _response, next, value) => {
  if (value === 'demo') {
    const demo = await latestDemo().select('_id')
    if (!demo) return next(new AppError('Demo unavailable', 404))
    request.params.matchId = String(demo._id)
  }
  next()
})
router.get('/leaderboard', validateRequest({ query }), listRankings)
router.get('/leaderboard/me', authenticate, validateRequest({ query: personal }), personalRanking)
router.get('/matches/:matchId/leaderboard', validateRequest({ params, query }),
  (_request, response, next) => { response.locals.competition = true; next() }, listRankings)
router.get('/leaderboard/matches/:matchId',
  validateRequest({ params, query }), listRankings)
router.get('/leaderboard/matches/:matchId/me', authenticate,
  validateRequest({ params, query: personal }), personalRanking)

export default router
