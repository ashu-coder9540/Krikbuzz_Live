import { Router } from 'express'
import { getHealth } from '../controllers/health.controller.js'

const healthRouter = Router()

healthRouter.get('/health', (_req, res) => { res.json({ status: 'ok' }) })
healthRouter.get('/health/details', getHealth)

export default healthRouter
