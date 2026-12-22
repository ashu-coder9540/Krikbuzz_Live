export interface ValidationDetail {
  path: string
  message: string
}

export class AppError extends Error {
  readonly statusCode: number
  readonly isOperational: boolean
  readonly validationDetails?: ValidationDetail[]

  constructor(
    message: string,
    statusCode = 500,
    isOperational = true,
    validationDetails?: ValidationDetail[],
  ) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.isOperational = isOperational
    this.validationDetails = validationDetails
  }
}
