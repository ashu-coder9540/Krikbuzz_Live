# System architecture and design

[Study plan](00-study-roadmap.md) · [Next chapter](03-frontend-react-typescript.md) · 10 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## Whiteboard data flow

```mermaid
flowchart LR
  UI[React + Vite] -->|REST| API[Express]
  API -->|validated fan pick| Gate[Opportunity admission]
  Gate --> DB[(MongoDB replica set)]
  Sim[Demo timer] --> Lock[Close target windows]
  Lock --> Draw[Generate event]
  Draw --> Tx[Apply score and commit]
  Tx --> DB
  Tx -->|only after commit| Pub[In-process publisher]
  Pub --> IO[Socket.IO]
  IO --> UI
  Pub --> WS[Native stream]
  DB -->|replay| WS
  WS --> Client[Raw WebSocket viewer]
  Pub --> Worker[Settlement]
  Worker -->|grade and ledger| DB
  Worker -->|private results and rank invalidation| IO
  Pub --> Batch[Commentary worker]
  Batch --> AI[Shared Gemini service]
  AI -->|validated line or factual fallback| Batch
  Batch --> DB
  Batch --> IO
  API --> Ask[Ask or chat]
  Ask --> AI
  Ask -->|facts or approved messages| DB
```

Explain the arrows in three passes. First isolate writes that require a transaction. Then identify what can be reconstructed after a restart. Finally circle every path that can wait for Gemini. The scoring transaction is outside that circle. See the [entity diagram](../../ARCHITECTURE.md#data-ownership).

## 02.01 · Draw the current deployment.

**Difficulty** — Beginner

**Interview Answer**

Vercel serves a React bundle and Railway runs a single Express process backed by a MongoDB replica set. One HTTP server supports REST, Socket.IO and a native upgrade handler. Gemini requests originate from the backend. A user loads static assets from one origin and then talks directly to the API origin for match data. There is no need to proxy live traffic through the SPA host.

**Hinglish Explanation**

Frontend static hai, backend par teen communication paths hain.

**Actual Project Implementation**

In `startServer` — Draw the three entry points before drawing Gemini.

**Source Code Reference** — [`backend/src/server.ts:124–126`](../../backend/src/server.ts#L124-L126) · `startServer`

**Code Snippet**

```ts
  httpServer = createServer(app)
  initializeSocketServer(httpServer)
  nativeStream.attach(httpServer)
```

**Why This Approach**

A single process makes local fan-out simple but also couples simulation availability to API restarts.

**Follow-up Questions**

- **Trace an Ask request.** A public POST enters the shared API middleware and then the match engagement router. A route limiter and strict question schema run before match selection. The assistant computes a supported answer and the route returns an answer field.
- **Why separate the simulator and persistence service?** The simulator decides what delivery to attempt and persistence decides whether that state change can commit. The simulator prepares a live match and generates an event. Persistence checks the sequence and version before saving. A null result stops publication.

**Common Mistake** — Drawing separate deployed microservices.

## 02.02 · Trace an Ask request.

**Difficulty** — Beginner

**Interview Answer**

A public POST enters the shared API middleware and then the match engagement router. A route limiter and strict question schema run before match selection. The assistant computes a supported answer and the route returns an answer field. For a weather question the intent check can return an unavailable response without spending model quota. A supported score question follows the stored-data path.

**Hinglish Explanation**

Question pehle validate hota hai phir actual match resolve hota hai.

**Actual Project Implementation**

In `router` — Ask rejects a blank question before any model call.

**Source Code Reference** — [`backend/src/routes/engagement.routes.ts:30–33`](../../backend/src/routes/engagement.routes.ts#L30-L33) · `router`

**Code Snippet**

```ts
router.post('/:id/ask', askLimit,
  validateRequest({ body: z.strictObject({ question: z.string().trim().min(1).max(240) }) }),
  select, async (req, res) => {
    res.json({ answer: await askMatch(String(req.params.id), req.body.question) })
```

**Why This Approach**

Rejecting unsuitable inputs early saves provider capacity and keeps the controller small.

**Follow-up Questions**

- **Why separate the simulator and persistence service?** The simulator decides what delivery to attempt and persistence decides whether that state change can commit. The simulator prepares a live match and generates an event. Persistence checks the sequence and version before saving. A null result stops publication.
- **Draw the current deployment.** Vercel serves a React bundle and Railway runs a single Express process backed by a MongoDB replica set. One HTTP server supports REST, Socket.IO and a native upgrade handler. Gemini requests originate from the backend.

**Common Mistake** — Sending the whole database to Gemini.

## 02.03 · Why separate the simulator and persistence service?

**Difficulty** — Beginner

**Interview Answer**

The simulator decides what delivery to attempt and persistence decides whether that state change can commit. The simulator prepares a live match and generates an event. Persistence checks the sequence and version before saving. A null result stops publication. That lets me test a stale write by making persistence return no committed result. My assertion is that no delivery is published.

**Hinglish Explanation**

Ball banana aur usko accept karna do alag decisions hain.

**Actual Project Implementation**

In `runOneDelivery` — Follow the null return when persistence suppresses a retry.

**Source Code Reference** — [`backend/src/simulator/match-simulator.ts:29–30`](../../backend/src/simulator/match-simulator.ts#L29-L30) · `runOneDelivery`

**Code Snippet**

```ts
    const committed = await this.persistence.persistBallEvent(matchId, event, this.intervalMs)
    if (!committed) return null
```

**Why This Approach**

The separation lets tests vary randomness independently from database conflicts.

**Follow-up Questions**

- **Is this an event-driven system?** Yes. A committed delivery can cause multiple independent actions in the same Node process. The publisher signals settlement, sends match updates and signals commentary. Workers have their own recovery paths for unfinished work.
- **Trace an Ask request.** A public POST enters the shared API middleware and then the match engagement router. A route limiter and strict question schema run before match selection. The assistant computes a supported answer and the route returns an answer field.

**Common Mistake** — Calling broadcast from the generator.

## 02.04 · Is this an event-driven system?

**Difficulty** — Beginner

**Interview Answer**

Yes. A committed delivery can cause multiple independent actions in the same Node process. The publisher signals settlement, sends match updates and signals commentary. Workers have their own recovery paths for unfinished work. For example, a missed settlement signal need not lose the reward because the worker scans durable state. A disconnected browser can request history separately.

**Hinglish Explanation**

Event ka signal miss ho sakta hai, database se kaam dobara milta hai.

**Actual Project Implementation**

In `publish` — Point to the four dispatch calls and their order.

**Source Code Reference** — [`backend/src/simulator/simulation-runtime.ts:24–26`](../../backend/src/simulator/simulation-runtime.ts#L24-L26) · `publish`

**Code Snippet**

```ts
  matchBroadcaster.publish(event)
  nativeStream.publish(event)
  if (event.type === 'ball.committed') commentaryWorker.signal()
```

**Why This Approach**

Direct calls avoid broker operations but a crash can lose an in-memory notification.

**Follow-up Questions**

- **Where is the source of truth?** Committed MongoDB records define what happened and the match document provides the current state. A transaction applies a validated event, updates the aggregate and inserts its history. React builds a view that can be replaced after a gap.
- **Why separate the simulator and persistence service?** The simulator decides what delivery to attempt and persistence decides whether that state change can commit. The simulator prepares a live match and generates an event. Persistence checks the sequence and version before saving. A null result stops publication.

**Common Mistake** — Calling the publisher a durable queue.

## 02.05 · Where is the source of truth?

**Difficulty** — Intermediate

**Interview Answer**

Committed MongoDB records define what happened and the match document provides the current state. A transaction applies a validated event, updates the aggregate and inserts its history. React builds a view that can be replaced after a gap. For a disputed over I would compare stored delivery totals against the innings snapshot, then check the prediction’s physical match ID.

**Hinglish Explanation**

Screen stale ho sakti hai, committed history check karo.

**Actual Project Implementation**

In `persistBallEvent` — Identify the match write and event insert sharing the session.

**Source Code Reference** — [`backend/src/services/match-persistence.service.ts:443`](../../backend/src/services/match-persistence.service.ts#L443-L443) · `persistBallEvent`

**Code Snippet**

```ts
        const scoringResult = applyBallEvent(scoringMatch, event)
```

**Why This Approach**

This spends extra storage to keep both fast reads and an audit trail.

**Follow-up Questions**

- **Why are hooks and services separate?** A component needs a current view and refresh controls. Network coordination has a different lifetime. The hook subscribes through React’s external store API. A service keeps match rooms, buffers and retries outside the render tree.
- **Is this an event-driven system?** Yes. A committed delivery can cause multiple independent actions in the same Node process. The publisher signals settlement, sends match updates and signals commentary. Workers have their own recovery paths for unfinished work.

**Common Mistake** — Describing pure event sourcing on every read.

## 02.06 · Why are hooks and services separate?

**Difficulty** — Intermediate

**Interview Answer**

A component needs a current view and refresh controls. Network coordination has a different lifetime. The hook subscribes through React’s external store API. A service keeps match rooms, buffers and retries outside the render tree. If the scoreboard and another component watch one match, removing one observer should leave the room active for the other.

**Hinglish Explanation**

Do widgets ek room ka snapshot padh sakte hain.

**Actual Project Implementation**

In `useLiveMatch` — Change match ID and explain who re-subscribes.

**Source Code Reference** — [`frontend/src/hooks/useLiveMatch.ts:9–10`](../../frontend/src/hooks/useLiveMatch.ts#L9-L10) · `useLiveMatch`

**Code Snippet**

```ts
  const view = useSyncExternalStore(listen, () => readRoom(id))
  return {
```

**Why This Approach**

Multiple widgets can consume one subscription while React handles their individual lifecycles.

**Follow-up Questions**

- **How does a permanent URL survive a new match?** The public alias follows the latest demo cycle while physical matches keep individual identifiers. A query sorts by descending demoCycle. The new match starts with fresh statistics and an offset for public replay.
- **Where is the source of truth?** Committed MongoDB records define what happened and the match document provides the current state. A transaction applies a validated event, updates the aggregate and inserts its history. React builds a view that can be replaced after a gap.

**Common Mistake** — Opening a socket in every component.

## 02.07 · How does a permanent URL survive a new match?

**Difficulty** — Intermediate

**Interview Answer**

The public alias follows the latest demo cycle while physical matches keep individual identifiers. A query sorts by descending demoCycle. The new match starts with fresh statistics and an offset for public replay. This matters for an AI response that started during the previous T20. Finishing late should never attach that text to the next cycle.

**Hinglish Explanation**

URL same hai, purana aur naya match alag documents hain.

**Actual Project Implementation**

In `latestDemo` — Resolve an old physical ID after a new cycle starts.

**Source Code Reference** — [`backend/src/services/demo-match.service.ts:10–11`](../../backend/src/services/demo-match.service.ts#L10-L11) · `latestDemo`

**Code Snippet**

```ts
export function latestDemo() {
  return Match.findOne({ demoCycle: { $exists: true } }).sort({ demoCycle: -1 })
```

**Why This Approach**

Stable links simplify watching but delayed operations must retain the original cycle ID.

**Follow-up Questions**

- **Where is the boundary around AI?** The engine can finish a delivery even when the provider is unavailable. A commentary worker uses persisted pending records and updates verified text separately. The initial ball already has a readable factual description.
- **Why are hooks and services separate?** A component needs a current view and refresh controls. Network coordination has a different lifetime. The hook subscribes through React’s external store API. A service keeps match rooms, buffers and retries outside the render tree.

**Common Mistake** — Reusing the same match document forever.

## 02.08 · Where is the boundary around AI?

**Difficulty** — Intermediate

**Interview Answer**

The engine can finish a delivery even when the provider is unavailable. A commentary worker uses persisted pending records and updates verified text separately. The initial ball already has a readable factual description. A useful failure test is to simulate a provider timeout and confirm both the delivery sequence and the viewer’s score still advance.

**Hinglish Explanation**

AI slow ho tab bhi score ka wait nahi hota.

**Actual Project Implementation**

In `CommentaryWorker.start` — Compare the initial fallback and the later patch.

**Source Code Reference** — [`backend/src/services/ai/commentary.ts:59–60`](../../backend/src/services/ai/commentary.ts#L59-L60) · `CommentaryWorker.start`

**Code Snippet**

```ts
    if (this.running || !aiConfig.AI_ENABLED || aiConfig.error) return
    this.running = true
```

**Why This Approach**

Viewers get timely facts at the cost of seeing text change later.

**Follow-up Questions**

- **Which data flow is most expensive to read?** Rank depends on other participants so filtering by one owner too early changes the answer. The aggregation combines prediction counts with independently grouped ledger points. Ranking happens before the requested owner or page is selected.
- **How does a permanent URL survive a new match?** The public alias follows the latest demo cycle while physical matches keep individual identifiers. A query sorts by descending demoCycle. The new match starts with fresh statistics and an offset for public replay.

**Common Mistake** — Making AI a scoring dependency.

## 02.09 · Which data flow is most expensive to read?

**Difficulty** — Intermediate

**Interview Answer**

Rank depends on other participants so filtering by one owner too early changes the answer. The aggregation combines prediction counts with independently grouped ledger points. Ranking happens before the requested owner or page is selected. For example, I cannot determine a fan’s global position if I remove everyone else before applying the rank window.

**Hinglish Explanation**

Sirf meri row dekh kar global rank nahi milegi.

**Actual Project Implementation**

In `leaderboard` — Compare one owner’s rank before and after paging.

**Source Code Reference** — [`backend/src/services/leaderboard.service.ts:56–57`](../../backend/src/services/leaderboard.service.ts#L56-L57) · `leaderboard`

**Code Snippet**

```ts
    { $unionWith: { coll: PointsLedger.collection.name, pipeline: [
      { $match: scope },
```

**Why This Approach**

This gives accurate ranks but a small response can still require substantial database work.

**Follow-up Questions**

- **Why does the database topology matter?** A single delivery changes multiple documents which must agree after a crash. The application expects a transaction-capable replica set. Tests also require a separate named database and refuse unsafe configuration.
- **Where is the boundary around AI?** The engine can finish a delivery even when the provider is unavailable. A commentary worker uses persisted pending records and updates verified text separately. The initial ball already has a readable factual description.

**Common Mistake** — Equating page size with query cost.

## 02.10 · Why does the database topology matter?

**Difficulty** — Intermediate

**Interview Answer**

A single delivery changes multiple documents which must agree after a crash. The application expects a transaction-capable replica set. Tests also require a separate named database and refuse unsafe configuration. I would check connectivity, transaction support and index initialization independently because each can fail at a different stage of startup.

**Hinglish Explanation**

Connection successful hona transaction support ki guarantee nahi hai.

**Actual Project Implementation**

In `connectDB` — Explain why even a valid connection string needs a database name.

**Source Code Reference** — [`backend/src/config/db.ts:16–17`](../../backend/src/config/db.ts#L16-L17) · `connectDB`

**Code Snippet**

```ts
      throw new Error('Tests require a separate named database in MONGODB_TEST_URI')
    }
```

**Why This Approach**

A standalone development database can connect successfully yet fail when a transaction starts.

**Follow-up Questions**

- **Draw the current deployment.** Vercel serves a React bundle and Railway runs a single Express process backed by a MongoDB replica set. One HTTP server supports REST, Socket.IO and a native upgrade handler. Gemini requests originate from the backend.
- **Which data flow is most expensive to read?** Rank depends on other participants so filtering by one owner too early changes the answer. The aggregation combines prediction counts with independently grouped ledger points. Ranking happens before the requested owner or page is selected.

**Common Mistake** — Using a production URI for integration tests.
