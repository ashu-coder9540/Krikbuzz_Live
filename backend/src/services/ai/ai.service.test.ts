import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { aiConfig, env, parseAiConfig } from '../../config/env.js'
import { failurePolicies, generateStructured, generateText } from './ai.service.js'

const sdk = vi.hoisted(() => ({ generate: vi.fn(), initialized: vi.fn() }))
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    constructor() { sdk.initialized() }
    models = { generateContent: sdk.generate }
  },
}))

const defaults = { ...aiConfig }
const original = env.GEMINI_API_KEY
const secret = 'test-secret-sentinel'
const input = { feature: 'ask', prompt: 'private question' } as const
const answer = (text: string, finishReason = 'STOP') => ({
  candidates: [{ finishReason, content: { parts: [{ text }] } }],
  usageMetadata: { totalTokenCount: 12 },
})

beforeEach(() => {
  env.GEMINI_API_KEY = secret
  Object.assign(aiConfig, parseAiConfig({ AI_ENABLED: 'true', GEMINI_API_KEY: secret }))
  sdk.generate.mockReset()
  vi.spyOn(console, 'info').mockImplementation(() => {})
})

afterEach(() => {
  env.GEMINI_API_KEY = original
  Object.assign(aiConfig, defaults)
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('parses booleans and bounded configuration without disclosing values', () => {
  expect(parseAiConfig({ AI_ENABLED: 'false' })).toMatchObject({ AI_ENABLED: false, error: undefined })
  expect(parseAiConfig({ AI_ENABLED: 'true', GEMINI_API_KEY: secret, AI_TIMEOUT_MS: '800' }))
    .toMatchObject({ AI_ENABLED: true, AI_TIMEOUT_MS: 800, AI_MAX_CONCURRENT_REQUESTS: 3 })
  const bad = parseAiConfig({ GEMINI_MODEL: secret, AI_MAX_CONCURRENT_REQUESTS: '0', AI_TIMEOUT_MS: 'NaN' })
  expect(bad.error).toContain('AI_MAX_CONCURRENT_REQUESTS')
  expect(JSON.stringify(bad)).not.toContain(secret)
})

it('fails locally when disabled or credentials are absent', async () => {
  Object.assign(aiConfig, parseAiConfig({}))
  expect(await generateText(input)).toEqual({ ok: false, error: 'DISABLED' })
  Object.assign(aiConfig, parseAiConfig({ AI_ENABLED: 'true', GEMINI_API_KEY: ' ' }))
  expect(await generateText(input)).toEqual({ ok: false, error: 'CONFIGURATION' })
  expect(sdk.generate).not.toHaveBeenCalled()
})

it('uses one client, separates instructions and logs only safe metadata', async () => {
  sdk.generate.mockResolvedValue(answer('private response'))
  const req = { ...input, systemInstruction: 'private system', maxOutputTokens: 80 }
  expect(await generateText(req)).toEqual({ ok: true, value: 'private response' })
  await generateText(req)
  expect(sdk.initialized).toHaveBeenCalledTimes(1)
  expect(sdk.generate.mock.calls[0]![0].config).toMatchObject({
    systemInstruction: expect.stringContaining(req.systemInstruction), maxOutputTokens: 80,
  })
  expect(console.info).toHaveBeenCalledWith('AI request', expect.objectContaining({
    tokens: 12, success: true, feature: 'ask', durationMs: expect.any(Number),
  }))
  expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toMatch(/private|test-secret-sentinel/)
})

it('requires valid JSON and a matching Zod schema', async () => {
  const schema = z.strictObject({ runs: z.number().int().nonnegative() })
  sdk.generate.mockResolvedValueOnce(answer('{"runs":2}'))
  expect(await generateStructured(input, schema)).toEqual({ ok: true, value: { runs: 2 } })
  expect(sdk.generate.mock.calls[0]![0].config.responseMimeType).toBe('application/json')
  for (const invalid of ['not json', '{"runs":-1}', '{"runs":2,"extra":true}']) {
    sdk.generate.mockResolvedValueOnce(answer(invalid))
    expect(await generateStructured(input, schema)).toEqual({ ok: false, error: 'INVALID_RESPONSE' })
  }
})

it('limits input, output and rejects unsafe or truncated results', async () => {
  expect(await generateText({ ...input, prompt: 'x'.repeat(12001) })).toMatchObject({ error: 'INVALID_INPUT' })
  expect(sdk.generate).not.toHaveBeenCalled()
  for (const [response, error] of [
    [answer(' '), 'EMPTY'], [answer('secret', 'SAFETY'), 'BLOCKED'],
    [{ promptFeedback: { blockReason: 'SAFETY' } }, 'BLOCKED'],
    [answer('x'.repeat(16001)), 'INVALID_RESPONSE'], [answer('partial', 'MAX_TOKENS'), 'INVALID_RESPONSE'],
  ]) {
    sdk.generate.mockResolvedValueOnce(response)
    expect(await generateText(input)).toEqual({ ok: false, error })
  }
})

it.each([[400, 'INVALID_CREDENTIALS'], [403, 'INVALID_CREDENTIALS'], [404, 'UNSUPPORTED_MODEL'],
  [422, 'BAD_REQUEST']] as const)('sanitizes permanent HTTP %s failures without retries', async (status, error) => {
  sdk.generate.mockRejectedValue({ status, message: 'API_KEY_INVALID ' + secret })
  expect(await generateText(input)).toEqual({ ok: false, error })
  expect(sdk.generate).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(secret)
})

it.each([[429, 'RATE_LIMIT'], [503, 'PROVIDER']] as const)('bounds retries for HTTP %s', async (status, error) => {
  vi.useFakeTimers()
  sdk.generate.mockRejectedValue({ status })
  const result = generateText(input)
  await vi.advanceTimersByTimeAsync(1000)
  expect(await result).toEqual({ ok: false, error })
  expect(sdk.generate).toHaveBeenCalledTimes(3)
})

it('never retries the developer smoke request', async () => {
  sdk.generate.mockRejectedValue({ status: 503 })
  expect(await generateText({ ...input, feature: 'smoke' })).toMatchObject({ error: 'PROVIDER' })
  expect(sdk.generate).toHaveBeenCalledTimes(1)
})

it('retries a transient network error and recovers', async () => {
  vi.useFakeTimers()
  sdk.generate.mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(answer('ok'))
  const result = generateText(input)
  await vi.advanceTimersByTimeAsync(350)
  expect(await result).toEqual({ ok: true, value: 'ok' })
  expect(sdk.generate).toHaveBeenCalledTimes(2)
})

it('respects Retry-After when it exceeds the overall deadline', async () => {
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, {
    status: 429, headers: { 'retry-after': '60' },
  }))
  sdk.generate.mockImplementation(async ({ config }) => {
    const response = await config.httpOptions.fetch('https://mock.invalid')
    throw { status: response.status }
  })
  expect(await generateText(input)).toMatchObject({ error: 'RATE_LIMIT' })
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('times out a stalled provider and queued requests, then releases the slot', async () => {
  vi.useFakeTimers()
  aiConfig.AI_MAX_CONCURRENT_REQUESTS = 1
  let finish!: () => void
  sdk.generate.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(answer('late')) }))
  const requests = [generateText(input), generateText(input)]
  await vi.advanceTimersByTimeAsync(5001)
  for (const res of await Promise.all(requests)) expect(res).toEqual({ ok: false, error: 'TIMEOUT' })
  expect(sdk.generate).toHaveBeenCalledTimes(1)
  expect(sdk.generate.mock.calls[0]![0].config.abortSignal.aborted).toBe(true)
  finish()
  await vi.advanceTimersByTimeAsync(1)
})

it('bounds active and pending requests and cancels queued work', async () => {
  let finish!: () => void
  const gate = new Promise<void>(resolve => { finish = resolve })
  sdk.generate.mockImplementation(async () => { await gate; return answer('ok') })
  const controller = new AbortController()
  const requests = Array.from({ length: 22 }, () => generateText(input))
  const queued = generateText({ ...input, signal: controller.signal })
  expect(await generateText(input)).toMatchObject({ error: 'BUSY' })
  expect(sdk.generate).toHaveBeenCalledTimes(3)
  controller.abort()
  expect(await queued).toMatchObject({ error: 'CANCELLED' })
  finish()
  expect((await Promise.all(requests)).every(res => res.ok)).toBe(true)
  expect(sdk.generate).toHaveBeenCalledTimes(22)
})

it('defines fail-closed moderation separately from factual fallbacks', () => {
  expect(failurePolicies.moderation).toBe('BLOCK_PUBLICATION')
  expect(failurePolicies.ask).toBe('VERIFIED_DATA_OR_UNAVAILABLE')
  expect(failurePolicies.commentary).toBe('DETERMINISTIC_BALL_TEXT')
})
