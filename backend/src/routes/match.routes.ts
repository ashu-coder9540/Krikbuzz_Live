import { Router } from 'express'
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

import { listOpportunities } from '../controllers/prediction.controller.js'

const matchRouter = Router()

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
  startMatch,
)

matchRouter.post(
  '/:id/pause',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ params: matchValidators.objectIdParam }),
  pauseMatch,
)

matchRouter.post(
  '/:id/resume',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ params: matchValidators.objectIdParam }),
  resumeMatch,
)

matchRouter.post(
  '/:id/cancel',
  authenticate,
  authorizeRoles('admin'),
  validateRequest({ params: matchValidators.objectIdParam }),
  cancelMatch,
)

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
