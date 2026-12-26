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

// Invalid optional AI settings must not prevent the cricket server starting.
const aiSchema = z.object({
  AI_ENABLED: z.enum(['true', 'false']).default('false').transform(v => v === 'true'),
  GEMINI_MODEL: z.string().trim().max(80).regex(/^gemini-[a-z0-9.-]+$/).default('gemini-3.1-flash-lite'),
  AI_COMMENTARY_BATCH_MS: z.coerce.number().int().min(250).max(30000).default(6000),
  AI_TIMEOUT_MS: z.coerce.number().int().min(100).max(60000).default(5000),
  AI_MAX_CONCURRENT_REQUESTS: z.coerce.number().int().min(1).max(20).default(3),
})

export function parseAiConfig(source: NodeJS.ProcessEnv) {
  const parsed = aiSchema.safeParse(source)
  if (!parsed.success) {
    return { ...aiSchema.parse({}), error: 'Invalid AI settings: ' +
      parsed.error.issues.map(issue => issue.path[0]).join(', ') }
  }
  const error = parsed.data.AI_ENABLED && !source.GEMINI_API_KEY?.trim()
    ? 'AI_ENABLED requires GEMINI_API_KEY' : undefined
  return { ...parsed.data, error }
}

export const aiConfig = parseAiConfig(process.env)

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

const parsedEnvironment = environmentSchema.superRefine((config, ctx) => {
  if (config.NODE_ENV !== 'production') return
  const origins = config.SOCKET_ALLOWED_ORIGINS?.split(',').map(value => value.trim()) ?? []
  function checkOrigin(value: string, key: string) {
    if (!URL.canParse(value) || !value.startsWith('https://') || new URL(value).origin !== value) {
      ctx.addIssue({ code: 'custom', path: [key], message: 'Expected an HTTPS origin without a path' })
    }
  }
  checkOrigin(config.CLIENT_URL, 'CLIENT_URL')
  for (const origin of origins) checkOrigin(origin, 'SOCKET_ALLOWED_ORIGINS')
}).safeParse(process.env)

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
