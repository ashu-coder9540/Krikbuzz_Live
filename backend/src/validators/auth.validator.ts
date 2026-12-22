import { z } from 'zod'

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must not exceed 72 bytes')
  .refine(
    (password) => new TextEncoder().encode(password).byteLength <= 72,
    'Password must not exceed 72 bytes',
  )

const registrationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(100, 'Name must not exceed 100 characters'),
    email: z.string().trim().toLowerCase().email('A valid email is required'),
    password: passwordSchema,
  })
  .strict()

const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('A valid email is required'),
    password: z.string().min(1, 'Password is required').max(72, 'Invalid password'),
  })
  .strict()

export type RegistrationInput = z.infer<typeof registrationSchema>
export type LoginInput = z.infer<typeof loginSchema>

export const authValidators = {
  register: registrationSchema,
  login: loginSchema,
}
