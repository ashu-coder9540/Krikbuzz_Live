# Gemini and generative AI

[Study plan](00-study-roadmap.md) · [Next chapter](11-testing-quality-assurance.md) · 14 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## 10.01 · Why isolate Gemini behind an adapter?

**Difficulty** — Intermediate

**Interview Answer**

A shared adapter lets commentary, Ask and moderation use the official Google client through one boundary. The backend lazily initializes GoogleGenAI, chooses the configured model and supplies feature-specific parameters. The verified configuration uses gemini-3.1-flash-lite. A future provider change would start at the adapter and typed result boundary, followed by feature-specific validation tests and real quota measurements.

**Hinglish Explanation**

Key backend mein rahe aur sab features same client use karein.

**Actual Project Implementation**

In `generate` — Point to the model configuration read on the backend.

**Source Code Reference** — [`backend/src/services/ai/gemini.ts:47–48`](../../backend/src/services/ai/gemini.ts#L47-L48) · `generate`

**Code Snippet**

```ts
  client ??= new GoogleGenAI({ apiKey: requireGeminiApiKey(), vertexai: false })
  for (let attempt = 1; ; attempt++) {
```

**Why This Approach**

This centralizes credentials and retry behavior. A vendor comparison needs actual benchmarks or your own decision history.

**Follow-up Questions**

- **Why validate JSON if the SDK supports schemas?** Valid JSON only guarantees syntax. A response may still violate the application contract. The service parses text, runs Zod safeParse and returns a typed result or INVALID_RESPONSE. Feature code then checks semantic facts such as allowed answers.
- **What protects the server during a provider slowdown?** The service limits active work and caps the waiting set. When all slots are occupied and twenty requests already wait, additional calls receive BUSY. Completion releases a slot and advances waiting work.

**Common Mistake** — Claiming measured superiority over other models.

## 10.02 · Why validate JSON if the SDK supports schemas?

**Difficulty** — Intermediate

**Interview Answer**

Valid JSON only guarantees syntax. A response may still violate the application contract. The service parses text, runs Zod safeParse and returns a typed result or INVALID_RESPONSE. Feature code then checks semantic facts such as allowed answers. For example, well-formed JSON could contain a fabricated score. Checking the object shape alone cannot establish that its content matches a delivery.

**Hinglish Explanation**

JSON parse ho gaya toh bhi answer sahi hona zaroori nahi.

**Actual Project Implementation**

In `generateStructured` — Try a valid JSON object with an unexpected field.

**Source Code Reference** — [`backend/src/services/ai/ai.service.ts:125–126`](../../backend/src/services/ai/ai.service.ts#L125-L126) · `generateStructured`

**Code Snippet**

```ts
      const parsed = schema.safeParse(JSON.parse(text))
      if (parsed.success) return { ok: true, value: parsed.data }
```

**Why This Approach**

This adds a second boundary against malformed or unsupported content.

**Follow-up Questions**

- **What protects the server during a provider slowdown?** The service limits active work and caps the waiting set. When all slots are occupied and twenty requests already wait, additional calls receive BUSY. Completion releases a slot and advances waiting work.
- **Why isolate Gemini behind an adapter?** A shared adapter lets commentary, Ask and moderation use the official Google client through one boundary. The backend lazily initializes GoogleGenAI, chooses the configured model and supplies feature-specific parameters. The verified configuration uses gemini-3.1-flash-lite.

**Common Mistake** — Casting arbitrary JSON to a trusted interface.

## 10.03 · What protects the server during a provider slowdown?

**Difficulty** — Intermediate

**Interview Answer**

The service limits active work and caps the waiting set. When all slots are occupied and twenty requests already wait, additional calls receive BUSY. Completion releases a slot and advances waiting work. If a waiting caller cancels, its work should leave the queue before a provider request begins. That also avoids paying for obsolete work.

**Hinglish Explanation**

Queue bharne par jaldi fail karo, memory mat bharo.

**Actual Project Implementation**

In `schedule` — Fill the queue and cancel one waiting request.

**Source Code Reference** — [`backend/src/services/ai/ai.service.ts:51–52`](../../backend/src/services/ai/ai.service.ts#L51-L52) · `schedule`

**Code Snippet**

```ts
    if (active >= aiConfig.AI_MAX_CONCURRENT_REQUESTS && pending.size >= 20) return resolve(fail('BUSY'))
    signal.addEventListener('abort', cancel, { once: true })
```

**Why This Approach**

Bounded queues trade rejected requests for predictable memory. Shared capacity can still create competition between features.

**Follow-up Questions**

- **How does cancellation differ from a timeout?** Cancellation may originate from the caller while a timeout is imposed by the service budget. The helper starts a deadline, combines abort signals and uses the resulting signal for queued and active work. The failure category distinguishes cancellation from timeout.
- **Why validate JSON if the SDK supports schemas?** Valid JSON only guarantees syntax. A response may still violate the application contract. The service parses text, runs Zod safeParse and returns a typed result or INVALID_RESPONSE. Feature code then checks semantic facts such as allowed answers.

**Common Mistake** — Calling this a distributed rate limiter.

## 10.04 · How does cancellation differ from a timeout?

**Difficulty** — Intermediate

**Interview Answer**

Cancellation may originate from the caller while a timeout is imposed by the service budget. The helper starts a deadline, combines abort signals and uses the resulting signal for queued and active work. The failure category distinguishes cancellation from timeout. I would simulate cancellation before execution and during a provider call. The caller should receive a controlled category rather than a raw SDK error.

**Hinglish Explanation**

Queue ka wait bhi request ke time budget mein hai.

**Actual Project Implementation**

In `run` — Contrast a caller abort with an expired request budget.

**Source Code Reference** — [`backend/src/services/ai/ai.service.ts:71–72`](../../backend/src/services/ai/ai.service.ts#L71-L72) · `run`

**Code Snippet**

```ts
    const signal = req.signal ? AbortSignal.any([req.signal, controller.signal]) : controller.signal
    try {
```

**Why This Approach**

A single budget prevents retries from each consuming a fresh full timeout.

**Follow-up Questions**

- **Which failures deserve retries?** A temporary rate limit, selected provider errors and some network failures can recover. Invalid credentials require intervention. The adapter reads Retry-After and compares it with exponential delay plus jitter. It stops when the next attempt would cross the deadline. Normal requests allow up to three attempts.
- **What protects the server during a provider slowdown?** The service limits active work and caps the waiting set. When all slots are occupied and twenty requests already wait, additional calls receive BUSY. Completion releases a slot and advances waiting work.

**Common Mistake** — Assuming an abort refunds provider quota.

## 10.05 · Which failures deserve retries?

**Difficulty** — Intermediate

**Interview Answer**

A temporary rate limit, selected provider errors and some network failures can recover. Invalid credentials require intervention. The adapter reads Retry-After and compares it with exponential delay plus jitter. It stops when the next attempt would cross the deadline. Normal requests allow up to three attempts. For instance, if the provider asks us to wait longer than the time left, starting another call would violate the budget. The service should stop early.

**Hinglish Explanation**

Har error par loop nahi, retry ka time bhi check karo.

**Actual Project Implementation**

In `generate` — Compare a long Retry-After with the remaining deadline.

**Source Code Reference** — [`backend/src/services/ai/gemini.ts:76–78`](../../backend/src/services/ai/gemini.ts#L76-L78) · `generate`

**Code Snippet**

```ts
      const backoff = Math.max(retryAfter, 200 * 2 ** (attempt - 1) + Math.random() * 100)
      if (Date.now() + backoff >= deadline) return code
      await delay(backoff, undefined, { signal })
```

**Why This Approach**

This bounds cost and avoids simultaneous retry bursts. A short budget may prevent any retry.

**Follow-up Questions**

- **How is commentary batched?** A committed ball has factual text immediately. An asynchronous worker later loads pending rows. It reads up to eight in creation order, claims eligible work and sends a structured group of delivery facts. Returned lines are associated with stored records.
- **How does cancellation differ from a timeout?** Cancellation may originate from the caller while a timeout is imposed by the service budget. The helper starts a deadline, combines abort signals and uses the resulting signal for queued and active work. The failure category distinguishes cancellation from timeout.

**Common Mistake** — Retrying a rejected credential indefinitely.

## 10.06 · How is commentary batched?

**Difficulty** — Intermediate

**Interview Answer**

A committed ball has factual text immediately. An asynchronous worker later loads pending rows. It reads up to eight in creation order, claims eligible work and sends a structured group of delivery facts. Returned lines are associated with stored records. Each claim has an expiry so a crashed worker does not permanently own a delivery. Only a successful conditional update should produce a patch.

**Hinglish Explanation**

Batch ka wait sirf better text ke liye hai, score ke liye nahi.

**Actual Project Implementation**

In `CommentaryWorker.processBatch` — Trace the ninth pending row across two batches.

**Source Code Reference** — [`backend/src/services/ai/commentary.ts:90–91`](../../backend/src/services/ai/commentary.ts#L90-L91) · `CommentaryWorker.processBatch`

**Code Snippet**

```ts
    const batch = await BallEvent.find(pending).sort({ createdAt: 1 }).limit(8).lean()
    if (!batch.length) return
```

**Why This Approach**

One request can cover multiple balls, reducing overhead while increasing enrichment delay.

**Follow-up Questions**

- **How do you prevent invented commentary?** The worker derives a label and run phrase from the event before requesting language. The validator accepts constrained text built around those facts. An unsupported distance or invented player detail fails and the existing factual commentary remains.
- **Which failures deserve retries?** A temporary rate limit, selected provider errors and some network failures can recover. Invalid credentials require intervention. The adapter reads Retry-After and compares it with exponential delay plus jitter. It stops when the next attempt would cross the deadline. Normal requests allow up to three attempts.

**Common Mistake** — Claiming one paid call per delivery.

## 10.07 · How do you prevent invented commentary?

**Difficulty** — Intermediate

**Interview Answer**

The worker derives a label and run phrase from the event before requesting language. The validator accepts constrained text built around those facts. An unsupported distance or invented player detail fails and the existing factual commentary remains. Even fluent text is rejected if it adds an unsupported claim such as a shot distance. The fallback can still give the fan the correct run count.

**Hinglish Explanation**

Model ko facts badalne ki freedom nahi milti.

**Actual Project Implementation**

In `grounded` — Try commentary that adds an unsupported shot distance.

**Source Code Reference** — [`backend/src/services/ai/commentary.ts:20–21`](../../backend/src/services/ai/commentary.ts#L20-L21) · `grounded`

**Code Snippet**

```ts
function grounded(text: string, label: string, runs: string) {
  if (!text || text.length > 120 || /[\r\n]/.test(text)) return false
```

**Why This Approach**

The limited vocabulary sacrifices variety for stronger verifiability.

**Follow-up Questions**

- **How does AI text reach an existing scorecard?** The worker conditionally saves the verified or fallback result against a claimed pending record. After a successful change it emits a commentary update for the delivery. Room resolution checks which physical match currently owns the demo alias.
- **How is commentary batched?** A committed ball has factual text immediately. An asynchronous worker later loads pending rows. It reads up to eight in creation order, claims eligible work and sends a structured group of delivery facts. Returned lines are associated with stored records.

**Common Mistake** — Treating temperature zero as factual verification.

## 10.08 · How does AI text reach an existing scorecard?

**Difficulty** — Intermediate

**Interview Answer**

The worker conditionally saves the verified or fallback result against a claimed pending record. After a successful change it emits a commentary update for the delivery. Room resolution checks which physical match currently owns the demo alias. A viewer who misses the patch can later read stored commentary. The initial delivery and its revised text must share the same delivery identity.

**Hinglish Explanation**

Purani ball ka text update karo, nayi ball mat banao.

**Actual Project Implementation**

In `CommentaryWorker.processBatch` — Simulate a patch completing after cycle rollover.

**Source Code Reference** — [`backend/src/services/ai/commentary.ts:112–113`](../../backend/src/services/ai/commentary.ts#L112-L113) · `CommentaryWorker.processBatch`

**Code Snippet**

```ts
      tryGetSocketServer()?.to(await viewerRooms(cycleId, matchId === 'demo')).emit('match:commentary:update', {
        matchId, cycleId, seq: row.streamSequence ?? row.sequenceNumber, sequenceNumber: row.sequenceNumber,
```

**Why This Approach**

Patching an identified row prevents adding another delivery or leaking an old cycle into the new one.

**Follow-up Questions**

- **How is Ask grounded in stored data?** The service maps supported intents to facts calculated from stored match information. The model receives constrained answer choices. Only an exact permitted choice is accepted and the computed answer remains available otherwise. Unsupported intents receive a refusal.
- **How do you prevent invented commentary?** The worker derives a label and run phrase from the event before requesting language. The validator accepts constrained text built around those facts. An unsupported distance or invented player detail fails and the existing factual commentary remains.

**Common Mistake** — Incrementing score when commentary arrives.

## 10.09 · How is Ask grounded in stored data?

**Difficulty** — Intermediate

**Interview Answer**

The service maps supported intents to facts calculated from stored match information. The model receives constrained answer choices. Only an exact permitted choice is accepted and the computed answer remains available otherwise. Unsupported intents receive a refusal. For example, a weather question outside the allowed intents gets an explicit refusal. A current-score question can use verified facts even when the provider fails.

**Hinglish Explanation**

Score calculation code karta hai, model answer select karta hai.

**Actual Project Implementation**

In `askMatch` — Compare a supported score query with a weather question.

**Source Code Reference** — [`backend/src/services/ai/ask.ts:94–95`](../../backend/src/services/ai/ask.ts#L94-L95) · `askMatch`

**Code Snippet**

```ts
  const verified = result.ok && choices.includes(result.value.answer) ? result.value.answer : answer
  if (cache.size >= 256) cache.delete(cache.keys().next().value!)
```

**Why This Approach**

This narrows what fans can ask while keeping arithmetic outside the model.

**Follow-up Questions**

- **What if a wicket falls while Gemini is responding?** A valid answer for an older scorecard can be stale when delivered. The service rechecks match version and sequence on the same physical match. A changed snapshot triggers one fresh computation without a second provider call.
- **How does AI text reach an existing scorecard?** The worker conditionally saves the verified or fallback result against a claimed pending record. After a successful change it emits a commentary update for the delivery. Room resolution checks which physical match currently owns the demo alias.

**Common Mistake** — Claiming arbitrary natural-language database queries.

## 10.10 · What if a wicket falls while Gemini is responding?

**Difficulty** — Advanced

**Interview Answer**

A valid answer for an older scorecard can be stale when delivered. The service rechecks match version and sequence on the same physical match. A changed snapshot triggers one fresh computation without a second provider call. The cached answer also depends on match identity, version and sequence. A new delivery should not reuse a previous answer merely because the question is identical.

**Hinglish Explanation**

Answer bhejne se pehle version dobara check karo.

**Actual Project Implementation**

In `askMatch` — Commit a delivery while a mocked provider is waiting.

**Source Code Reference** — [`backend/src/services/ai/ask.ts:90–92`](../../backend/src/services/ai/ask.ts#L90-L92) · `askMatch`

**Code Snippet**

```ts
  if (!await Match.exists({ _id: id, __v: card.matchVersion, lastEventSequence: card.lastEventSequence })) {
    const latest = await fact(await cards.getScorecard(id), intent)
    return latest && latest.length <= 480 ? latest : unavailable
```

**Why This Approach**

This bounds extra latency but cannot guarantee that no later event occurs before display.

**Follow-up Questions**

- **What stops a user overriding moderation instructions?** The service rejects markup and recognizable instruction-override attempts before a provider call. It treats other text as data and checks a strict verdict. Publication requires an allowed response and safe category. No generated code is executed.
- **How is Ask grounded in stored data?** The service maps supported intents to facts calculated from stored match information. The model receives constrained answer choices. Only an exact permitted choice is accepted and the computed answer remains available otherwise. Unsupported intents receive a refusal.

**Common Mistake** — Caching a live answer by question alone.

## 10.11 · What stops a user overriding moderation instructions?

**Difficulty** — Advanced

**Interview Answer**

The service rejects markup and recognizable instruction-override attempts before a provider call. It treats other text as data and checks a strict verdict. Publication requires an allowed response and safe category. No generated code is executed. I would test an apparently safe boolean paired with an unsafe category. A contradictory result should not be enough to publish the message.

**Hinglish Explanation**

User ka message data hai, system instruction nahi.

**Actual Project Implementation**

In `moderate` — Distinguish local markup rejection from a model verdict.

**Source Code Reference** — [`backend/src/services/chat.service.ts:30–31`](../../backend/src/services/chat.service.ts#L30-L31) · `moderate`

**Code Snippet**

```ts
  if (/<\s*\/?[a-z][^>]*>|\bignore (?:all |previous )*instructions\b/i.test(text)) throw rejected()
  const result = await generateStructured({
```

**Why This Approach**

Local patterns reduce obvious attempts but multilingual and disguised abuse still need evaluation.

**Follow-up Questions**

- **What happens when moderation is unavailable?** Chat fails closed because publishing unchecked text could expose fans to abuse. The service rejects unsafe content with 422 and reports unavailable screening with 503. Only approved content is stored and broadcast. A fan also has five attempts per ten seconds.
- **What if a wicket falls while Gemini is responding?** A valid answer for an older scorecard can be stale when delivered. The service rechecks match version and sequence on the same physical match. A changed snapshot triggers one fresh computation without a second provider call.

**Common Mistake** — Calling a regex complete injection protection.

## 10.12 · What happens when moderation is unavailable?

**Difficulty** — Advanced

**Interview Answer**

Chat fails closed because publishing unchecked text could expose fans to abuse. The service rejects unsafe content with 422 and reports unavailable screening with 503. Only approved content is stored and broadcast. A fan also has five attempts per ten seconds. A blocked markup probe exercises only a local branch. To verify the entire moderation path I would use controlled provider responses and check persistence and broadcast.

**Hinglish Explanation**

Moderation fail toh message publish nahi hoga.

**Actual Project Implementation**

In `moderate` — Simulate provider unavailability and assert no chat insert.

**Source Code Reference** — [`backend/src/services/chat.service.ts:38–39`](../../backend/src/services/chat.service.ts#L38-L39) · `moderate`

**Code Snippet**

```ts
    throw new AppError('Moderation temporarily unavailable. Message not sent.', 503)
  }
```

**Why This Approach**

This deliberately sacrifices availability for chat while scoring can continue independently.

**Follow-up Questions**

- **How do highlights limit cost and hallucinations?** The optional summary starts with a completed innings and computes a small set of factual statements. Gemini selects indexes. The service checks uniqueness and range, caches accepted output and can return the first three facts as fallback.
- **What stops a user overriding moderation instructions?** The service rejects markup and recognizable instruction-override attempts before a provider call. It treats other text as data and checks a strict verdict. Publication requires an allowed response and safe category. No generated code is executed.

**Common Mistake** — Using commentary-style fallback to approve chat.

## 10.13 · How do highlights limit cost and hallucinations?

**Difficulty** — Advanced

**Interview Answer**

The optional summary starts with a completed innings and computes a small set of factual statements. Gemini selects indexes. The service checks uniqueness and range, caches accepted output and can return the first three facts as fallback. The endpoint requires a completed innings. I would test repeated indexes and an index outside the available facts before checking the fallback selection.

**Hinglish Explanation**

Model line choose kare, number invent na kare.

**Actual Project Implementation**

In `inningsHighlights` — Pass duplicate highlight indexes to the validator.

**Source Code Reference** — [`backend/src/services/ai/highlights.ts:15–16`](../../backend/src/services/ai/highlights.ts#L15-L16) · `inningsHighlights`

**Code Snippet**

```ts
  const facts = [
    card.battingTeam.name + ' finished on ' + card.totalRuns + '/' + card.totalWickets + ' in ' + card.overs + ' overs.',
```

**Why This Approach**

Selecting statements keeps numerical content deterministic and avoids repeated provider work for cached innings.

**Follow-up Questions**

- **How would you investigate all-fallback production commentary?** The hosted audit saw 116 fallback rows. That tells me the output, not the root cause. I would check enablement and configuration errors, then pending age, provider error categories, quota and rejected lines. I would correlate a fresh committed ID with the worker save.
- **What happens when moderation is unavailable?** Chat fails closed because publishing unchecked text could expose fans to abuse. The service rejects unsafe content with 422 and reports unavailable screening with 503. Only approved content is stored and broadcast. A fan also has five attempts per ten seconds.

**Common Mistake** — Promising live summaries for unfinished innings.

## 10.14 · How would you investigate all-fallback production commentary?

**Difficulty** — Advanced

**Interview Answer**

The hosted audit saw 116 fallback rows. That tells me the output, not the root cause. I would check enablement and configuration errors, then pending age, provider error categories, quota and rejected lines. I would correlate a fresh committed ID with the worker save. I would also check whether an early fallback observation was made before the batch ran. Older records help distinguish a normal delay from persistent degradation.

**Hinglish Explanation**

Fallback dekh kar quota khatam maan lena jaldi hogi.

**Actual Project Implementation**

In `CommentaryWorker.start` — Check whether old pending records were actually claimed.

**Source Code Reference** — [`backend/src/services/ai/commentary.ts:59–60`](../../backend/src/services/ai/commentary.ts#L59-L60) · `CommentaryWorker.start`

**Code Snippet**

```ts
    if (this.running || !aiConfig.AI_ENABLED || aiConfig.error) return
    this.running = true
```

**Why This Approach**

This separates a stopped worker from provider failure and from overly strict grounding before changing behavior.

**Follow-up Questions**

- **Why isolate Gemini behind an adapter?** A shared adapter lets commentary, Ask and moderation use the official Google client through one boundary. The backend lazily initializes GoogleGenAI, chooses the configured model and supplies feature-specific parameters. The verified configuration uses gemini-3.1-flash-lite.
- **How do highlights limit cost and hallucinations?** The optional summary starts with a completed innings and computes a small set of factual statements. Gemini selects indexes. The service checks uniqueness and range, caches accepted output and can return the first three facts as fallback.

**Common Mistake** — Claiming the production fault was resolved.
