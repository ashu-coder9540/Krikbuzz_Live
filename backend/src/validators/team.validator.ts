import { z } from 'zod'
import mongoose from 'mongoose'

const objectIdSchema = z.string().refine(
  (value) => mongoose.Types.ObjectId.isValid(value),
  'A valid MongoDB ObjectId is required',
)

export const teamValidators = {
  objectIdParam: z.object({ id: objectIdSchema }).strict(),
  paginationQuery: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    })
    .strict(),
}
