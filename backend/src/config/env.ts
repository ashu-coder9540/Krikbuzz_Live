import { predictionIntervalMs } from './prediction.config.js'
import { z } from 'zod'

const defaultAuthRateLimitMax =
  process.env.NODE_ENV === 'production' ? 10 : 100

const optionalApiKey = z.preprocess(
  (value: unknown) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().trim().min(1, 'Must not be empty').optional(),
)

const mongoUriSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (value) => value.startsWith('mongodb://') || value.startsWith('mongodb+srv://'),
    'Must be a MongoDB URI',
  )

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: mongoUriSchema,
  MONGODB_TEST_URI: mongoUriSchema.optional(),
  JWT_SECRET: z
    .string()
    .trim()
    .min(32, 'Must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().trim().min(1).default('1d'),
  CLIENT_URL: z.string().trim().url().default('http://localhost:5173'),
  GEMINI_API_KEY: optionalApiKey,
  DEMO_SIMULATION_INTERVAL_MS: z.coerce.number().int().min(500).max(2500).default(2500),
  SIMULATION_INTERVAL_MS: z.coerce.number().int().positive().default(predictionIntervalMs),
  INNINGS_BREAK_MS: z.coerce.number().int().positive().default(10_000),
  API_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: z.coerce
    .number()
    .int()
    .positive()
    .default(defaultAuthRateLimitMax),
  SOCKET_ALLOWED_ORIGINS: optionalApiKey,
  SOCKET_MAX_CONNECTIONS: z.coerce
    .number()
    .int()
    .positive()
    .default(1_000),
  SOCKET_PING_INTERVAL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(25_000),
  SOCKET_PING_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(20_000),
  SOCKET_MATCH_SUBSCRIPTION_LIMIT: z.coerce
    .number()
    .int()
    .positive()
    .default(10),
  SOCKET_MATCH_EVENT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(10_000),
  SOCKET_MATCH_EVENT_MAX: z.coerce
    .number()
    .int()
    .positive()
    .default(30),
  ADMIN_NAME: z.string().trim().min(2).optional(),
  ADMIN_EMAIL: z.string().trim().email().optional(),
  ADMIN_PASSWORD: z.string().optional(),
})

const parsedEnvironment = environmentSchema.safeParse(process.env)

if (!parsedEnvironment.success) {
  const invalidVariables = [
    ...new Set(parsedEnvironment.error.issues.map((issue) => String(issue.path[0]))),
  ]
  throw new Error(`Invalid environment configuration: ${invalidVariables.join(', ')}`)
}

export const env = parsedEnvironment.data

export function requireJwtSecret(): string {
  if (!env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required to enable authentication')
  }

  return env.JWT_SECRET
}

export function requireGeminiApiKey(): string {
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is required to enable AI features')
  }

  return env.GEMINI_API_KEY
}
