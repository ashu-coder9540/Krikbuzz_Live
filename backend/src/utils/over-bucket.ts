import { buckets, type Bucket } from '../types/prediction.types.js'

export const overKey = (innings: number, index: number) => `bucket:${innings}:${index}`

export function runBucket(runs: number): Bucket {
  if (!Number.isSafeInteger(runs) || runs < 0) throw new Error('Invalid over total')
  return runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+'
}

export function bucketPoints(grade: 'CORRECT' | 'ADJACENT' | 'INCORRECT' | 'VOID',
  reward: { rewardPoints: number; adjacentPoints?: number }) {
  if (grade === 'CORRECT') return reward.rewardPoints
  if (grade !== 'ADJACENT') return 0
  if (!reward.adjacentPoints) throw new Error('Missing adjacent reward')
  return reward.adjacentPoints
}

export function gradeBucket(selection: string, outcome: string) {
  const index = (value: string) => buckets.findIndex(option => option === value)
  const pick = index(selection)
  const actual = index(outcome)
  if (pick < 0 || actual < 0) throw new Error('Invalid bucket')
  return pick === actual ? 'CORRECT' : Math.abs(pick - actual) === 1 ? 'ADJACENT' : 'INCORRECT'
}
