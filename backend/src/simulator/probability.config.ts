export interface BallProbabilityConfig {
  dot: number
  single: number
  double: number
  triple: number
  four: number
  six: number
  wicket: number
  wide: number
  noBall: number
}

export const defaultBallProbabilityConfig: BallProbabilityConfig = {
  dot: 30,
  single: 32,
  double: 12,
  triple: 2,
  four: 12,
  six: 5,
  wicket: 4,
  wide: 2,
  noBall: 1,
}

export function validateProbabilityConfig(config: BallProbabilityConfig): void {
  const values = Object.values(config)
  if (values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error('Ball probabilities must be finite and non-negative')
  }
  const total = values.reduce((sum, value) => sum + value, 0)
  if (total !== 100) {
    throw new Error(`Ball probabilities must sum to 100, received ${total}`)
  }
}
