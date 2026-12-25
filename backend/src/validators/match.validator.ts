import mongoose from 'mongoose'
import { z } from 'zod'

const objectIdSchema = z.string().toLowerCase().refine(
  (value) => mongoose.Types.ObjectId.isValid(value),
  'A valid MongoDB ObjectId is required',
)

const playingXISchema = z
  .array(objectIdSchema)
  .length(11, 'A playing XI must contain exactly 11 players')
  .refine(
    (values) => new Set(values).size === values.length,
    'A playing XI cannot contain duplicate players',
  )

export const matchValidators = {
  objectIdParam: z.object({ id: objectIdSchema }).strict(),
  create: z
    .object({
      title: z.string().trim().min(3).max(150),
      teamAId: objectIdSchema,
      teamBId: objectIdSchema,
      teamAPlayingXI: playingXISchema,
      teamBPlayingXI: playingXISchema,
      format: z.literal('T20'),
      venue: z.string().trim().min(1).max(150),
      scheduledAt: z.string().datetime({ offset: true }),
      simulationEnabled: z.boolean().default(true),
      toss: z
        .object({
          tossWinnerId: objectIdSchema,
          tossDecision: z.enum(['bat', 'bowl']),
        })
        .optional(),
    })
    .strict()
    .refine(
      (body) => body.teamAId !== body.teamBId,
      'Team A and Team B must be different',
    )
    .refine(
      (body) =>
        body.toss?.tossWinnerId === undefined ||
        body.toss.tossWinnerId === body.teamAId ||
        body.toss.tossWinnerId === body.teamBId,
      'Toss winner must be one of the match teams',
    ),
  listQuery: z
    .object({
      status: z
        .enum(['scheduled', 'live', 'paused', 'innings_break', 'completed', 'cancelled'])
        .optional(),
      teamId: objectIdSchema.optional(),
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      sort: z.enum(['scheduledAt', '-scheduledAt']).default('-scheduledAt'),
    })
    .strict(),
  eventQuery: z
    .object({
      inningsNumber: z.coerce.number().int().min(1).max(2).optional(),
      afterSequence: z.coerce.number().int().min(0).default(0),
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    })
    .strict(),
  commentaryQuery: z
    .object({
      inningsNumber: z.coerce.number().int().min(1).max(2).optional(),
      afterSequence: z.coerce.number().int().min(0).default(0),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    })
    .strict(),
}
