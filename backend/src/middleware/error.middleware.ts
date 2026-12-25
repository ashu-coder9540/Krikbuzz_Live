import type { ErrorRequestHandler } from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'
import { AppError, type ValidationDetail } from '../utils/AppError.js'

function isDuplicateKeyError(error: unknown): error is { code: number } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  )
}

function hasErrorType(error: unknown, type: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'type' in error &&
    error.type === type
  )
}

const errorMiddleware: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }

  if (error instanceof AppError) {
    const statusCode = error.isOperational ? error.statusCode : 500
    const message = statusCode >= 500 ? 'Internal server error' : error.message
    const errors = statusCode >= 500 ? [] : (error.validationDetails ?? [])

    response.status(statusCode).json({ success: false, message, errors })
    return
  }

  if (error instanceof ZodError) {
    const errors: ValidationDetail[] = error.issues.map((issue) => ({
      path: issue.path.map(String).join('.'),
      message: issue.message,
    }))

    response.status(400).json({
      success: false,
      message: 'Request validation failed',
      errors,
    })
    return
  }

  if (hasErrorType(error, 'entity.parse.failed')) {
    response.status(400).json({
      success: false,
      message: 'Malformed JSON request',
      errors: [],
    })
    return
  }

  if (hasErrorType(error, 'entity.too.large')) {
    response.status(413).json({
      success: false,
      message: 'Request body is too large',
      errors: [],
    })
    return
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const errors: ValidationDetail[] = Object.values(error.errors).map(
      (validationError) => ({
        path: validationError.path,
        message: 'Invalid value',
      }),
    )

    response.status(400).json({
      success: false,
      message: 'Request validation failed',
      errors,
    })
    return
  }

  if (isDuplicateKeyError(error)) {
    response.status(409).json({
      success: false,
      message: 'A record with the provided value already exists',
      errors: [],
    })
    return
  }

  if (
    error instanceof mongoose.Error.CastError &&
    error.kind === 'ObjectId'
  ) {
    response.status(400).json({
      success: false,
      message: 'Invalid identifier',
      errors: [],
    })
    return
  }

  // Request errors can contain bearer headers or the submitted body.
  console.error('Unexpected server error', error instanceof Error ? error.name : 'Unknown')
  response.status(500).json({
    success: false,
    message: 'Internal server error',
    errors: [],
  })
}

export default errorMiddleware
