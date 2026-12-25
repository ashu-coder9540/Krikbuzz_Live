import { expect, it } from 'vitest'
import { buckets } from '../types/prediction.types.js'
import { predictionRewards, adjacentReward } from '../config/prediction.config.js'
import { bucketPoints, gradeBucket, runBucket } from './over-bucket.js'

it.each([[0, '0-5'], [5, '0-5'], [6, '6-10'], [10, '6-10'], [11, '11+']] as const)(
  'maps %i runs to %s', (runs, expected) => expect(runBucket(runs)).toBe(expected))

const matrix = [
  ['CORRECT', 'ADJACENT', 'INCORRECT'],
  ['ADJACENT', 'CORRECT', 'ADJACENT'],
  ['INCORRECT', 'ADJACENT', 'CORRECT'],
]
buckets.forEach((pick, row) => buckets.forEach((actual, col) => {
  it('grades ' + pick + ' against ' + actual, () => {
    const grade = gradeBucket(pick, actual)
    expect(grade).toBe(matrix[row]![col])
    const points = bucketPoints(grade, { rewardPoints: predictionRewards.OVER_RUNS_BUCKET, adjacentPoints: adjacentReward })
    expect(points).toBe([[10, 3, 0], [3, 10, 3], [0, 3, 10]][row]![col])
  })
}))
