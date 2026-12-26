# 25 source files to master

[Study plan](00-study-roadmap.md) · [Speaking scripts](16-project-introduction-scripts.md)

Read in order for startup and identity (1–5), a delivery (6–12), network to React (13–18), grading (19–22) and AI (23–25). The code lines are selected checkpoints. Use each link for its surrounding control flow. For every exercise, predict the failure, change only a practice branch and write a regression assertion.

## 1. [backend/src/server.ts](../../backend/src/server.ts)

**Read first** — `startServer / shutdown`

**Input → output** — Environment and signals → one listener or orderly exit

**Import map** — `node:http`, `mongoose`, `./services/ai/commentary.js`, `./services/settlement-worker.js`, `./models/chat-message.model.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Connect, initialize indexes and recover the demo. On termination stop producers before storage. A failed index initialization disconnects MongoDB.

- [L124](../../backend/src/server.ts#L124) Build the HTTP transport around Express.

  ```ts
  httpServer = createServer(app)
  ```

- [L125](../../backend/src/server.ts#L125) Bind Socket.IO to the existing server.

  ```ts
  initializeSocketServer(httpServer)
  ```

- [L126](../../backend/src/server.ts#L126) Give the same server to the native upgrade handler.

  ```ts
  nativeStream.attach(httpServer)
  ```

**Interview** — Why share a port? Draw the current deployment.

**Practice** — Add an isolated startup test where index creation fails and assert no listener starts.

## 2. [backend/src/app.ts](../../backend/src/app.ts)

**Read first** — `app`

**Input → output** — Incoming HTTP request → routed response

**Import map** — `node:net`, `./routes/engagement.routes.js`, `cors`, `express`, `express-rate-limit`. Follow the module specifiers as written in the source.

**Execution and failure path** — Apply headers, origin policy and JSON parsing. Route groups run after the common limiter. Unknown routes and errors end in separate handlers.

- [L57](../../backend/src/app.ts#L57) Count API requests before dispatch.

  ```ts
  app.use('/api', apiRateLimiter)
  ```

- [L58](../../backend/src/app.ts#L58) Allow health routes to match.

  ```ts
  app.use('/api', healthRouter)
  ```

- [L59](../../backend/src/app.ts#L59) Mount login and registration under their prefix.

  ```ts
  app.use('/api/auth', authRouter)
  ```

**Interview** — Can health requests be throttled? Why does Express middleware order matter?

**Practice** — Write a Supertest case for allowed-origin preflight and compare a foreign origin.

## 3. [backend/src/middleware/auth.middleware.ts](../../backend/src/middleware/auth.middleware.ts)

**Read first** — `authenticate / authorizeRoles`

**Input → output** — Bearer request → authenticated request or rejection

**Import map** — `express`, `../models/user.model.js`, `../utils/AppError.js`, `../utils/jwt.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Verify the header and JWT before loading the user. Pass errors through next. The subsequent role guard can still return forbidden.

