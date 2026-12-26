import { Router, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { Match } from '../models/match.model.js'
import { authenticate, authorizeRoles, type AuthenticatedRequest } from '../middleware/auth.middleware.js'
import { validateRequest } from '../middleware/validateRequest.middleware.js'
import { latestDemo } from '../services/demo-match.service.js'
import { inningsHighlights } from '../services/ai/highlights.js'
import { askMatch } from '../services/ai/ask.js'
import { history, sendChat } from '../services/chat.service.js'
import { AppError } from '../utils/AppError.js'
import { normalizeMatchId } from '../sockets/match-room.js'
import { startMatch } from '../controllers/match.controller.js'

const router = Router()
const select: RequestHandler = async (req, res, next) => {
  const id = normalizeMatchId(req.params.id)
  if (!id) throw new AppError('Invalid match ID', 400)
  const row = await (id === 'demo' ? latestDemo() : Match.findById(id)).select('_id demoCycle status').lean()
  if (!row) throw new AppError('Match not found', 404)
  req.params.id = String(row._id)
  res.locals.demo = row.demoCycle != null
  res.locals.status = row.status
  res.set('Cache-Control', 'no-store')
  next()
}

const askLimit = rateLimit({ windowMs: 60000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many questions. Try again in a minute.', errors: [] } })
router.post('/:id/ask', askLimit,
  validateRequest({ body: z.strictObject({ question: z.string().trim().min(1).max(240) }) }),
  select, async (req, res) => {
    res.json({ answer: await askMatch(String(req.params.id), req.body.question) })
  })

router.get('/:id/highlights', askLimit,
  validateRequest({ query: z.strictObject({ innings: z.enum(['1', '2']) }) }),
  select, async (req, res) => {
    res.json(await inningsHighlights(String(req.params.id), Number(res.locals.validated.query.innings)))
  })

router.get('/:id/chat', validateRequest({ query: z.strictObject({ before: z.string().regex(/^[a-f0-9]{24}$/i).optional() }) }),
  select, async (req, res) => {
    res.json(await history(String(req.params.id), res.locals.demo, res.locals.validated.query.before))
  })
router.post('/:id/chat', authenticate, authorizeRoles('user'),
  validateRequest({ body: z.strictObject({ text: z.string().trim().min(1).max(300) }) }),
  select, async (req, res) => {
    const message = await sendChat(String(req.params.id), res.locals.demo, (req as AuthenticatedRequest).user, req.body.text)
    res.status(201).json({ message })
  })

router.post('/:id/simulate', authenticate, authorizeRoles('admin'), select, (req, res, next) => {
  if (!res.locals.demo) return startMatch(req, res, next)
  res.json({ matchId: 'demo', cycleId: req.params.id, status: res.locals.status, automatic: true })
})
export default router
