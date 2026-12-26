# Testing and quality assurance

[Study plan](00-study-roadmap.md) · [Next chapter](12-deployment-devops.md) · 10 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## Evidence boundaries

The latest recorded [submission audit](../final-validation-report.md#test-scope-and-side-effects) at this checkout reports 266 backend + 109 frontend + 1 separate native load test = **376 passed**, zero failures and skips. This is dated evidence from 26 December 2026. No new performance run is implied.

| Measure | Isolated run | Hosted probe |
|---|---|---|
| Workload | 50 × 23 balls, 30 replays | 50 × 8 frames, one reconnect |
| Completeness | 1,150 frames with zero missing or duplicates | 400 frames with zero observed gaps or duplicates |
| Latency | 6.89 ms maximum commit-to-client live latency | Unverified due to timestamp semantics and clock offset |
| Cadence | 2,520.14 ms maximum commit gap | A separate stored timestamp sample contained a 9,499 ms gap |

The load fixture creates and drops a temporary database. Never point it at production. The historical baseline later in the report predates the submission audit.

## 11.01 · Which logic would you unit-test first?

**Difficulty** — Intermediate

**Interview Answer**

I would start with calculations that can be checked without a server. The engine suite exercises legal deliveries, zero-ball rates and remaining targets. I would compare 29 and 30 balls and verify the first delivery of the next over. Once arithmetic is stable I would test transitions separately, such as a winning wide, because they combine a change in score with unchanged legal progress.

**Hinglish Explanation**

Pehle maths prove karo, phir network dekho.

**Actual Project Implementation**

In `cricket` — Explain why run rate is special at zero balls.

**Source Code Reference** — [`backend/src/engine/scoring.engine.test.ts:133–134`](../../backend/src/engine/scoring.engine.test.ts#L133-L134) · `cricket`

**Code Snippet**

```ts
  it('uses integer legal deliveries for overs notation', () => {
    expect(legalBallsToOversNotation(14)).toBe(2.2)
```

**Why This Approach**

Small fixtures isolate arithmetic from database and timer failures.

**Follow-up Questions**

- **How do you reproduce random failures?** Inject a repeatable random source and record the starting match state. The simulator suite compares identical seeds. I would also drive values just below and at a probability threshold and check the selected outcome.
- **How do you prove a concurrent duplicate is rejected?** Launch two authenticated requests for the same open opportunity before awaiting either. The API test sorts the results and expects one 201 and one 409. I would also verify the stored count for that owner and target.

**Common Mistake** — Testing only a finished match.

## 11.02 · How do you reproduce random failures?

**Difficulty** — Intermediate

**Interview Answer**

Inject a repeatable random source and record the starting match state. The simulator suite compares identical seeds. I would also drive values just below and at a probability threshold and check the selected outcome. For a failure report I would include the seed, initial state and exact attempt number. The seed alone is insufficient if the preceding match state changes.

**Hinglish Explanation**

Same seed aur same initial state se bug repeat karo.

**Actual Project Implementation**

In `weighted` — Repeat one seed and change only the probability distribution.

**Source Code Reference** — [`backend/src/simulator/simulator.test.ts:68–69`](../../backend/src/simulator/simulator.test.ts#L68-L69) · `weighted`

**Code Snippet**

```ts
  it('produces reproducible outcomes with identical seeds', () => {
    const first = new SeededRandomGenerator(12345)
```

**Why This Approach**

A fixed seed makes regression failures reproducible while multiple scenarios cover different paths.

**Follow-up Questions**

- **How do you prove a concurrent duplicate is rejected?** Launch two authenticated requests for the same open opportunity before awaiting either. The API test sorts the results and expects one 201 and one 409. I would also verify the stored count for that owner and target.
- **Which logic would you unit-test first?** I would start with calculations that can be checked without a server. The engine suite exercises legal deliveries, zero-ball rates and remaining targets. I would compare 29 and 30 balls and verify the first delivery of the next over.

**Common Mistake** — Expecting a tiny sample to match configured percentages.

## 11.03 · How do you prove a concurrent duplicate is rejected?

**Difficulty** — Intermediate

**Interview Answer**

Launch two authenticated requests for the same open opportunity before awaiting either. The API test sorts the results and expects one 201 and one 409. I would also verify the stored count for that owner and target. I would keep the opportunity open during that test so the conflict represents uniqueness. I would exercise deadline closure separately with a controlled gate.

**Hinglish Explanation**

Winner kaun hai matter nahi, ek hi pick save ho.

**Actual Project Implementation**

In `it (concurrent uniqueness, L472)` — Check one success plus one conflict regardless of order.

**Source Code Reference** — [`backend/src/routes/prediction-api.test.ts:481–482`](../../backend/src/routes/prediction-api.test.ts#L481-L482) · `it (concurrent uniqueness, L472)`

**Code Snippet**

```ts
  expect((await Promise.all([over(firstOver), over(firstOver)])).map(r => r.status).sort()).toEqual([201, 409])
  expect(await Prediction.countDocuments({ matchId })).toBe(1)
```

**Why This Approach**

Either request can win so checking a specific response order would make the test flaky.

**Follow-up Questions**

- **How do you test auth response safety?** Assert the exact public keys and verify the password field is absent. The engagement fixture uses Supertest against Express and checks the fan role. A bearer token can then exercise protected negative cases such as a forbidden simulation request.
- **How do you reproduce random failures?** Inject a repeatable random source and record the starting match state. The simulator suite compares identical seeds. I would also drive values just below and at a probability threshold and check the selected outcome.

**Common Mistake** — Sending the requests sequentially.

## 11.04 · How do you test auth response safety?

**Difficulty** — Intermediate

**Interview Answer**

Assert the exact public keys and verify the password field is absent. The engagement fixture uses Supertest against Express and checks the fan role. A bearer token can then exercise protected negative cases such as a forbidden simulation request. I would also verify that a client cannot supply an elevated role. A response that hides the password could still be insecure if it accepts forged privileges.

**Hinglish Explanation**

200 ke saath payload bhi check karo.

**Actual Project Implementation**

In `signup` — Compare top-level keys with nested user fields.

**Source Code Reference** — [`backend/src/routes/engagement.test.ts:43–44`](../../backend/src/routes/engagement.test.ts#L43-L44) · `signup`

**Code Snippet**

```ts
  expect(data.user.password).toBeUndefined()
  return { auth: 'Bearer ' + data.token, body }
```

**Why This Approach**

This catches accidental serialization changes that status-only checks miss.

**Follow-up Questions**

- **How does the UI test simulate a restored session?** The test mocks API boundaries and renders the app with a memory router and real auth provider. It submits the form, checks the greeting and token, unmounts and visits the old profile path. It then checks navigation and logout.
- **How do you prove a concurrent duplicate is rejected?** Launch two authenticated requests for the same open opportunity before awaiting either. The API test sorts the results and expects one 201 and one 409. I would also verify the stored count for that owner and target.

**Common Mistake** — Printing the access token as test evidence.

## 11.05 · How does the UI test simulate a restored session?

**Difficulty** — Intermediate

**Interview Answer**

The test mocks API boundaries and renders the app with a memory router and real auth provider. It submits the form, checks the greeting and token, unmounts and visits the old profile path. It then checks navigation and logout. I would supplement it with a hosted browser check after deployment because the memory router cannot establish whether direct route refreshes work through Vercel.

**Hinglish Explanation**

Component remount aur real browser refresh ka scope alag hai.

**Actual Project Implementation**

In `it (fan session restoration, L58)` — Separate form interaction from the mocked HTTP layer.

**Source Code Reference** — [`frontend/src/pages/dashboard.test.tsx:58–59`](../../frontend/src/pages/dashboard.test.tsx#L58-L59) · `it (fan session restoration, L58)`

**Code Snippet**

```tsx
it('welcomes a fan at home after login and session restoration, then clears the greeting on logout', async () => {
  const user = { id, name: 'Asha Rao', role: 'user', email: 'asha@example.test' }
```

**Why This Approach**

Remounting tests React restoration logic cheaply. Full browser storage policies still need separate coverage.

**Follow-up Questions**

- **How do you verify demo rollover?** Exercise committed legal and illegal attempts, then cross the cycle boundary and restart. The scheduler integration test covers rollover, stop and recovery. I would inspect the physical ID change, first local sequence and continuous public stream.
- **How do you test auth response safety?** Assert the exact public keys and verify the password field is absent. The engagement fixture uses Supertest against Express and checks the fan role. A bearer token can then exercise protected negative cases such as a forbidden simulation request.

**Common Mistake** — Claiming a physical mobile test from jsdom.

## 11.06 · How do you verify demo rollover?

**Difficulty** — Intermediate

**Interview Answer**

Exercise committed legal and illegal attempts, then cross the cycle boundary and restart. The scheduler integration test covers rollover, stop and recovery. I would inspect the physical ID change, first local sequence and continuous public stream. The most revealing assertion is continuity when a new physical match starts. A reset public cursor would make a returning native viewer request the wrong history.

**Hinglish Explanation**

Rollover pe score reset aur stream continuity dono assert karo.

**Actual Project Implementation**

In `it (rollover and recovery, L109)` — Capture the last old frame and first new frame.

**Source Code Reference** — [`backend/src/simulator/demo-scheduler.test.ts:109–110`](../../backend/src/simulator/demo-scheduler.test.ts#L109-L110) · `it (rollover and recovery, L109)`

**Code Snippet**

```ts
it('streams committed legal and illegal deliveries through rollover, stop and restart', async () => {
  const address = server.address()
```

**Why This Approach**

Only testing one innings misses the alias and offset behavior most likely to break reconnects.

**Follow-up Questions**

- **How do you test AI safely?** Control provider outcomes in tests and separate a real developer smoke request from normal CI. The AI suite checks configuration bounds and secret exclusion. I would simulate a rate limit followed by success and check the attempt budget.
- **How does the UI test simulate a restored session?** The test mocks API boundaries and renders the app with a memory router and real auth provider. It submits the form, checks the greeting and token, unmounts and visits the old profile path. It then checks navigation and logout.

**Common Mistake** — Comparing only team names.

## 11.07 · How do you test AI safely?

**Difficulty** — Intermediate

**Interview Answer**

Control provider outcomes in tests and separate a real developer smoke request from normal CI. The AI suite checks configuration bounds and secret exclusion. I would simulate a rate limit followed by success and check the attempt budget. In an outage scenario I would separately assert that the commentary fallback appears, the score keeps advancing and the chat service publishes nothing.

**Hinglish Explanation**

Mock provider se failures test karo, live access alag verify karo.

**Actual Project Implementation**

In `it (configuration safety, L37)` — Inspect recorded metadata for the synthetic secret sentinel.

**Source Code Reference** — [`backend/src/services/ai/ai.service.test.ts:43–44`](../../backend/src/services/ai/ai.service.test.ts#L43-L44) · `it (configuration safety, L37)`

**Code Snippet**

```ts
  expect(JSON.stringify(bad)).not.toContain(secret)
})
```

**Why This Approach**

Mocks give repeatable failure coverage without consuming quota but cannot establish real account access.

**Follow-up Questions**

- **Why keep load tests separate?** The fixture creates an isolated database and runs its own simulator and local server. It measures delivery timing and intentionally exercises reconnects. The audit reports 266 backend, 109 frontend and one separate load test, making 376 passes.
- **How do you verify demo rollover?** Exercise committed legal and illegal attempts, then cross the cycle boundary and restart. The scheduler integration test covers rollover, stop and recovery. I would inspect the physical ID change, first local sequence and continuous public stream.

**Common Mistake** — Using real API keys in unit tests.

## 11.08 · Why keep load tests separate?

**Difficulty** — Intermediate

**Interview Answer**

The fixture creates an isolated database and runs its own simulator and local server. It measures delivery timing and intentionally exercises reconnects. The audit reports 266 backend, 109 frontend and one separate load test, making 376 passes. Its database setup also explains why the production audit used a smaller read-only probe. Reusing a destructive fixture on a hosted database would be unsafe.

**Hinglish Explanation**

Load fixture production database pe kabhi mat chalao.

**Actual Project Implementation**

In `it (fifty viewers, L32)` — Show how the random database name is derived.

**Source Code Reference** — [`backend/load/native.load.test.ts:35–36`](../../backend/load/native.load.test.ts#L35-L36) · `it (fifty viewers, L32)`

**Code Snippet**

```ts
  const db = 'ws_load_' + new Types.ObjectId()
  const uri = new URL(original)
```

**Why This Approach**

Running load beside parallel suites distorts timings. The destructive fixture belongs only on a disposable test server.

**Follow-up Questions**

- **How can all frames arrive and still fail the requirement?** Completeness, order and latency are different assertions. The local test checks the next expected sequence for each viewer. The hosted audit saw 400 frames but creation timestamps and a client clock offset prevented a reliable one-way bound.
- **How do you test AI safely?** Control provider outcomes in tests and separate a real developer smoke request from normal CI. The AI suite checks configuration bounds and secret exclusion. I would simulate a rate limit followed by success and check the attempt budget.

**Common Mistake** — Counting focused subsets twice.

## 11.09 · How can all frames arrive and still fail the requirement?

**Difficulty** — Intermediate

**Interview Answer**

Completeness, order and latency are different assertions. The local test checks the next expected sequence for each viewer. The hosted audit saw 400 frames but creation timestamps and a client clock offset prevented a reliable one-way bound. I would define the timing boundary before collecting data. Local commit-to-client timing is different from comparing a stored creation timestamp against a remote clock.

**Hinglish Explanation**

Sab balls milna aur time par milna alag checks hain.

**Actual Project Implementation**

In `it (fifty viewers, L32)` — Label the timestamp source for each measurement.

**Source Code Reference** — [`backend/load/native.load.test.ts:86–87`](../../backend/load/native.load.test.ts#L86-L87) · `it (fifty viewers, L32)`

**Code Snippet**

```ts
        if (type !== 'ball' || seq !== viewer.received.length + 1) errors.push('Unexpected frame ' + seq)
        viewer.received.push(seq)
```

**Why This Approach**

A correct sequence says nothing about how late individual viewers received it.

**Follow-up Questions**

- **Design a regression for out-of-order delivery.** Start with sequence ten and inject twelve before eleven. The history reader expects the next contiguous position. I would test a missing eleven, an identical repeated ten and a conflicting event ID, then inspect the resulting sync state.
- **Why keep load tests separate?** The fixture creates an isolated database and runs its own simulator and local server. It measures delivery timing and intentionally exercises reconnects. The audit reports 266 backend, 109 frontend and one separate load test, making 376 passes.

**Common Mistake** — Inferring a latency guarantee from zero loss.

## 11.10 · Design a regression for out-of-order delivery.

**Difficulty** — Intermediate

**Interview Answer**

Start with sequence ten and inject twelve before eleven. The history reader expects the next contiguous position. I would test a missing eleven, an identical repeated ten and a conflicting event ID, then inspect the resulting sync state. I would end the test with a successful manual retry and verify the recovered view. That tests whether the fan can actually escape the error state.

**Hinglish Explanation**

Duplicate ignore karo, gap ko visible rakho.

**Actual Project Implementation**

In `recoverHistory` — State exactly when to request a new snapshot.

**Source Code Reference** — [`frontend/src/services/match-recovery.service.ts:32–33`](../../frontend/src/services/match-recovery.service.ts#L32-L33) · `recoverHistory`

**Code Snippet**

```ts
        throw new Error('History gap')
      }
```

**Why This Approach**

These cases separate harmless repetition from inconsistent evidence that needs repair.

**Follow-up Questions**

- **Which logic would you unit-test first?** I would start with calculations that can be checked without a server. The engine suite exercises legal deliveries, zero-ball rates and remaining targets. I would compare 29 and 30 balls and verify the first delivery of the next over.
- **How can all frames arrive and still fail the requirement?** Completeness, order and latency are different assertions. The local test checks the next expected sequence for each viewer. The hosted audit saw 400 frames but creation timestamps and a client clock offset prevented a reliable one-way bound.

**Common Mistake** — Sorting a partial list and assuming completeness.