- [L39](../../backend/src/middleware/auth.middleware.ts#L39) Find the current account from the verified subject.

  ```ts
  const user = await User.findById(result.payload.sub).exec()
  ```

- [L42](../../backend/src/middleware/auth.middleware.ts#L42) Signal a 401 for a deleted user.

  ```ts
  next(new AppError('Authenticated user no longer exists', 401))
  ```

- [L46](../../backend/src/middleware/auth.middleware.ts#L46) Attach the loaded account before advancing.

  ```ts
  ;(request as AuthenticatedRequest).user = user
  ```

**Interview** — When should an API return 403? Why read the user again after JWT verification?

**Practice** — Test a token for a user removed from an isolated fixture.

## 4. [backend/src/utils/jwt.ts](../../backend/src/utils/jwt.ts)

**Read first** — `generateAccessToken / verifyAccessToken`

**Input → output** — User identity → signed token → tagged verification result

**Import map** — `jsonwebtoken`, `jsonwebtoken`, `../config/env.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Sign a limited payload with configurable expiry. After verification check claim types. The catch distinguishes expired and other invalid tokens.

- [L39](../../backend/src/utils/jwt.ts#L39) Verify the supplied token using the configured secret.

  ```ts
  const payload = jwt.verify(token, env.JWT_SECRET, {
  ```

- [L40](../../backend/src/utils/jwt.ts#L40) Restrict the signing algorithm.

  ```ts
  algorithms: ['HS256'],
  ```

- [L41](../../backend/src/utils/jwt.ts#L41) Require the application issuer.

  ```ts
  issuer: 'krikbuzz-live',
  ```

**Interview** — What differs between verifying and decoding? What does the JWT contain?

**Practice** — Add an incorrect issuer test using a synthetic test secret.

## 5. [backend/src/sockets/socket-auth.ts](../../backend/src/sockets/socket-auth.ts)

**Read first** — `authenticateSocket / bindSocketSession / authorizeSocketEvent`

**Input → output** — Handshake credentials → guest or verified socket identity

**Import map** — `../models/user.model.js`, `../utils/jwt.js`, `./socket-server.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Read credentials, verify token and account, then bind expiry and private membership. Invalid credentials reject the connection.

- [L15](../../backend/src/sockets/socket-auth.ts#L15) Capture the handshake credential object.

  ```ts
  const auth = socket.handshake.auth
  ```

- [L16](../../backend/src/sockets/socket-auth.ts#L16) Clear it from the handshake field.

  ```ts
  socket.handshake.auth = {}
  ```

- [L18](../../backend/src/sockets/socket-auth.ts#L18) Continue as guest only when no token property exists.

  ```ts
  if (!auth || !Object.hasOwn(auth, 'token')) return next()
  ```

**Interview** — Why reject an empty string? How do guest and invalid socket connections differ?

**Practice** — Compare omitted, empty and expired credentials in three tests.

## 6. [backend/src/simulator/demo-scheduler.ts](../../backend/src/simulator/demo-scheduler.ts)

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

**Interview** — What if work takes longer than the interval? How does a new demo begin?

**Practice** — Inject a slow tick and assert maximum active deliveries equals one.

## 7. [backend/src/services/demo-match.service.ts](../../backend/src/services/demo-match.service.ts)

**Read first** — `ensureDemo / latestDemo / squad`

**Input → output** — Persisted match and stream tail → current cycle

**Import map** — `../data/cricket-seed.data.js`, `../models/match.model.js`, `../models/team.model.js`, `../models/player.model.js`, `../models/ball-event.model.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Read the newest cycle and verify the event count and stream mapping. Create or resume only if evidence agrees. Throw DemoConflict on mismatch.

- [L40](../../backend/src/services/demo-match.service.ts#L40) Resolve the latest physical match.

  ```ts
  let match = await latestDemo()
  ```

- [L41](../../backend/src/services/demo-match.service.ts#L41) Take its immutable offset or zero.

  ```ts
  const previous = match?.demoOffset ?? 0
  ```

- [L42](../../backend/src/services/demo-match.service.ts#L42) Calculate expected public head from local progress.

  ```ts
  const cursor = previous + (match?.lastEventSequence ?? 0)
  ```

**Interview** — Why inspect the stream tail too? How does a permanent URL survive a new match?

**Practice** — Seed a mismatched offset in a new disposable fixture and expect a conflict.

## 8. [backend/src/simulator/ball-generator.ts](../../backend/src/simulator/ball-generator.ts)

**Read first** — `generateBallOutcome / generateBallEvent`

**Input → output** — Scoring state, probability weights and RNG → delivery

**Import map** — `../types/cricket.types.js`, `../engine/event-validator.js`, `./probability.config.js`, `./random-generator.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Select the active innings, draw a category and assign participants and extras. Reject absent active state or unavailable striker.

- [L37](../../backend/src/simulator/ball-generator.ts#L37) Iterate weighted entries in order.

  ```ts
  for (const [outcome, probability] of entries) {
  ```

- [L38](../../backend/src/simulator/ball-generator.ts#L38) Advance the cumulative threshold.

  ```ts
  cumulative += probability
  ```

- [L39](../../backend/src/simulator/ball-generator.ts#L39) Select the first threshold above the roll.

  ```ts
  if (roll < cumulative) return outcome
  ```

**Interview** — What happens exactly on a threshold? Which extras can the generator emit?

**Practice** — Write a fake RNG that returns a boundary value and verify the next interval.

## 9. [backend/src/engine/scoring.engine.ts](../../backend/src/engine/scoring.engine.ts)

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

**Interview** — Why are three counters needed? Why use TypeScript across the stack?

**Practice** — Test a wide followed by a legal dot at five balls.

## 10. [backend/src/services/match-persistence.service.ts](../../backend/src/services/match-persistence.service.ts)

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

**Interview** — What if insertion fails after the update? Where is the source of truth?

**Practice** — Inject a failed insert and verify no score change and no published delivery.

## 11. [backend/src/simulator/match-simulator.ts](../../backend/src/simulator/match-simulator.ts)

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

**Interview** — How do you test this without sockets? Why separate the simulator and persistence service?

**Practice** — Supply a publisher spy and persistence stub that returns null.

## 12. [backend/src/simulator/simulation-runtime.ts](../../backend/src/simulator/simulation-runtime.ts)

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

**Interview** — What could be lost during a crash? Which signals run after commit?

**Practice** — Record the order of downstream calls with spies and check error events bypass them.

## 13. [backend/src/sockets/native-stream.ts](../../backend/src/sockets/native-stream.ts)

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

**Interview** — Where is the replay race avoided? How does HTTP become a native WebSocket?

**Practice** — Inject the high-water event into pending and history, then assert one copy.

## 14. [backend/src/services/ball-stream.ts](../../backend/src/services/ball-stream.ts)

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

**Interview** — What happens with since equal to head? What problem does a returning fan face?

**Practice** — Test empty history and a gap just beyond the first page.

## 15. [backend/src/sockets/socket-server.ts](../../backend/src/sockets/socket-server.ts)

**Read first** — `initializeSocketServer / closeSocketServer`

**Input → output** — HTTP server and client events → room membership and acknowledgments

**Import map** — `node:http`, `./prediction-notifications.js`, `socket.io`, `zod`, `../config/env.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Authenticate once per connection. Validate requested IDs, deduplicate concurrent joins and cap subscriptions. Reject missing matches and return structured failures.

- [L260](../../backend/src/sockets/socket-server.ts#L260) Derive the room from a validated identifier.

  ```ts
  const room = matchRoomName(matchId)
  ```

- [L261](../../backend/src/sockets/socket-server.ts#L261) Detect an already subscribed socket.

  ```ts
  if (socket.data.matchSubscriptions.has(matchId)) {
  ```

- [L266](../../backend/src/sockets/socket-server.ts#L266) Look for an unfinished join.

  ```ts
  const pending = socket.data.matchJoinPromises.get(matchId)
  ```

- [L268](../../backend/src/sockets/socket-server.ts#L268) Await its existing result.

  ```ts
  const joined = await pending
  ```

**Interview** — What if a leave races the join? Why support Socket.IO and native WebSocket together?

**Practice** — Hold the match lookup and test duplicate join acknowledgments.

## 16. [frontend/src/services/match-subscription.service.ts](../../frontend/src/services/match-subscription.service.ts)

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

**Interview** — Why compare object identity? How is React recovery different from native replay?

**Practice** — Mount two consumers, remove one, then remount the last in StrictMode.

## 17. [frontend/src/utils/liveMatchReducer.ts](../../frontend/src/utils/liveMatchReducer.ts)

**Read first** — `snapshot / applyEvent`

**Input → output** — Prior view and typed event → immutable next view

**Import map** — `../services/match.service`, `../types/scorecard.types`, `../types/socket.types`. Follow the module specifiers as written in the source.

**Execution and failure path** — Merge bounded history, reject repeated deliveries and flag missing sequences. Recovery is delegated to the room service.

- [L67](../../frontend/src/utils/liveMatchReducer.ts#L67) Ignore a previously seen event kind at this position.

  ```ts
  if (seen.includes(event.type)) return match
  ```

- [L69](../../frontend/src/utils/liveMatchReducer.ts#L69) Check historical event identity.

  ```ts
  match.history.some(row => row.eventId === event.payload.eventId))) return match
  ```

- [L74](../../frontend/src/utils/liveMatchReducer.ts#L74) Mark a jump beyond the next contiguous position.

  ```ts
  needsResync: match.needsResync || (seq !== null && seq > match.lastContiguousSequence + 1)
  ```

**Interview** — Can two event types share one sequence? How can the UI detect a missing ball?

**Practice** — Deliver score before ball and assert exactly one history entry.

## 18. [frontend/src/hooks/useLiveMatch.ts](../../frontend/src/hooks/useLiveMatch.ts)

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

**Interview** — What changes when a card needs details? Why are hooks and services separate?

**Practice** — Test switching IDs while an earlier reconciliation is pending.

## 19. [backend/src/services/prediction.service.ts](../../backend/src/services/prediction.service.ts)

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

**Interview** — Why update a counter at all? Why build interactive predictions?

**Practice** — Race closure against admission in an isolated transaction test.

## 20. [backend/src/services/prediction-outcome.ts](../../backend/src/services/prediction-outcome.ts)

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

**Interview** — Why are adjacent rows allowed to share ballNumber? How do extras affect a bucket?

**Practice** — Test a wide and no-ball before six legal dots.

## 21. [backend/src/services/prediction-evaluation.service.ts](../../backend/src/services/prediction-evaluation.service.ts)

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

**Interview** — How do competing workers behave? Where does notification failure go?

**Practice** — Throw from the ledger operation and assert the pick is still pending.

## 22. [backend/src/services/leaderboard.service.ts](../../backend/src/services/leaderboard.service.ts)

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

**Interview** — Can a participant be ranked with zero points? Which data flow is most expensive to read?

**Practice** — Test a tie spanning pages and a participant with only pending picks.

## 23. [backend/src/services/ai/ai.service.ts](../../backend/src/services/ai/ai.service.ts)

**Read first** — `schedule / run / generateStructured`

**Input → output** — Feature request and schema → typed result

**Import map** — `zod`, `../../config/env.js`, `./gemini.js`. Follow the module specifiers as written in the source.

**Execution and failure path** — Check configuration and size, schedule under a shared deadline and decode through Zod. Timeout, overload and invalid response remain distinct failure categories.

- [L50](../../backend/src/services/ai/ai.service.ts#L50) Honor prior cancellation.

  ```ts
  if (signal.aborted) return cancel()
  ```

- [L51](../../backend/src/services/ai/ai.service.ts#L51) Refuse more waiting work when saturated.

  ```ts
  if (active >= aiConfig.AI_MAX_CONCURRENT_REQUESTS && pending.size >= 20) return resolve(fail('BUSY'))
  ```

- [L52](../../backend/src/services/ai/ai.service.ts#L52) Register one cancellation listener.

  ```ts
  signal.addEventListener('abort', cancel, { once: true })
  ```

- [L53](../../backend/src/services/ai/ai.service.ts#L53) Start immediately if capacity exists.

  ```ts
  if (active < aiConfig.AI_MAX_CONCURRENT_REQUESTS) start()
  ```

**Interview** — What cancels a queued request? Why validate JSON if the SDK supports schemas?

**Practice** — Saturate mocks, abort one waiter and check that it never reaches the adapter.

## 24. [backend/src/services/ai/commentary.ts](../../backend/src/services/ai/commentary.ts)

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

**Interview** — Why is a lease preferable to a permanent processing flag? Where is the boundary around AI?

**Practice** — Simulate a worker crash and retry after lease expiry.

## 25. [backend/src/services/ai/ask.ts](../../backend/src/services/ai/ask.ts)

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

**Interview** — What if a ball arrives after this recheck? What can a guest actually ask?

**Practice** — Mock a score change while the provider is awaiting a response.
