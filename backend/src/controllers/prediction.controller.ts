import type { Request, RequestHandler } from 'express'
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js'
import * as predictions from '../services/prediction.service.js'

const owner = (request: Request) => (request as AuthenticatedRequest).user._id

export const listOpportunities: RequestHandler = async (request, response) => {
  const data = await predictions.available(String(request.params.id))
  response.set('Cache-Control', 'no-store').json({ success: true, message: 'Available prediction opportunities', data })
}

export const submitOverPrediction: RequestHandler = async (request, response) => {
  const prediction = await predictions.submitOver(owner(request), String(request.params.id), request.body)
  response.set('Cache-Control', 'private, no-store').status(201).json({
    success: true, message: 'Prediction accepted', data: { prediction },
  })
}

export const submitPrediction: RequestHandler = async (request, response) => {
  const prediction = await predictions.submit(owner(request), request.body)
  response.status(201).json({ success: true, message: 'Prediction accepted', data: { prediction } })
}

export const getPrediction: RequestHandler = async (request, response) => {
  const prediction = await predictions.getPrediction(owner(request), String(request.params.id))
  response.json({ success: true, message: 'Prediction retrieved', data: { prediction } })
}

export const listPredictions: RequestHandler = async (request, response) => {
  const data = await predictions.history(owner(request), response.locals.validated.query)
  response.json({ success: true, message: 'Predictions retrieved', data })
}

export const getSummary: RequestHandler = async (request, response) => {
  const data = await predictions.summary(owner(request))
  response.json({ success: true, message: 'Prediction summary', data })
}
