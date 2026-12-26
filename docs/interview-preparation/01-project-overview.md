# Project overview

[Study plan](00-study-roadmap.md) · [Next chapter](02-system-architecture.md) · 8 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## 01.01 · What is Krikbuzz Live?

**Difficulty** — Beginner

**Interview Answer**

It is an interactive cricket match centre built around a continuously simulated T20. One committed event feeds the scoreboard, prediction settlement and commentary. Guests can watch and fans can pick a runs bucket. For instance, a wide changes the score immediately but leaves a six-legal-ball prediction open for evaluation until the over finishes.

**Hinglish Explanation**

Ek hi ball se score aur prediction ka result samajh aata hai.

**Actual Project Implementation**

In `publish` — A ball can reach viewers before its final commentary.

**Source Code Reference** — [`backend/src/simulator/simulation-runtime.ts:23–26`](../../backend/src/simulator/simulation-runtime.ts#L23-L26) · `publish`

**Code Snippet**

```ts
  settlementWorker.signal(event)
  matchBroadcaster.publish(event)
  nativeStream.publish(event)
  if (event.type === 'ball.committed') commentaryWorker.signal()
```

**Why This Approach**

That shared evidence lets me explain exactly why a fan received points.

**Follow-up Questions**

- **What problem does a returning fan face?** A returning viewer needs the deliveries missed while offline as well as the current total. The replay query reads after a cursor through a fixed end. A viewer at 40 can recover 41 and 42 even if 43 arrives during catch-up.
- **How would you compare this demo with Cricbuzz?** I would compare the viewing experience and avoid guessing how another company runs its backend. Here a weighted random draw drives a custom match. I can reproduce edge cases by substituting the random source and test fan predictions around them.

**Common Mistake** — Claiming an external live cricket feed.

## 01.02 · What problem does a returning fan face?

**Difficulty** — Beginner

**Interview Answer**

A returning viewer needs the deliveries missed while offline as well as the current total. The replay query reads after a cursor through a fixed end. A viewer at 40 can recover 41 and 42 even if 43 arrives during catch-up. If the user reconnects again after applying 41, the new request should start after 41. Receiving a frame and processing it are separate milestones.

**Hinglish Explanation**

Connection tootne par last dekhi hui ball ke baad se shuru karo.

**Actual Project Implementation**

In `replay` — Check the cursor after a reconnect with two missing events.

**Source Code Reference** — [`backend/src/services/ball-stream.ts:44–45`](../../backend/src/services/ball-stream.ts#L44-L45) · `replay`

**Code Snippet**

```ts
export async function* replay(id: string, since: number, end: number) {
  let cursor = since
```

**Why This Approach**

The fixed end makes recovery finite while the simulator keeps going.

**Follow-up Questions**

- **How would you compare this demo with Cricbuzz?** I would compare the viewing experience and avoid guessing how another company runs its backend. Here a weighted random draw drives a custom match. I can reproduce edge cases by substituting the random source and test fan predictions around them.
- **What is Krikbuzz Live?** It is an interactive cricket match centre built around a continuously simulated T20. One committed event feeds the scoreboard, prediction settlement and commentary. Guests can watch and fans can pick a runs bucket.

**Common Mistake** — Treating the latest total as complete history.

## 01.03 · How would you compare this demo with Cricbuzz?

**Difficulty** — Beginner

**Interview Answer**

I would compare the viewing experience and avoid guessing how another company runs its backend. Here a weighted random draw drives a custom match. I can reproduce edge cases by substituting the random source and test fan predictions around them. For example, I can supply a deterministic draw that creates a wide at five legal balls and check the scoring response.

**Hinglish Explanation**

Real fixture ka wait nahi karna padta, simulator khud match chalata hai.

**Actual Project Implementation**

In `generateBallOutcome` — Replace the draw with a fixed roll to explain a rare wicket.

**Source Code Reference** — [`backend/src/simulator/ball-generator.ts:24–25`](../../backend/src/simulator/ball-generator.ts#L24-L25) · `generateBallOutcome`

**Code Snippet**

```ts
  const roll = random.next() * 100
  let cumulative = 0
```

**Why This Approach**

This makes a repeatable demonstration possible without a scheduled fixture.

**Follow-up Questions**

- **Why build interactive predictions?** Personal input required. One technical motivation is making spectators decide before an outcome becomes known. Fans pick an upcoming over. A conditional database write checks admission while competing with closure.
- **What problem does a returning fan face?** A returning viewer needs the deliveries missed while offline as well as the current total. The replay query reads after a cursor through a fixed end. A viewer at 40 can recover 41 and 42 even if 43 arrives during catch-up.

**Common Mistake** — Claiming knowledge of another system’s internals.

## 01.04 · Why build interactive predictions?

**Difficulty** — Beginner

**Interview Answer**

Personal input required. One technical motivation is making spectators decide before an outcome becomes known. Fans pick an upcoming over. A conditional database write checks admission while competing with closure. For example, a first-ball wide tests whether the product locks picks fairly even though the legal ball number has not changed.

**Hinglish Explanation**

Apna real reason batao aur deadline wali problem se jodo.

**Actual Project Implementation**

In `admit` — Compare one accepted request with a conflicting second submission.

**Source Code Reference** — [`backend/src/services/prediction.service.ts:120–121`](../../backend/src/services/prediction.service.ts#L120-L121) · `admit`

**Code Snippet**

```ts
      const admitted = await PredictionOpportunity.collection.findOneAndUpdate({
        _id: window._id, matchId, predictionType, opportunityKey, status: 'OPEN',
```

**Why This Approach**

This turns a familiar cricket question into a measurable fairness problem. Add your actual motivation for entering India AI Open.

**Follow-up Questions**

- **What can a guest actually ask?** The match assistant supports a finite set of cricket questions that the service can verify. For example the score intent maps to stored cricket facts. Unsupported prompts receive a fixed refusal. A score answer can still work when Gemini is unavailable.
- **How would you compare this demo with Cricbuzz?** I would compare the viewing experience and avoid guessing how another company runs its backend. Here a weighted random draw drives a custom match. I can reproduce edge cases by substituting the random source and test fan predictions around them.

**Common Mistake** — Inventing a personal origin story.

## 01.05 · What can a guest actually ask?

**Difficulty** — Intermediate

**Interview Answer**

The match assistant supports a finite set of cricket questions that the service can verify. For example the score intent maps to stored cricket facts. Unsupported prompts receive a fixed refusal. A score answer can still work when Gemini is unavailable. I would demonstrate both cases side by side and point out that the answer can remain available when external generation fails.

**Hinglish Explanation**

Jo data hai wahi bolo, weather ka guess mat lagao.

**Actual Project Implementation**

In `questions` — Try a score question and then a weather question.

**Source Code Reference** — [`backend/src/services/ai/ask.ts:8–9`](../../backend/src/services/ai/ask.ts#L8-L9) · `questions`

**Code Snippet**

```ts
const questions = {
  score: /^(?:(?:what is|whats|show me|tell me) (?:the )?)?(?:current |live |match )?score$/,
```

**Why This Approach**

Restricting questions trades conversational flexibility for answers I can audit.

**Follow-up Questions**

- **Why use TypeScript across the stack?** A delivery has many related fields and a change can affect scoring, transport and rendering. The engine takes typed match state and an event. Frontend types describe what the UI receives. Request validators still check untrusted values at runtime.
- **Why build interactive predictions?** Personal input required. One technical motivation is making spectators decide before an outcome becomes known. Fans pick an upcoming over. A conditional database write checks admission while competing with closure.

**Common Mistake** — Promising an unrestricted chatbot.

## 01.06 · Why use TypeScript across the stack?

**Difficulty** — Intermediate

**Interview Answer**

A delivery has many related fields and a change can affect scoring, transport and rendering. The engine takes typed match state and an event. Frontend types describe what the UI receives. Request validators still check untrusted values at runtime. For example, an optional target is meaningful in a chase but may be absent in the first innings. A renderer must handle both cases.

**Hinglish Explanation**

TypeScript editor mein pakadta hai, incoming JSON ko alag check karo.

**Actual Project Implementation**

In `applyBallEvent` — Trace a missing field from a DTO to the renderer.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:77–78`](../../backend/src/engine/scoring.engine.ts#L77-L78) · `applyBallEvent`

**Code Snippet**

```ts
  const match = cloneMatch(inputMatch)
  const innings = match.innings.find((item) => item.inningsNumber === event.inningsNumber)
```

**Why This Approach**

Static checks catch accidental shape changes early while explicit validation protects runtime boundaries.

**Follow-up Questions**

- **What would you demonstrate in two minutes?** I would open the demo, identify the target over and submit a pick with a fan account. After six legal deliveries I would compare the history grade, ledger-backed points and physical match rank. A retry should leave the same total.
- **What can a guest actually ask?** The match assistant supports a finite set of cricket questions that the service can verify. For example the score intent maps to stored cricket facts. Unsupported prompts receive a fixed refusal. A score answer can still work when Gemini is unavailable.

**Common Mistake** — Saying both packages share one generated schema.

## 01.07 · What would you demonstrate in two minutes?

**Difficulty** — Intermediate

**Interview Answer**

I would open the demo, identify the target over and submit a pick with a fan account. After six legal deliveries I would compare the history grade, ledger-backed points and physical match rank. A retry should leave the same total. I would finish by refreshing the history instead of relying on a transient points notification as evidence that settlement happened.

**Hinglish Explanation**

Pick se points tak poora proof dikhao.

**Actual Project Implementation**

In `settle` — Compare one ledger row with a reprocessed event.

**Source Code Reference** — [`backend/src/services/prediction-evaluation.service.ts:35–36`](../../backend/src/services/prediction-evaluation.service.ts#L35-L36) · `settle`

**Code Snippet**

```ts
    const ledger = await recordGrade(pick, window.scoringVersion, session)
    const evaluation: Evaluation = {
```

**Why This Approach**

Showing the result across three views tests consistency better than a screenshot.

**Follow-up Questions**

- **What was your individual contribution?** Personal input required. Separate decisions you made from implementation generated with assistance. A documented example is the request to restore the original brand beside the new icon. The link now wraps both and routes home.
- **Why use TypeScript across the stack?** A delivery has many related fields and a change can affect scoring, transport and rendering. The engine takes typed match state and an event. Frontend types describe what the UI receives. Request validators still check untrusted values at runtime.

**Common Mistake** — Using global rank as proof of match rank.

## 01.08 · What was your individual contribution?

**Difficulty** — Intermediate

**Interview Answer**

Personal input required. Separate decisions you made from implementation generated with assistance. A documented example is the request to restore the original brand beside the new icon. The link now wraps both and routes home. I would open the changed component, identify which behavior had to remain intact and explain how I checked navigation after the change.

**Hinglish Explanation**

Jo khud decide aur verify kiya wahi claim karo.

**Actual Project Implementation**

In `Navbar` — Show the user-requested branding correction in the diff.

**Source Code Reference** — [`frontend/src/components/Navbar.tsx:27–28`](../../frontend/src/components/Navbar.tsx#L27-L28) · `Navbar`

**Code Snippet**

```tsx
        <Link to="/" className="inline-flex items-center gap-3 no-underline" aria-label="Krikbuzz Live Home" onClick={() => setMenuOpen(false)}>
          <img src="/cricket.svg" alt="" width="40" height="40" />
```

**Why This Approach**

Use that as a review example only if it reflects your role. Add a change you can reproduce independently.

**Follow-up Questions**

- **What is Krikbuzz Live?** It is an interactive cricket match centre built around a continuously simulated T20. One committed event feeds the scoreboard, prediction settlement and commentary. Guests can watch and fans can pick a runs bucket.
- **What would you demonstrate in two minutes?** I would open the demo, identify the target over and submit a pick with a fan account. After six legal deliveries I would compare the history grade, ledger-backed points and physical match rank. A retry should leave the same total.

**Common Mistake** — Claiming every line was hand-written.
