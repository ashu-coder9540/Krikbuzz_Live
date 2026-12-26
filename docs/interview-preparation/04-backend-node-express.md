# Node.js and Express

[Study plan](00-study-roadmap.md) · [Next chapter](05-authentication-security.md) · 10 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## 04.01 · What happens before the first HTTP request?

**Difficulty** — Beginner

**Interview Answer**

Startup connects MongoDB, initializes essential indexes and starts or recovers the demo. Only after that does it attach the protocols, start workers and listen on the configured port. For a new database that means public traffic cannot reach the server while the application is still preparing critical indexes and recovering its first match.

**Hinglish Explanation**

Server traffic lene se pehle database ready karta hai.

**Actual Project Implementation**

In `startServer` — Trace an index initialization failure before listen.

**Source Code Reference** — [`backend/src/server.ts:118–119`](../../backend/src/server.ts#L118-L119) · `startServer`

**Code Snippet**

```ts
    await demoScheduler.start()
  } catch (error) {
```

**Why This Approach**

Early failure avoids taking predictions before uniqueness constraints are ready.

**Follow-up Questions**

- **Why does Express middleware order matter?** Requests traverse matching layers in registration order. Helmet and CORS precede the bounded JSON parser. The API limiter precedes routers and the final handlers process unmatched requests and errors.
- **How do route schemas reach controllers?** A reusable middleware accepts schemas for the relevant request sections. Validated values are made available to handlers. For instance leaderboard paging reads validated parameters rather than interpreting arbitrary query objects.

**Common Mistake** — Assuming listen happens first.

## 04.02 · Why does Express middleware order matter?

**Difficulty** — Beginner

**Interview Answer**

Requests traverse matching layers in registration order. Helmet and CORS precede the bounded JSON parser. The API limiter precedes routers and the final handlers process unmatched requests and errors. For instance, the API rate limiter covers the authentication router as well as match reads, while specialized middleware narrows access further.

**Hinglish Explanation**

Middleware ki placement se request ka raasta badalta hai.

**Actual Project Implementation**

In `app` — Send an oversized JSON body to an isolated test app.

**Source Code Reference** — [`backend/src/app.ts:37`](../../backend/src/app.ts#L37-L37) · `app`

**Code Snippet**

```ts
app.use(express.json({ limit: '1mb' }))
```

**Why This Approach**

Moving the catch-all above routers would hide valid endpoints.

**Follow-up Questions**

- **How do route schemas reach controllers?** A reusable middleware accepts schemas for the relevant request sections. Validated values are made available to handlers. For instance leaderboard paging reads validated parameters rather than interpreting arbitrary query objects.
- **What happens before the first HTTP request?** Startup connects MongoDB, initializes essential indexes and starts or recovers the demo. Only after that does it attach the protocols, start workers and listen on the configured port.

**Common Mistake** — Putting the fallback first.

## 04.03 · How do route schemas reach controllers?

**Difficulty** — Beginner

**Interview Answer**

A reusable middleware accepts schemas for the relevant request sections. Validated values are made available to handlers. For instance leaderboard paging reads validated parameters rather than interpreting arbitrary query objects. For a pick, a well-formed over number can still refer to a closed opportunity. The service must make that decision using current database state.

**Hinglish Explanation**

Shape route check karta hai, match available hai ya nahi service dekhti hai.

**Actual Project Implementation**

In `validateRequest` — Trace a string page number through validation.

**Source Code Reference** — [`backend/src/middleware/validateRequest.middleware.ts:7–8`](../../backend/src/middleware/validateRequest.middleware.ts#L7-L8) · `validateRequest`

**Code Snippet**

```ts
export function validateRequest(schemas: RequestSchemas): RequestHandler {
  return (request, response, next) => {
```

**Why This Approach**

Parsing at the edge keeps business functions focused on domain checks.

**Follow-up Questions**

- **Why can two registration paths return different JSON?** The controller adapts the representation while sharing the registration service. The competition signup path exposes token and user directly. The original registration path wraps the service result in data. Login maps accessToken to token.
- **Why does Express middleware order matter?** Requests traverse matching layers in registration order. Helmet and CORS precede the bounded JSON parser. The API limiter precedes routers and the final handlers process unmatched requests and errors.

**Common Mistake** — Assuming a valid ID proves existence.

## 04.04 · Why can two registration paths return different JSON?

**Difficulty** — Beginner

**Interview Answer**

The controller adapts the representation while sharing the registration service. The competition signup path exposes token and user directly. The original registration path wraps the service result in data. Login maps accessToken to token. In a contract test I would verify the actual top-level keys. A successful HTTP status alone would miss a client-breaking response change.

**Hinglish Explanation**

Same service ke response ka outer format alag hai.

**Actual Project Implementation**

In `register` — Compare the two registration response envelopes.

**Source Code Reference** — [`backend/src/controllers/auth.controller.ts:18–19`](../../backend/src/controllers/auth.controller.ts#L18-L19) · `register`

**Code Snippet**

```ts
  if (request.path === '/signup') {
    response.status(201).json({ token: result.accessToken, user: result.user })
```

**Why This Approach**

Both clients can keep their contracts without two password implementations.

**Follow-up Questions**

- **How should a duplicate key reach the browser?** A database uniqueness failure is an expected domain conflict in some flows. The central handler recognizes duplicate keys. Prediction admission can translate those failures closer to the operation so a client receives a conflict.
- **How do route schemas reach controllers?** A reusable middleware accepts schemas for the relevant request sections. Validated values are made available to handlers. For instance leaderboard paging reads validated parameters rather than interpreting arbitrary query objects.

**Common Mistake** — Reading data.token on every route.

## 04.05 · How should a duplicate key reach the browser?

**Difficulty** — Intermediate

**Interview Answer**

A database uniqueness failure is an expected domain conflict in some flows. The central handler recognizes duplicate keys. Prediction admission can translate those failures closer to the operation so a client receives a conflict. For example, a second pick should provide an actionable conflict response. A database outage should be diagnosed separately instead of asking the fan to change their selection.

**Hinglish Explanation**

Duplicate ko samjho, raw database error mat dikhao.

**Actual Project Implementation**

In `errorMiddleware` — Check the response excludes driver internals.

**Source Code Reference** — [`backend/src/middleware/error.middleware.ts:87–88`](../../backend/src/middleware/error.middleware.ts#L87-L88) · `errorMiddleware`

**Code Snippet**

```ts
  if (isDuplicateKeyError(error)) {
    response.status(409).json({
```

**Why This Approach**

A controlled error keeps database details private and lets the client refresh state.

**Follow-up Questions**

- **How do rate limits compose?** A general API budget applies before narrower route limits. Auth routes create specialized limiters and Ask has a separate per-minute cap. Chat also checks the authenticated fan. A request must pass every relevant layer.
- **Why can two registration paths return different JSON?** The controller adapts the representation while sharing the registration service. The competition signup path exposes token and user directly. The original registration path wraps the service result in data. Login maps accessToken to token.

**Common Mistake** — Mapping every storage error to a duplicate.

## 04.06 · How do rate limits compose?

**Difficulty** — Intermediate

**Interview Answer**

A general API budget applies before narrower route limits. Auth routes create specialized limiters and Ask has a separate per-minute cap. Chat also checks the authenticated fan. A request must pass every relevant layer. A fan can have remaining capacity on their own chat allowance but still encounter a broader API limit while sharing a network.

**Hinglish Explanation**

Global limit ke baad feature ki apni limit bhi lagti hai.

**Actual Project Implementation**

In `app` — Identify which limiter can reject before the controller.

**Source Code Reference** — [`backend/src/app.ts:57–58`](../../backend/src/app.ts#L57-L58) · `app`

**Code Snippet**

```ts
app.use('/api', apiRateLimiter)
app.use('/api', healthRouter)
```

**Why This Approach**

Different keys protect shared capacity and expensive operations independently.

**Follow-up Questions**

- **How does configuration fail safely?** Zod validates environment fields at module load and rejects invalid required settings. Production origins must be HTTPS origins. AI settings have separate parsing so optional provider errors can leave the cricket server running.
- **How should a duplicate key reach the browser?** A database uniqueness failure is an expected domain conflict in some flows. The central handler recognizes duplicate keys. Prediction admission can translate those failures closer to the operation so a client receives a conflict.

**Common Mistake** — Describing every limit as per user.

## 04.07 · How does configuration fail safely?

**Difficulty** — Intermediate

**Interview Answer**

Zod validates environment fields at module load and rejects invalid required settings. Production origins must be HTTPS origins. AI settings have separate parsing so optional provider errors can leave the cricket server running. An invalid browser origin should stop an unsafe production startup. A missing optional provider configuration should be visible through a safe operational warning.

**Hinglish Explanation**

Database zaroori hai, AI ke bina fallback chal sakta hai.

**Actual Project Implementation**

In `parsedEnvironment` — Compare an absent AI key with a missing database URI.

**Source Code Reference** — [`backend/src/config/env.ts:111–113`](../../backend/src/config/env.ts#L111-L113) · `parsedEnvironment`

**Code Snippet**

```ts
const parsedEnvironment = environmentSchema.superRefine((config, ctx) => {
  if (config.NODE_ENV !== 'production') return
  const origins = config.SOCKET_ALLOWED_ORIGINS?.split(',').map(value => value.trim()) ?? []
```

**Why This Approach**

Distinguishing essential infrastructure from enhancements improves availability.

**Follow-up Questions**

- **How can Node run settlement without delaying a delivery?** The publisher signals work and returns without awaiting every prediction. A background worker drains scheduled reconciliation and recovers failures on subsequent passes. Its asynchronous database operations still share resources with scoring.
- **How do rate limits compose?** A general API budget applies before narrower route limits. Auth routes create specialized limiters and Ask has a separate per-minute cap. Chat also checks the authenticated fan. A request must pass every relevant layer.

**Common Mistake** — Printing the environment on failure.

## 04.08 · How can Node run settlement without delaying a delivery?

**Difficulty** — Intermediate

**Interview Answer**

The publisher signals work and returns without awaiting every prediction. A background worker drains scheduled reconciliation and recovers failures on subsequent passes. Its asynchronous database operations still share resources with scoring. For example, the scorer should never wait for all fans in a popular over to be graded before taking the next simulation step.

**Hinglish Explanation**

Signal dena aur kaam khatam hona alag hai.

**Actual Project Implementation**

In `SettlementWorker.drain` — Check a missed signal against the next scheduled sweep.

**Source Code Reference** — [`backend/src/services/settlement-worker.ts:44–45`](../../backend/src/services/settlement-worker.ts#L44-L45) · `SettlementWorker.drain`

**Code Snippet**

```ts
  private async drain() {
    while (this.sweepDue || this.signals.size) {
```

**Why This Approach**

This reduces direct coupling but needs backlog monitoring.

**Follow-up Questions**

- **Why disconnect MongoDB near the end?** In-flight simulation and worker operations can still require database access. SIGINT and SIGTERM share a guarded cleanup path. Schedulers stop, workers finish, sockets and HTTP close and then Mongoose disconnects.
- **How does configuration fail safely?** Zod validates environment fields at module load and rejects invalid required settings. Production origins must be HTTPS origins. AI settings have separate parsing so optional provider errors can leave the cricket server running.

**Common Mistake** — Assuming async creates a dedicated CPU thread.

## 04.09 · Why disconnect MongoDB near the end?

**Difficulty** — Intermediate

**Interview Answer**

In-flight simulation and worker operations can still require database access. SIGINT and SIGTERM share a guarded cleanup path. Schedulers stop, workers finish, sockets and HTTP close and then Mongoose disconnects. I would test the handler with a delivery already in progress and confirm that no new timer is armed after cleanup starts.

**Hinglish Explanation**

Last write finish karne se pehle DB band mat karo.

**Actual Project Implementation**

In `shutdown` — Send the shutdown signal twice in a fixture.

**Source Code Reference** — [`backend/src/server.ts:80–81`](../../backend/src/server.ts#L80-L81) · `shutdown`

**Code Snippet**

```ts
    await mongoose.disconnect()
    console.info('MongoDB connection closed')
```

**Why This Approach**

A platform must allow sufficient drain time for these awaits to complete.

**Follow-up Questions**

- **What does a green health endpoint prove?** The minimal health route proves the application can answer an HTTP request. The separate details handler inspects Mongoose connection state. Neither check establishes that the demo cursor has recently advanced.
- **How can Node run settlement without delaying a delivery?** The publisher signals work and returns without awaiting every prediction. A background worker drains scheduled reconciliation and recovers failures on subsequent passes. Its asynchronous database operations still share resources with scoring.

**Common Mistake** — Assuming SIGKILL performs cleanup.

## 04.10 · What does a green health endpoint prove?

**Difficulty** — Intermediate

**Interview Answer**

The minimal health route proves the application can answer an HTTP request. The separate details handler inspects Mongoose connection state. Neither check establishes that the demo cursor has recently advanced. If a viewer reports a frozen scoreboard, I would inspect the recent delivery cursor even when the platform continues to mark the process healthy.

**Hinglish Explanation**

HTTP green hai toh bhi ball ruk sakti hai.

**Actual Project Implementation**

In `healthRouter` — Compare health with database details during a simulated outage.

**Source Code Reference** — [`backend/src/routes/health.routes.ts:6–7`](../../backend/src/routes/health.routes.ts#L6-L7) · `healthRouter`

**Code Snippet**

```ts
healthRouter.get('/health', (_req, res) => { res.json({ status: 'ok' }) })
healthRouter.get('/health/details', getHealth)
```

**Why This Approach**

I would monitor cursor age independently to catch a stalled scheduler.

**Follow-up Questions**

- **What happens before the first HTTP request?** Startup connects MongoDB, initializes essential indexes and starts or recovers the demo. Only after that does it attach the protocols, start workers and listen on the configured port.
- **Why disconnect MongoDB near the end?** In-flight simulation and worker operations can still require database access. SIGINT and SIGTERM share a guarded cleanup path. Schedulers stop, workers finish, sockets and HTTP close and then Mongoose disconnects.

**Common Mistake** — Using health as a live-score SLA.
