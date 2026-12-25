import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { authenticate, authorizeRoles, type AuthenticatedRequest } from '../middleware/auth.middleware.js'
import { validateRequest } from '../middleware/validateRequest.middleware.js'
import { matchValidators } from '../validators/match.validator.js'
import { historyQuery, submission } from '../validators/prediction-request.validator.js'
import { getPrediction, getSummary, listPredictions, submitPrediction } from '../controllers/prediction.controller.js'

const router = Router()
export const writeLimit = rateLimit({
  windowMs: 10_000, limit: 10, standardHeaders: true, legacyHeaders: false,
  keyGenerator: request => String((request as AuthenticatedRequest).user._id),
  message: { success: false, message: 'Too many prediction attempts', errors: [] },
})

router.use(authenticate, (_request, response, next) => {
  response.set('Cache-Control', 'private, no-store')
  next()
})
router.post('/', authorizeRoles('user'), writeLimit, validateRequest({ body: submission }), submitPrediction)
router.get('/me', validateRequest({ query: historyQuery }), listPredictions)
router.get('/me/summary', getSummary)
router.get('/:id', validateRequest({ params: matchValidators.objectIdParam }), getPrediction)

export default router
