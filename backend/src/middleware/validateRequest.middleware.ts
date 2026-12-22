import type { RequestHandler } from 'express'
import type { ZodType } from 'zod'

type RequestPart = 'body' | 'params' | 'query'
type RequestSchemas = Partial<Record<RequestPart, ZodType>>

export function validateRequest(schemas: RequestSchemas): RequestHandler {
  return (request, response, next) => {
    try {
      const validated: Partial<Record<RequestPart, unknown>> = {}

      if (schemas.body) {
        validated.body = schemas.body.parse(request.body)
      }

      if (schemas.params) {
        validated.params = schemas.params.parse(request.params)
      }

      if (schemas.query) {
        validated.query = schemas.query.parse(request.query)
      }

      response.locals.validated = validated
      next()
    } catch (error) {
      next(error)
    }
  }
}
