# AI assistance and project ownership

[Study plan](00-study-roadmap.md) · [Next chapter](15-important-code-walkthrough.md) · 10 questions

Use these as prompts, not autobiographical claims. Replace suggested experience with your own evidence.

## 14.01 · Did you use AI to build this project?

**Difficulty** — Beginner · Personalize before speaking

**Interview Answer**

I used AI assistance and would distinguish my own decisions from generated changes. The history includes a navbar correction and associated tests. The project documents Codex assistance and earlier Copilot use. Describe which suggestions you personally reviewed or rewrote. For example, I can show the original requirement, the resulting icon-only version and the corrected brand link. I would identify the parts I can independently reproduce.

**Hinglish Explanation**

AI ka use honestly bolo aur apna actual kaam example se dikhao.

**Actual Project Implementation**

In `Navbar` — Show a commit you can explain without notes.

**Source Code Reference** — [`frontend/src/components/Navbar.tsx:28–29`](../../frontend/src/components/Navbar.tsx#L28-L29) · `Navbar`

**Code Snippet**

```tsx
          <img src="/cricket.svg" alt="" width="40" height="40" />
          <span className="block text-base font-bold tracking-tight text-white">
```

**Why This Approach**

Being able to explain a concrete diff is stronger evidence of ownership than an unsupported percentage.

**Follow-up Questions**

- **Which AI tools did what?** I distinguish coding assistance from an AI dependency that runs inside the product. Codex helped with review, debugging and documentation in the recorded work. Gemini is called through a backend adapter for product features. Confirm your own Copilot usage from your records.
- **Can you describe an AI-assisted correction?** One review changed the requirement from an icon-only logo to an icon plus the original brand name. The navbar and its test expectation were updated together while retaining the accessible home link. This was a clarification, so I would choose another example if asked specifically about incorrect generated logic.

**Common Mistake** — Claiming sole authorship of generated code.

## 14.02 · Which AI tools did what?

**Difficulty** — Beginner · Personalize before speaking

**Interview Answer**

I distinguish coding assistance from an AI dependency that runs inside the product. Codex helped with review, debugging and documentation in the recorded work. Gemini is called through a backend adapter for product features. Confirm your own Copilot usage from your records. I would also explain where the deployed application has a deterministic fallback, because using a model in development and depending on one at runtime have different failure modes.

**Hinglish Explanation**

Development assistant aur runtime model ke roles alag hain.

**Actual Project Implementation**

In `generate` — Name one runtime dependency and one development assistant.

**Source Code Reference** — [`backend/src/services/ai/gemini.ts:52–54`](../../backend/src/services/ai/gemini.ts#L52-L54) · `generate`

**Code Snippet**

```ts
      return await client.models.generateContent({
        model: aiConfig.GEMINI_MODEL,
        contents: input.prompt,
```

**Why This Approach**

This distinction explains why removing the coding assistant would leave the deployed service independent of it.

**Follow-up Questions**

- **Can you describe an AI-assisted correction?** One review changed the requirement from an icon-only logo to an icon plus the original brand name. The navbar and its test expectation were updated together while retaining the accessible home link. This was a clarification, so I would choose another example if asked specifically about incorrect generated logic.
- **Did you use AI to build this project?** I used AI assistance and would distinguish my own decisions from generated changes. The history includes a navbar correction and associated tests. The project documents Codex assistance and earlier Copilot use. Describe which suggestions you personally reviewed or rewrote.

**Common Mistake** — Saying Codex handles production chat moderation.

## 14.03 · Can you describe an AI-assisted correction?

**Difficulty** — Beginner · Personalize before speaking

**Interview Answer**

One review changed the requirement from an icon-only logo to an icon plus the original brand name. The navbar and its test expectation were updated together while retaining the accessible home link. This was a clarification, so I would choose another example if asked specifically about incorrect generated logic. I would open the old expectation and the new one. A useful review asks whether a changed assertion reflects an approved requirement or simply hides a defect.

**Hinglish Explanation**

Requirement change ko AI bug mat bolo.

**Actual Project Implementation**

In `it (fan session restoration, L58)` — Compare an updated requirement with a failed test.

**Source Code Reference** — [`frontend/src/pages/dashboard.test.tsx:82–83`](../../frontend/src/pages/dashboard.test.tsx#L82-L83) · `it (fan session restoration, L58)`

**Code Snippet**

```tsx
    expect(logo.textContent).toBe('Krikbuzz Live')
    expect(logo.querySelector('img')?.getAttribute('src')).toBe('/cricket.svg')
```

**Why This Approach**

A precise example separates changing requirements from a genuine implementation defect.

**Follow-up Questions**

- **Give an example of incorrect generated implementation.** The deployment guard originally used process in a frontend TypeScript configuration without Node types. An explicit check of the config reproduced TS2580 while the ordinary src check missed it. The assisted correction used loadEnv and retained insecure-URL rejection.
- **Which AI tools did what?** I distinguish coding assistance from an AI dependency that runs inside the product. Codex helped with review, debugging and documentation in the recorded work. Gemini is called through a backend adapter for product features. Confirm your own Copilot usage from your records.

**Common Mistake** — Inventing an embarrassing AI mistake.

## 14.04 · Give an example of incorrect generated implementation.

**Difficulty** — Intermediate · Personalize before speaking

**Interview Answer**

The deployment guard originally used process in a frontend TypeScript configuration without Node types. An explicit check of the config reproduced TS2580 while the ordinary src check missed it. The assisted correction used loadEnv and retained insecure-URL rejection. What I can demonstrate now is the standalone check, the configuration boundary and a negative test showing that insecure deployment values are still rejected.

**Hinglish Explanation**

Problem ko reproduce karna aur fix explain karna ownership dikhata hai.

**Actual Project Implementation**

In `loadEnv` — Describe the reproduction before the patch.

**Source Code Reference** — [`frontend/vite.config.ts:6–7`](../../frontend/vite.config.ts#L6-L7) · `loadEnv`

**Code Snippet**

```ts
const env = loadEnv('production', false, ['VERCEL', 'VITE_API_URL', 'VITE_SOCKET_URL'])
if (env.VERCEL === '1') {
```

**Why This Approach**

Explain which part you diagnosed yourself and which came from assistance. Reproduce it independently before claiming that skill.

**Follow-up Questions**

- **What was the hardest technical challenge?** Choose a challenge you genuinely worked through. A strong candidate is the handoff from replay to live delivery. Explain the timeline with sequence 44 racing the history query. Show the sorted drain and cursor guard, then describe your own debugging or validation role.
- **Can you describe an AI-assisted correction?** One review changed the requirement from an icon-only logo to an icon plus the original brand name. The navbar and its test expectation were updated together while retaining the accessible home link. This was a clarification, so I would choose another example if asked specifically about incorrect generated logic.

**Common Mistake** — Saying you personally discovered the cause without evidence.

## 14.05 · What was the hardest technical challenge?

**Difficulty** — Intermediate · Personalize before speaking

**Interview Answer**

Choose a challenge you genuinely worked through. A strong candidate is the handoff from replay to live delivery. Explain the timeline with sequence 44 racing the history query. Show the sorted drain and cursor guard, then describe your own debugging or validation role. A useful whiteboard test is to make the replay’s final row appear twice and then remove one expected position. Those two failures should have different outcomes.

**Hinglish Explanation**

Sabse tough wahi bolo jiska code board par samjha sako.

**Actual Project Implementation**

In `recover` — Identify which part you personally investigated.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:49–50`](../../backend/src/sockets/native-stream.ts#L49-L50) · `recover`

**Code Snippet**

```ts
  for (const [seq, data] of [...peer.pending!].sort(([a], [b]) => a - b)) send(peer, seq, data)
  peer.pending = undefined
```

**Why This Approach**

A concrete failure scenario invites useful questions about ordering and recovery. Use actual evidence for the result.

**Follow-up Questions**

- **How did you debug production AI behavior?** The recorded audit separated visible commentary from verified AI output. One hosted sample contained 116 fallback records. I would trace configuration, backlog, provider errors and output validation in that order. Add only the checks you actually performed.
- **Give an example of incorrect generated implementation.** The deployment guard originally used process in a frontend TypeScript configuration without Node types. An explicit check of the config reproduced TS2580 while the ordinary src check missed it. The assisted correction used loadEnv and retained insecure-URL rejection.

**Common Mistake** — Presenting someone else’s investigation as your own.

## 14.06 · How did you debug production AI behavior?

**Difficulty** — Intermediate · Personalize before speaking

**Interview Answer**

The recorded audit separated visible commentary from verified AI output. One hosted sample contained 116 fallback records. I would trace configuration, backlog, provider errors and output validation in that order. Add only the checks you actually performed. The next evidence I would seek is whether the worker claimed the records at all. Without that, changing the prompt might target the wrong part of the system.

**Hinglish Explanation**

Jo observe hua aur jo hypothesis hai unko separate bolo.

**Actual Project Implementation**

In `CommentaryWorker.processBatch` — State the observation before listing hypotheses.

**Source Code Reference** — [`backend/src/services/ai/commentary.ts:90–91`](../../backend/src/services/ai/commentary.ts#L90-L91) · `CommentaryWorker.processBatch`

**Code Snippet**

```ts
    const batch = await BallEvent.find(pending).sort({ createdAt: 1 }).limit(8).lean()
    if (!batch.length) return
```

**Why This Approach**

There is no documented root cause or confirmed hosted fix, so the honest result is an open investigation.

**Follow-up Questions**

- **Can you demonstrate a feature without AI?** I would start with a small testable function and explain the contract before coding. For bucket grading I would validate both inputs, map them to ordered indexes and compare their distance. Then I would test all nine pairs and boundaries 5, 6, 10 and 11.
- **What was the hardest technical challenge?** Choose a challenge you genuinely worked through. A strong candidate is the handoff from replay to live delivery. Explain the timeline with sequence 44 racing the history query. Show the sorted drain and cursor guard, then describe your own debugging or validation role.

**Common Mistake** — Claiming quota exhaustion was proven.

## 14.07 · Can you demonstrate a feature without AI?

**Difficulty** — Intermediate · Personalize before speaking

**Interview Answer**

I would start with a small testable function and explain the contract before coding. For bucket grading I would validate both inputs, map them to ordered indexes and compare their distance. Then I would test all nine pairs and boundaries 5, 6, 10 and 11. I would then add one invalid selection and show why two failed index lookups must never be treated as an exact prediction.

**Hinglish Explanation**

Pehle example solve karo phir code aur tests likho.

**Actual Project Implementation**

In `gradeBucket` — Write the nine-case table before opening the implementation.

**Source Code Reference** — [`backend/src/utils/over-bucket.ts:23–24`](../../backend/src/utils/over-bucket.ts#L23-L24) · `gradeBucket`

**Code Snippet**

```ts
  return pick === actual ? 'CORRECT' : Math.abs(pick - actual) === 1 ? 'ADJACENT' : 'INCORRECT'
}
```

**Why This Approach**

This makes independent reasoning observable. Attempt the exercise on paper before using this answer.

**Follow-up Questions**

- **What did you learn about consistency?** Personalize this with a test you ran. One lesson illustrated here is that correctness spans multiple layers. The timer avoids local overlap, conditional writes reject stale state and unique indexes protect persisted identity. Replay repairs a different problem after commit.
- **How did you debug production AI behavior?** The recorded audit separated visible commentary from verified AI output. One hosted sample contained 116 fallback records. I would trace configuration, backlog, provider errors and output validation in that order. Add only the checks you actually performed.

**Common Mistake** — Promising fluency without actually practicing.

## 14.08 · What did you learn about consistency?

**Difficulty** — Intermediate · Personalize before speaking

**Interview Answer**

Personalize this with a test you ran. One lesson illustrated here is that correctness spans multiple layers. The timer avoids local overlap, conditional writes reject stale state and unique indexes protect persisted identity. Replay repairs a different problem after commit. A simple way to demonstrate the distinction is to show how a valid committed delivery can be missing from one browser without being missing from storage.

**Hinglish Explanation**

Har guard ka alag failure case samjho.

**Actual Project Implementation**

In `MatchPersistenceService.persistBallEvent` — Show a failure that one layer alone would not prevent.

**Source Code Reference** — [`backend/src/services/match-persistence.service.ts:448–449`](../../backend/src/services/match-persistence.service.ts#L448-L449) · `MatchPersistenceService.persistBallEvent`

**Code Snippet**

```ts
            __v: match.__v,
            status: 'live',
```

**Why This Approach**

Explain which layer would fail if removed and show the test that convinced you.

**Follow-up Questions**

- **What would you do with another month?** My proposed priority is to establish reliable hosted timing and AI visibility before adding features. I would measure scheduler stages, transaction durations and provider outcomes, then repeat controlled tests with synchronized clocks. Next I would test failover and accessible mobile navigation.
- **Can you demonstrate a feature without AI?** I would start with a small testable function and explain the contract before coding. For bucket grading I would validate both inputs, map them to ordered indexes and compare their distance. Then I would test all nine pairs and boundaries 5, 6, 10 and 11.

**Common Mistake** — Reciting database terminology without an example.

## 14.09 · What would you do with another month?

**Difficulty** — Intermediate · Personalize before speaking

**Interview Answer**

My proposed priority is to establish reliable hosted timing and AI visibility before adding features. I would measure scheduler stages, transaction durations and provider outcomes, then repeat controlled tests with synchronized clocks. Next I would test failover and accessible mobile navigation. For instance, I would define a delivery interval target and measure all observed gaps under a stated load, rather than relying on a single average.

**Hinglish Explanation**

Pehle measured problems solve karo, phir naya feature socho.

**Actual Project Implementation**

In `DemoScheduler.run` — Define a measurable acceptance condition for your first change.

**Source Code Reference** — [`backend/src/simulator/demo-scheduler.ts:36–37`](../../backend/src/simulator/demo-scheduler.ts#L36-L37) · `DemoScheduler.run`

**Code Snippet**

```ts
    const deadline = performance.now() + this.interval
    try {
```

**Why This Approach**

The audit identifies measurable gaps. Adjust priorities to reflect your actual goals and available infrastructure.

**Follow-up Questions**

- **How would you defend a résumé metric?** I would state the workload, environment, measurement boundary and limitations together. The isolated fixture delivered 1150 frames to fifty viewers with no missing or duplicate frames. A separate production sample observed 400 frames. It did not establish the hosted latency bound.
- **What did you learn about consistency?** Personalize this with a test you ran. One lesson illustrated here is that correctness spans multiple layers. The timer avoids local overlap, conditional writes reject stale state and unique indexes protect persisted identity. Replay repairs a different problem after commit.

**Common Mistake** — Reporting a proposed roadmap as shipped work.

## 14.10 · How would you defend a résumé metric?

**Difficulty** — Intermediate · Personalize before speaking

**Interview Answer**

I would state the workload, environment, measurement boundary and limitations together. The isolated fixture delivered 1150 frames to fifty viewers with no missing or duplicate frames. A separate production sample observed 400 frames. It did not establish the hosted latency bound. If asked about the one-second goal I would explain why the production timestamps were insufficient. I would never use a local maximum as a hosted guarantee.

**Hinglish Explanation**

Metric ke saath local ya hosted zaroor bolo.

**Actual Project Implementation**

In `it (fifty viewers, L32)` — Give the viewer count and the measurement boundary together.

**Source Code Reference** — [`backend/load/native.load.test.ts:124–125`](../../backend/load/native.load.test.ts#L124-L125) · `it (fifty viewers, L32)`

**Code Snippet**

```ts
    const missing = viewers.reduce((n,v) => n + expected.filter(seq => !v.received.includes(seq)).length, 0)
    const gaps = commits.slice(1).map((t,i) => t - commits[i]!)
```

**Why This Approach**

Only include results you can trace to evidence. Explain your part in running or reviewing them.

**Follow-up Questions**

- **Did you use AI to build this project?** I used AI assistance and would distinguish my own decisions from generated changes. The history includes a navbar correction and associated tests. The project documents Codex assistance and earlier Copilot use. Describe which suggestions you personally reviewed or rewrote.
- **What would you do with another month?** My proposed priority is to establish reliable hosted timing and AI visibility before adding features. I would measure scheduler stages, transaction durations and provider outcomes, then repeat controlled tests with synchronized clocks. Next I would test failover and accessible mobile navigation.

**Common Mistake** — Advertising guaranteed sub-second delivery at any scale.
