import { Router, type RequestHandler } from 'express'
import {
  cancelMatch,
  createMatch,
  getMatch,
  getMatchCommentary,
  getMatchEvents,
  getMatchScorecard,
  getMatchStatistics,
  getMatchSummary,
  listMatches,
  pauseMatch,
  resumeMatch,
  startMatch,
} from '../controllers/match.controller.js'
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js'
import { validateRequest } from '../middleware/validateRequest.middleware.js'
import { matchValidators } from '../validators/match.validator.js'

import { writeLimit } from './prediction.routes.js'
import { overSubmission } from '../validators/prediction-request.validator.js'
import { submitOverPrediction, listOpportunities } from '../controllers/prediction.controller.js'

import { latestDemo } from '../services/demo-match.service.js'
import { Match } from '../models/match.model.js'
import { AppError } from '../utils/AppError.js'

import { listBalls } from '../services/ball-stream.js'

const matchRouter = Router()

matchRouter.param('id', async (request, response, next, value) => {
  if (value === 'demo' && request.method === 'GET') {
    const match = await latestDemo().select('_id')
    if (!match) return next(new AppError('Demo unavailable', 404))
    request.params.id = String(match._id)
    response.locals.demo = true
  }
  next()
})

const ordinaryMatch: RequestHandler = async (request, _response, next) => {
  if (await Match.exists({ _id: request.params.id, demoCycle: { $exists: true } })) {
    throw new AppError('The demo runs automatically', 409)
  }
  next()
}

matchRouter.post('/:id/predictions', authenticate, authorizeRoles('user'), writeLimit,
  validateRequest({ body: overSubmission }), submitOverPrediction)

matchRouter.get('/:id/prediction-opportunities',
  validateRequest({ params: matchValidators.objectIdParam }), listOpportunities)

matchRouter.get(
  '/',
  validateRequest({ query: matchValidators.listQuery }),
  listMatches,
)

matchRouter.get(
  '/:id',
  validateRequest({ params: matchValidators.objectIdParam }),
  getMatch,
)

matchRouter.post(
  '/',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ body: matchValidators.create }),
  createMatch,
)

matchRouter.post(
  '/:id/start',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ params: matchValidators.objectIdParam }),
  ordinaryMatch,
  startMatch,
)

matchRouter.post(
  '/:id/pause',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ params: matchValidators.objectIdParam }),
  ordinaryMatch,
  pauseMatch,
)

matchRouter.post(
  '/:id/resume',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ params: matchValidators.objectIdParam }),
  ordinaryMatch,
  resumeMatch,
)

matchRouter.post(
  '/:id/cancel',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ params: matchValidators.objectIdParam }),
  ordinaryMatch,
  cancelMatch,
)

matchRouter.get('/:id/balls', listBalls)

matchRouter.get(
  '/:id/events',
  validateRequest({
    params: matchValidators.objectIdParam,
    query: matchValidators.eventQuery,
  }),
  getMatchEvents,
)

matchRouter.get(
  '/:id/scorecard',
  validateRequest({ params: matchValidators.objectIdParam }),
  getMatchScorecard,
)

matchRouter.get(
  '/:id/summary',
  validateRequest({ params: matchValidators.objectIdParam }),
  getMatchSummary,
)

matchRouter.get(
  '/:id/statistics',
  validateRequest({ params: matchValidators.objectIdParam }),
  getMatchStatistics,
)

matchRouter.get(
  '/:id/commentary',
  validateRequest({
    params: matchValidators.objectIdParam,
    query: matchValidators.commentaryQuery,
  }),
  getMatchCommentary,
)

export default matchRouter
