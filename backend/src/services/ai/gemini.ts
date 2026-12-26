import { GoogleGenAI, type GenerateContentResponse } from '@google/genai'
import { setTimeout as delay } from 'node:timers/promises'
import { aiConfig, requireGeminiApiKey } from '../../config/env.js'

let client: GoogleGenAI | undefined

export type ProviderFailure = 'INVALID_CREDENTIALS' | 'UNSUPPORTED_MODEL' | 'RATE_LIMIT' |
  'PROVIDER' | 'NETWORK' | 'BAD_REQUEST'

function classify(error: unknown): { code: ProviderFailure; retry: boolean } {
  const { status, message, cause } = (error ?? {}) as {
    status?: number; message?: string; cause?: { code?: string }
  }
  if (status === 401 || status === 403 || (status === 400 && /API_KEY_INVALID|API key not valid/i.test(message ?? ''))) {
    return { code: 'INVALID_CREDENTIALS', retry: false }
  }
  if (status === 404 || (status === 400 && /unsupported model|model.*not supported/i.test(message ?? ''))) {
    return { code: 'UNSUPPORTED_MODEL', retry: false }
  }
  if (status === 429) return { code: 'RATE_LIMIT', retry: true }
  if (status && [408, 500, 502, 503, 504].includes(status)) return { code: 'PROVIDER', retry: true }
  if (status && status < 500) return { code: 'BAD_REQUEST', retry: false }
  if (cause?.code && ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET'].includes(cause.code)) {
    return { code: 'NETWORK', retry: true }
  }
  if (error instanceof TypeError && /fetch failed|network/i.test(error.message)) {
    return { code: 'NETWORK', retry: !cause?.code }
  }
  return { code: 'PROVIDER', retry: false }
}

function retryDelay(header: string | null) {
  if (!header) return 0
  if (/^\d+$/.test(header)) return Number(header) * 1000
  return Math.max(0, Date.parse(header) - Date.now()) || 0
}

export interface Generation {
  prompt: string
  systemInstruction?: string
  maxOutputTokens: number
  temperature: number
}

export async function generate(input: Generation, signal: AbortSignal, deadline: number,
  schema: unknown, attempts: number): Promise<GenerateContentResponse | ProviderFailure> {
  client ??= new GoogleGenAI({ apiKey: requireGeminiApiKey(), vertexai: false })
  for (let attempt = 1; ; attempt++) {
    signal.throwIfAborted()
    let retryAfter = 0
    try {
      return await client.models.generateContent({
        model: aiConfig.GEMINI_MODEL,
        contents: input.prompt,
        config: {
          systemInstruction: input.systemInstruction,
          maxOutputTokens: input.maxOutputTokens,
          temperature: input.temperature,
          ...(schema !== undefined && { responseMimeType: 'application/json', responseJsonSchema: schema }),
          abortSignal: signal,
          httpOptions: {
            retryOptions: { attempts: 1 },
            // ApiError contains a status but no headers. Capture per attempt.
            fetch: async (url, init) => {
              const response = await fetch(url, init)
              retryAfter = retryDelay(response.headers.get('retry-after'))
              return response
            },
          },
        },
      })
    } catch (error) {
      signal.throwIfAborted()
      const { code, retry } = classify(error)
      if (!retry || attempt >= attempts) return code
      const backoff = Math.max(retryAfter, 200 * 2 ** (attempt - 1) + Math.random() * 100)
      if (Date.now() + backoff >= deadline) return code
      await delay(backoff, undefined, { signal })
    }
  }
}
