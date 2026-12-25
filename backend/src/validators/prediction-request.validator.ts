import { z } from 'zod'
import { buckets, predictionStatuses } from '../types/prediction.types.js'
import { matchValidators } from './match.validator.js'

const id = matchValidators.objectIdParam.shape.id
export const submission = z.strictObject({
  opportunityId: id,
  selection: z.string().min(1).max(24),
})

export const overSubmission = z.strictObject({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(buckets),
})
export type OverSubmission = z.infer<typeof overSubmission>

const cursor = z.string().max(100).regex(/^[\w-]+$/)
  .transform(value => Buffer.from(value, 'base64url').toString())
  .pipe(z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z,[a-f0-9]{24}$/))
  .transform(value => value.split(','))
  .pipe(z.tuple([z.iso.datetime().transform(value => new Date(value)), id]))

export const historyQuery = z.strictObject({
  matchId: id.optional(),
  predictionType: z.enum(['MATCH_WINNER', 'NEXT_BALL', 'OVER_RUNS_BUCKET']).optional(),
  status: z.enum(predictionStatuses).optional(),
  limit: z.string().regex(/^\d{1,2}$/).transform(Number).pipe(z.number().min(1).max(50)).default(20),
  cursor: cursor.optional(),
})

export type HistoryQuery = z.infer<typeof historyQuery>
export type Submission = z.infer<typeof submission>
