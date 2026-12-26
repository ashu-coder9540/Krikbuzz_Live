# Fifteen files to defend on screen

[Questions](01-top-30-questions.md) · [Flow diagrams](03-end-to-end-feature-flows.md)

Start with the purpose, then point to a decision and its failure path. Do not read imports aloud. These are selected lines from revision 074e059, with the original file module specifiers. A .js import in TypeScript backend source refers to the runtime module after compilation.

| Minutes in a code tour | Route to trace |
|---|---|
| 0–5 | Files 1–5. Generate, validate, commit and dispatch one delivery. |
| 5–9 | Files 6–9. Separate native replay from React room recovery. |
| 9–15 | Files 10–13. Lock an over, grade the result and rank the fan. |
| 15–18 | Files 14–15. Show two different Gemini failure policies. |
| 18–20 | Defend one edge case using the audit. |

For a chat-specific prompt, substitute the [moderation flow](03-end-to-end-feature-flows.md#6-chat-moderation) for the last AI example. For identity, open Q16 and the authentication section of the architecture sheet.

## 1. [backend/src/simulator/demo-scheduler.ts](../../backend/src/simulator/demo-scheduler.ts)

**Read first** — `DemoScheduler.start / run / stop`

**Input → output** — Tick interval and current cycle → serial delivery attempts

**Import map** — `../services/match-persistence.service.js`, `../services/demo-match.service.js`, `./match-simulator.js`, `./random-generator.js`, `./simulation-publisher.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Recover before ticking and rearm only after completion. A consistency conflict stops the scheduler. Transient failures discard cached state for recovery.

- [L36](../../backend/src/simulator/demo-scheduler.ts#L36) Record the next due time before awaits.

  ```ts
  const deadline = performance.now() + this.interval
  ```

- [L39](../../backend/src/simulator/demo-scheduler.ts#L39) Skip generation during bootstrap or after stop.

  ```ts
  if (!initial && this.running) {
  ```

- [L41](../../backend/src/simulator/demo-scheduler.ts#L41) Wait for exactly one attempt in this tick.

  ```ts
  const result = await this.simulator.runOneDelivery(id)
  ```

**Evaluator challenge** — Time one tick from its deadline. Write down where transient failure and a cursor conflict diverge. Q10.

## 2. [backend/src/simulator/match-simulator.ts](../../backend/src/simulator/match-simulator.ts)

**Read first** — `MatchSimulator.runOneDelivery`

**Input → output** — Match ID → committed delivery or null

**Import map** — `../services/match-persistence.service.js`, `./random-generator.js`, `./ball-generator.js`, `./probability.config.js`, `./simulation-publisher.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Ask for prepared state, generate the ball, persist and publish lifecycle events. A persistence exception escapes to the scheduling layer.

- [L29](../../backend/src/simulator/match-simulator.ts#L29) Await persistence before notification.

  ```ts
  const committed = await this.persistence.persistBallEvent(matchId, event, this.intervalMs)
  ```

- [L30](../../backend/src/simulator/match-simulator.ts#L30) End without publishing if nothing committed.

  ```ts
  if (!committed) return null
  ```

- [L32](../../backend/src/simulator/match-simulator.ts#L32) Invoke the optional publisher.

  ```ts
  this.publisher?.({
  ```

- [L33](../../backend/src/simulator/match-simulator.ts#L33) Label the event for subscribers.

  ```ts
  type: 'ball.committed',
  ```

**Evaluator challenge** — Locate the gap between preparation and persistence. If an admin pauses here, say which layer rechecks status. Q05.

## 3. [backend/src/engine/scoring.engine.ts](../../backend/src/engine/scoring.engine.ts)

**Read first** — `applyBallEvent`

**Input → output** — Match snapshot and event → new score and completion flags

**Import map** — `../types/cricket.types.js`, `./event-validator.js`, `./innings.engine.js`, `./match-result.engine.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Clone, update statistics, rotate strike, then decide over and innings transitions. Missing current innings raises an invalid state error.

- [L106](../../backend/src/engine/scoring.engine.ts#L106) Gate legal progress separately from runs.

  ```ts
  if (event.isLegalDelivery) {
  ```

- [L107](../../backend/src/engine/scoring.engine.ts#L107) Advance the innings count.

  ```ts
  innings.legalBalls += 1
  ```

- [L108](../../backend/src/engine/scoring.engine.ts#L108) Charge one legal ball to the bowler.

  ```ts
  bowler.legalBalls += 1
  ```

- [L109](../../backend/src/engine/scoring.engine.ts#L109) Advance the current over count.

  ```ts
  innings.currentOverLegalBalls += 1
  ```

**Evaluator challenge** — Use named batters. Predict the striker before reading the end-of-over branch. Q06.

## 4. [backend/src/services/match-persistence.service.ts](../../backend/src/services/match-persistence.service.ts)

**Read first** — `MatchPersistenceService.prepareDelivery / persistBallEvent`

**Input → output** — Physical ID and generated event → committed result or null

**Import map** — `../config/env.js`, `../config/prediction.config.js`, `../utils/over-bucket.js`, `./opportunity.service.js`, `mongoose`. Follow the module specifiers as written in the source.

**Execution and failure path** — Close eligible windows before generation. On persistence check stable identity and live state, score, conditionally update Match and insert BallEvent. Stale position raises a version conflict.

- [L448](../../backend/src/services/match-persistence.service.ts#L448) Match the version originally read.

  ```ts
  __v: match.__v,
  ```

- [L449](../../backend/src/services/match-persistence.service.ts#L449) Exclude a concurrently paused match.

  ```ts
  status: 'live',
  ```

- [L450](../../backend/src/services/match-persistence.service.ts#L450) Require the previously observed sequence.

  ```ts
  lastEventSequence: match.lastEventSequence,
  ```

**Evaluator challenge** — Find three distinct defenses against stale state and explain which one handles an old position. Q07.

## 5. [backend/src/simulator/simulation-runtime.ts](../../backend/src/simulator/simulation-runtime.ts)

**Read first** — `publish / demoScheduler / simulationManager`

**Input → output** — Simulation event → downstream signals

**Import map** — `../services/ai/commentary.js`, `../sockets/native-stream.js`, `../services/settlement-worker.js`, `../config/env.js`, `../services/match-persistence.service.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Bind runtime dependencies and route successful events. The simulation error branch logs a bounded reason and returns early.

- [L23](../../backend/src/simulator/simulation-runtime.ts#L23) Notify reconciliation of possible work.

  ```ts
  settlementWorker.signal(event)
  ```

- [L24](../../backend/src/simulator/simulation-runtime.ts#L24) Send typed match updates.

  ```ts
  matchBroadcaster.publish(event)
  ```

- [L25](../../backend/src/simulator/simulation-runtime.ts#L25) Forward to the native delivery filter.

  ```ts
  nativeStream.publish(event)
  ```

- [L26](../../backend/src/simulator/simulation-runtime.ts#L26) Wake commentary only for ball commits.

  ```ts
  if (event.type === 'ball.committed') commentaryWorker.signal()
  ```

**Evaluator challenge** — Point to the boundary beyond which a crash can lose a signal but cannot uncommit a ball. Q28.

## 6. [backend/src/sockets/native-stream.ts](../../backend/src/sockets/native-stream.ts)

**Read first** — `NativeStream.attach / recover / send / close`

**Input → output** — HTTP upgrade and cursor → ordered native frames

**Import map** — `node:http`, `node:stream`, `node:timers/promises`, `ws`, `../config/env.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Validate origin and cursor, buffer during replay and close peers under backpressure. Teardown removes the HTTP handler and closes connections.

- [L33](../../backend/src/sockets/native-stream.ts#L33) Capture the persisted upper bound.

  ```ts
  const end = await highWater(id)
  ```

- [L49](../../backend/src/sockets/native-stream.ts#L49) Sort buffered sequences and send through the duplicate guard.

  ```ts
  for (const [seq, data] of [...peer.pending!].sort(([a], [b]) => a - b)) send(peer, seq, data)
  ```

- [L50](../../backend/src/sockets/native-stream.ts#L50) Switch to direct live delivery without another await.

  ```ts
  peer.pending = undefined
  ```

**Evaluator challenge** — Draw a peer transitioning from pending map to direct sends. Explain why no await matters. Q12–13.

## 7. [backend/src/services/ball-stream.ts](../../backend/src/services/ball-stream.ts)

**Read first** — `highWater / replay / listBalls`

**Input → output** — Match identifier and exclusive cursor → async sequence or streamed JSON

**Import map** — `node:stream`, `node:stream/promises`, `express`, `../models/ball-event.model.js`, `../models/match.model.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Read the committed head and page toward it. A missing row or hole aborts history. A failure after headers cannot be represented as a normal JSON error.

- [L51](../../backend/src/services/ball-stream.ts#L51) Bound the page and query duration and skip document hydration.

  ```ts
  const rows = await query.limit(128).maxTimeMS(5000).lean()
  ```

- [L54](../../backend/src/services/ball-stream.ts#L54) Select public or local numbering.

  ```ts
  const seq = id === 'demo' ? row.streamSequence : row.sequenceNumber
  ```

- [L55](../../backend/src/services/ball-stream.ts#L55) Fail on a non-contiguous record.

  ```ts
  if (seq !== cursor + 1) throw new AppError('Ball sequence gap', 503)
  ```

- [L56](../../backend/src/services/ball-stream.ts#L56) Advance only after checking continuity.

  ```ts
  cursor = seq
  ```

**Evaluator challenge** — Contrast local and stream sequences. Explain what a partial HTTP response means when history fails after headers. Q08.

## 8. [frontend/src/services/match-subscription.service.ts](../../frontend/src/services/match-subscription.service.ts)

**Read first** — `createRoom / subscribe`

**Input → output** — Socket, match ID and observer → unsubscribe function

**Import map** — `../types/socket.types`, `../utils/liveMatchReducer`, `./match-recovery.service`. Follow the module specifiers as written in the source.

**Execution and failure path** — Create or reuse a room. Reconcile snapshot and buffered events, signal failures and allow retry. Subscriber cleanup waits briefly for immediate reacquisition.

- [L176](../../frontend/src/services/match-subscription.service.ts#L176) Defer cleanup by one microtask.

  ```ts
  queueMicrotask(() => {
  ```

- [L177](../../frontend/src/services/match-subscription.service.ts#L177) Check both listener count and room identity.

  ```ts
  if (!room.listeners.size && rooms.get(id) === room) {
  ```

- [L178](../../frontend/src/services/match-subscription.service.ts#L178) Remove the old map entry.

  ```ts
  rooms.delete(id)
  ```

- [L179](../../frontend/src/services/match-subscription.service.ts#L179) Release socket handlers and room resources.

  ```ts
  room.close()
  ```

**Evaluator challenge** — Explain how the room rejects a baseline older than dropped traffic. Q14.

## 9. [frontend/src/hooks/useLiveMatch.ts](../../frontend/src/hooks/useLiveMatch.ts)

**Read first** — `useLiveMatch`

**Input → output** — Optional ID and card requirement → renderable view

**Import map** — `react`, `../services/match-subscription.service`, `./useSocket`. Follow the module specifiers as written in the source.

**Execution and failure path** — Normalize the ID and subscribe to the external room store. Expose retry and synchronization state to components instead of throwing on a lost room.

- [L7](../../frontend/src/hooks/useLiveMatch.ts#L7) Normalize input or supply empty ID.

  ```ts
  const id = matchId?.trim().toLowerCase() ?? ''
  ```

- [L8](../../frontend/src/hooks/useLiveMatch.ts#L8) Memoize registration for these dependencies.

  ```ts
  const listen = useCallback((notify: () => void) => subscribe(socket, id, notify, withCard), [socket, id, withCard])
  ```

- [L9](../../frontend/src/hooks/useLiveMatch.ts#L9) Read a synchronized external snapshot.

  ```ts
  const view = useSyncExternalStore(listen, () => readRoom(id))
  ```

**Evaluator challenge** — Show which parts are React state and which live in the shared external store. Q15.

## 10. [backend/src/services/prediction.service.ts](../../backend/src/services/prediction.service.ts)

**Read first** — `submitOver / admit / personal`

**Input → output** — Verified owner and bucket → personal prediction DTO

**Import map** — `mongoose`, `./demo-match.service.js`, `../utils/over-bucket.js`, `../models/ball-event.model.js`, `../validators/prediction-request.validator.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Pin cycle, locate the opportunity and validate evidence. The gate write and pick insertion share a session. Closed or duplicate picks return conflict.

- [L121](../../backend/src/services/prediction.service.ts#L121) Match identity and open status.

  ```ts
  _id: window._id, matchId, predictionType, opportunityKey, status: 'OPEN',
  ```

- [L123](../../backend/src/services/prediction.service.ts#L123) Enforce inclusive opening and exclusive closing.

  ```ts
  $expr: { $and: [{ $lte: ['$opensAt', '$$NOW'] }, { $lt: ['$$NOW', '$closesAt'] }] },
  ```

- [L124](../../backend/src/services/prediction.service.ts#L124) Write admission count and authoritative timestamp.

  ```ts
  }, [{ $set: { admissionCount: { $add: ['$admissionCount', 1] }, updatedAt: '$$NOW' } }],
  ```

- [L126](../../backend/src/services/prediction.service.ts#L126) Reject when the predicate matched nothing.

  ```ts
  if (!admitted) throw new AppError('Prediction window closed', 409)
  ```

**Evaluator challenge** — Translate API over nine to the internal index and locate the write that conflicts with closure. Q17.

## 11. [backend/src/services/prediction-outcome.ts](../../backend/src/services/prediction-outcome.ts)

**Read first** — `deliveryOutcome / resolveOutcome`

**Input → output** — Opportunity and stored evidence → pending, resolved or void

**Import map** — `../utils/over-bucket.js`, `../models/ball-event.model.js`, `../models/match.model.js`, `../types/cricket.types.js`, `../types/prediction.types.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Select the relevant match and branch by target type. Missing committed evidence raises an error. Incomplete final overs are void.

- [L64](../../backend/src/services/prediction-outcome.ts#L64) Check both attempt sequence and expected legal position.

  ```ts
  if (ball.sequenceNumber !== first.sequenceNumber + i || ball.ballNumber !== legal + 1) {
  ```

- [L67](../../backend/src/services/prediction-outcome.ts#L67) Validate the stored delivery attributes.

  ```ts
  deliveryOutcome(ball)
  ```

- [L68](../../backend/src/services/prediction-outcome.ts#L68) Sum team runs including extras.

  ```ts
  actualRuns += ball.totalRuns
  ```

- [L69](../../backend/src/services/prediction-outcome.ts#L69) Advance only for legal attempts.

  ```ts
  if (ball.isLegalDelivery) legal++
  ```

**Evaluator challenge** — Contrast an incomplete chase with missing records in a supposedly complete over. Q18.

## 12. [backend/src/services/prediction-evaluation.service.ts](../../backend/src/services/prediction-evaluation.service.ts)

**Read first** — `settle / PredictionEvaluator.evaluate`

**Input → output** — Resolved window and pending IDs → committed grade and notification

**Import map** — `mongoose`, `../utils/over-bucket.js`, `../models/prediction.model.js`, `../models/prediction-opportunity.model.js`, `../sockets/prediction-notifications.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Resolve the target and read pending picks in batches of 25 by default. Inconsistent metadata fails validation. A notification failure leaves the committed result intact.

- [L28](../../backend/src/services/prediction-evaluation.service.ts#L28) Require pending status on save.

  ```ts
  pick.$where = { status: 'PENDING' }
  ```

- [L32](../../backend/src/services/prediction-evaluation.service.ts#L32) Calculate points from frozen terms.

  ```ts
  pick.pointsAwarded = bucketPoints(status, window)
  ```

- [L34](../../backend/src/services/prediction-evaluation.service.ts#L34) Save the grade inside the transaction.

  ```ts
  await pick.save({ session })
  ```

- [L35](../../backend/src/services/prediction-evaluation.service.ts#L35) Record the ledger entry on the same session.

  ```ts
  const ledger = await recordGrade(pick, window.scoringVersion, session)
  ```

**Evaluator challenge** — Separate grade persistence, ledger persistence and notification. State which operations share a session. Q19.

## 13. [backend/src/services/leaderboard.service.ts](../../backend/src/services/leaderboard.service.ts)

**Read first** — `leaderboard`

**Input → output** — Global or match scope and page or user → ranked DTOs

**Import map** — `mongoose`, `../models/match.model.js`, `../models/points-ledger.model.js`, `../models/prediction.model.js`, `../models/user.model.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Group activity and ledger separately, combine by user, rank and then project the requested subset. Inactive personal results use null rank and zero totals.

- [L79](../../backend/src/services/leaderboard.service.ts#L79) Compute competition rank on points alone.

  ```ts
  { $setWindowFields: { sortBy: { totalPoints: -1 }, output: { rank: { $rank: {} } } } },
  ```

- [L80](../../backend/src/services/leaderboard.service.ts#L80) Split into totals and item branches.

  ```ts
  { $facet: {
  ```

- [L83](../../backend/src/services/leaderboard.service.ts#L83) Apply page or owner selection.

  ```ts
  ...selection,
  ```

- [L85](../../backend/src/services/leaderboard.service.ts#L85) Project only the display name from the account lookup.

  ```ts
  pipeline: [{ $project: { name: 1, _id: 0 } }], as: 'account' } },
  ```

**Evaluator challenge** — Use a two-prediction example to explain why a join could count one award twice. Q20.

## 14. [backend/src/services/ai/commentary.ts](../../backend/src/services/ai/commentary.ts)

**Read first** — `CommentaryWorker.processBatch / generateLines / grounded`

**Input → output** — Pending deliveries → validated or fallback patches

**Import map** — `zod`, `../../config/env.js`, `../../models/ball-event.model.js`, `../../types/cricket.types.js`, `../../sockets/socket-server.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Read oldest eligible rows, claim them, generate a batch and conditionally finish each lease. Invalid wording retains deterministic text.

- [L95](../../backend/src/services/ai/commentary.ts#L95) Match only an eligible pending row.

  ```ts
  const claim = await BallEvent.updateOne({ ...pending, _id: row._id },
  ```

- [L96](../../backend/src/services/ai/commentary.ts#L96) Set its temporary lease and increment attempts.

  ```ts
  { $set: { commentaryLease: lease }, $inc: { commentaryAttempts: 1 } })
  ```

- [L97](../../backend/src/services/ai/commentary.ts#L97) Process only successfully claimed rows.

  ```ts
  if (claim.modifiedCount) claimed.push(row)
  ```

**Evaluator challenge** — Distinguish a row being pending, claimed and finalized as fallback. Q21–22.

## 15. [backend/src/services/ai/ask.ts](../../backend/src/services/ai/ask.ts)

**Read first** — `askMatch / fact`

**Input → output** — Physical match ID and question → verified string

**Import map** — `zod`, `../../engine/cricket-calculations.js`, `../../models/match.model.js`, `../../models/ball-event.model.js`, `../scorecard.service.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Normalize intent, read a versioned scorecard and calculate facts. Unsupported questions return unavailable. Changed evidence triggers a fresh calculation.

- [L90](../../backend/src/services/ai/ask.ts#L90) Check both version and delivery position.

  ```ts
  if (!await Match.exists({ _id: id, __v: card.matchVersion, lastEventSequence: card.lastEventSequence })) {
  ```

- [L91](../../backend/src/services/ai/ask.ts#L91) Recompute facts from the current card.

  ```ts
  const latest = await fact(await cards.getScorecard(id), intent)
  ```

- [L94](../../backend/src/services/ai/ask.ts#L94) Accept only a supplied choice or use the verified answer.

  ```ts
  const verified = result.ok && choices.includes(result.value.answer) ? result.value.answer : answer
  ```

**Evaluator challenge** — Find the point at which a new delivery during model generation invalidates an answer. Q23.
