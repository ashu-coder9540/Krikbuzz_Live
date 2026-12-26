import 'dotenv/config'
import { aiConfig } from '../config/env.js'
import { generateText } from '../services/ai/ai.service.js'

const result = await generateText({
  feature: 'smoke', prompt: 'Reply with the single word READY.', temperature: 0, maxOutputTokens: 64,
})
if (result.ok && result.value === 'READY') {
  console.info('READY')
} else {
  console.error('Gemini smoke check failed', aiConfig.error ?? (result.ok ? 'Unexpected response' : result.error))
  process.exitCode = 1
}
