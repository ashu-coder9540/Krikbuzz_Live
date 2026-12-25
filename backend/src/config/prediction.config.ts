import type { PredictionType } from '../types/prediction.types.js'

export const predictionIntervalMs = 10_000
export const predictionWindowMs = 7_000
export const scoringVersion = 1
export const adjacentReward = 3
export const bucketVersion = 2
export const predictionRewards = Object.freeze({
  MATCH_WINNER: 100,
  NEXT_BALL: 10,
  OVER_RUNS_BUCKET: 10,
  TOSS_WINNER: 20,
  NEXT_OVER_RUNS: 25,
  WICKET_IN_OVER: 30,
} satisfies Record<PredictionType, number>)

for (const reward of [predictionRewards.MATCH_WINNER, predictionRewards.NEXT_BALL,
  predictionRewards.OVER_RUNS_BUCKET, adjacentReward]) {
  if (!Number.isSafeInteger(reward) || reward <= 0) {
    throw new Error('Active prediction rewards must be positive integers')
  }
}
