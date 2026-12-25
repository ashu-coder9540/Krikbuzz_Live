import {
  buckets, deliveryOutcomes, overRunBands, overWicketOptions,
  type PredictionSelection, type PredictionType, type TeamSelection,
} from '../types/prediction.types.js'

function isTeamId(value: string): value is TeamSelection {
  return /^[0-9a-f]{24}$/.test(value)
}

function fixedOptions(type: PredictionType): readonly string[] | undefined {
  switch (type) {
    case 'OVER_RUNS_BUCKET': return buckets
    case 'NEXT_BALL': return deliveryOutcomes
    case 'NEXT_OVER_RUNS': return overRunBands
    case 'WICKET_IN_OVER': return overWicketOptions
    default: return undefined
  }
}

export function validSelection(type: PredictionType, value: string): value is PredictionSelection {
  if (typeof value !== 'string') return false
  if (type === 'MATCH_WINNER' || type === 'TOSS_WINNER') return isTeamId(value)
  return fixedOptions(type)?.includes(value) ?? false
}

export function validOptions(type: PredictionType, options: readonly string[]): boolean {
  const size = fixedOptions(type)?.length ?? 2
  return Array.isArray(options) && options.length === size && new Set(options).size === size &&
    options.every(option => validSelection(type, option))
}
