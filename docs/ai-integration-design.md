# Shared Gemini service

Revised Step 5 provides backend infrastructure only. No public generation
endpoint, ball consumer, chat route or question-answering UI is enabled.

## Developer setup

Use Node 22 or newer and run `npm ci` in backend. The project uses the
[official Google Gen AI SDK](https://ai.google.dev/gemini-api/docs/libraries).
Create a [Gemini API key](https://aistudio.google.com/apikey) for the project.
Keep it in the ignored backend/.env locally or a deployment secret store.
Never use a VITE variable. Keep the normal backend environment settings
including MONGODB_URI and JWT_SECRET. The smoke script validates those
settings but does not open a database connection.

| Setting | Default | Behavior |
| --- | --- | --- |
| AI_ENABLED | false | Explicit true enables generation |
| GEMINI_API_KEY | unset | Required only for enabled AI |
| GEMINI_MODEL | gemini-3.1-flash-lite | Configurable Gemini model ID |
| AI_TIMEOUT_MS | 5000 | 100 to 60000 ms including waiting and retries |
| AI_MAX_CONCURRENT_REQUESTS | 3 | 1 to 20 in-flight jobs per process |

Restart after configuration changes. Missing credentials or invalid AI
settings disable generation with a sanitized configuration warning.
The server can continue serving cricket. Model availability and provider
credentials are checked on demand. No startup request consumes quota.

For one live test, set AI_ENABLED=true, configure the key and run from backend:

```sh
npm run ai:smoke
```

The script sends one fixed request with no retries. It requires exactly
READY after trimming, otherwise exits with a nonzero status and a safe
category. Check model availability on UNSUPPORTED_MODEL and project
access on INVALID_CREDENTIALS. Never paste API keys into issue reports.

## Call boundary

Import generateText or generateStructured from
[ai.service.ts](../backend/src/services/ai/ai.service.ts). Pass a feature
(commentary, ask or moderation), prompt and optionally systemInstruction,
maxOutputTokens, temperature and an AbortSignal. Structured calls also
take a server-defined Zod schema. Use strict objects with bounded fields
that can be converted to JSON Schema. The SDK receives the schema and
the application parses and validates returned JSON independently.

The result is a discriminated union of `{ ok: true, value }` and
`{ ok: false, error }`. Callers must handle failures before reading value.
Use application-owned system instructions. Send untrusted user text only
as content. Prompt length is capped at 12000 characters, caller instructions
at 2000, generated text at 16000 and output tokens at 2048 (default 512).
No tools execute model instructions. Treat validated output as untrusted
data. Schema compliance cannot prove factual accuracy. Verify numbers
against backend calculations and reject unsupported claims.

The lazy [client](../backend/src/services/ai/gemini.ts) is shared in one
process. A FIFO queue accepts 20 waiting requests and rejects further
work with BUSY. A cancelled or expired waiter leaves the queue immediately.
Active work retains its slot until the underlying operation settles.
Aborting a local request cannot guarantee cancellation of remote billing.

SDK retries are disabled. The service allows two retries on transient
network failures, 408, 429, 500, 502, 503 or 504. Delays start at 200 and
400 ms with up to 100 ms jitter. A longer Retry-After (seconds or HTTP
date) takes precedence. If it would exceed the deadline, return the failure.
Do not retry blocked, empty, truncated or invalid output, unsupported
models or credential errors. Quota depends on project, model and tier.
Local concurrency limits do not enforce account-wide token or daily quotas.
Logs include feature, model, elapsed milliseconds, success, category and
total tokens when supplied. Prompts, generated content, credentials and
provider exceptions stay out of application logs.

## Feature policies for later steps

The simulator, transaction callbacks, settlement worker and both socket
broadcasters do not invoke or await AI. Future features must preserve this
boundary. Reuse committed event IDs and sequence numbers for correlation.

| Feature | Required behavior on failure |
| --- | --- |
| M6(a) commentary | Keep factual simulator commentary for the committed delivery. Never hold a frame waiting for prose. |
| M6(b) Ask the Match | Answer only from verified stored facts or explicitly report unavailable. Refuse unsupported statistics. |
| M5 moderation | Block publication if screening fails. Confirmed abuse must return HTTP 422. |
| G2 innings summary | Optional future feature. |

These are policies for future consumers. Enabling the shared service does
not activate those features.

## Verification

Use the [isolated backend test configuration](../README.md#isolated-test-setup).
Run `npx --no-install vitest run src/services/ai/ai.service.test.ts` for the
mocked suite. Run `npm test`, `npm run typecheck`, `npm run build` and
`npm run test:ws-load` separately. Automated tests require no live AI calls.

- 17 mocked AI tests passed. The full suite passed 257 tests including a
  stalled and failed provider during committed native ball delivery.
- The separate local 50-client test passed with 500/500 frames, 30 replayed,
  zero missing or duplicate frames, maximum post-commit latency 9.96 ms
  and longest delivery interval 2522.66 ms. This was a loopback regression,
  not a production latency or sustained Gemini throughput measurement.
- Typecheck, production build and changed-file ESLint passed. There is no
  backend lint script. The check used the existing frontend ESLint config.
- The live probe rejected the previous 2.5 Flash-Lite selection. A single
  request with gemini-3.1-flash-lite returned READY. Availability can vary
  by project and over time.
