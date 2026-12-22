import type { RequestHandler } from 'express'
import { AppError } from '../utils/AppError.js'

const notFoundMiddleware: RequestHandler = (_request, _response, next) => {
  next(new AppError('Route not found', 404))
}

export default notFoundMiddleware
