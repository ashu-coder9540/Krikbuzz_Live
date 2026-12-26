# Top 50 project interview questions

Prioritized practice shortlist, based on the design decisions and risks in this repository. These are editorial picks, not measured interview frequencies. Cover the answer, speak for 30 seconds and open the linked module number for code and deeper follow-ups.

### 1. What is Krikbuzz Live?

It is an interactive cricket match centre built around a continuously simulated T20. One committed event feeds the scoreboard, prediction settlement and commentary. Guests can watch and fans can pick a runs bucket.

[01.01 · publish](01-project-overview.md)

### 2. What problem does a returning fan face?

A returning viewer needs the deliveries missed while offline as well as the current total. The replay query reads after a cursor through a fixed end. A viewer at 40 can recover 41 and 42 even if 43 arrives during catch-up.

[01.02 · replay](01-project-overview.md)

### 3. Why build interactive predictions?

Personal input required. One technical motivation is making spectators decide before an outcome becomes known. Fans pick an upcoming over. A conditional database write checks admission while competing with closure.

[01.04 · admit](01-project-overview.md)

### 4. What was your individual contribution?

Personal input required. Separate decisions you made from implementation generated with assistance. A documented example is the request to restore the original brand beside the new icon. The link now wraps both and routes home.

[01.08 · Navbar](01-project-overview.md)

### 5. Draw the current deployment.

Vercel serves a React bundle and Railway runs a single Express process backed by a MongoDB replica set. One HTTP server supports REST, Socket.IO and a native upgrade handler. Gemini requests originate from the backend.

[02.01 · startServer](02-system-architecture.md)

### 6. Why separate the simulator and persistence service?

The simulator decides what delivery to attempt and persistence decides whether that state change can commit. The simulator prepares a live match and generates an event. Persistence checks the sequence and version before saving. A null result stops publication.

[02.03 · runOneDelivery](02-system-architecture.md)

### 7. Is this an event-driven system?

Yes. A committed delivery can cause multiple independent actions in the same Node process. The publisher signals settlement, sends match updates and signals commentary. Workers have their own recovery paths for unfinished work.

[02.04 · publish](02-system-architecture.md)

### 8. What decides where login lands?

The guest guard reacts to authenticated state and replaces the login history entry. It accepts specific internal destinations, including demo and admin, and falls back to home. Only the supported chat query is preserved.

[03.02 · GuestRoute](03-frontend-react-typescript.md)

### 9. How does scrolling affect socket work?

IntersectionObserver tracks visible cards and the list applies a subscription budget of six. The featured match uses part of the budget. Without observer support active matches can still qualify. Cleanup disconnects the observer.

[03.05 · Results](03-frontend-react-typescript.md)

### 10. Why use useSyncExternalStore?

The source of live state is a room outside React. React needs a stable subscription and a way to read its current snapshot. The hook memoizes subscribe with socket, normalized ID and scorecard need. A change notification makes React read the room again.

[03.08 · useLiveMatch](03-frontend-react-typescript.md)

### 11. What does StrictMode expose in this app?

Development remounts make incomplete cleanup visible as repeated notifications or reconnects. SocketProvider removes named socket and manager handlers and disconnects during cleanup. I would compare listener counts before and after remount.

[03.09 · SocketProvider](03-frontend-react-typescript.md)

### 12. How can the UI detect a missing ball?

The reducer compares the incoming sequence with the last contiguous delivery. A jump sets a resync flag. A score update and a history event may cover the same ball, so separate cursors track score and delivery completeness.

[03.14 · applyEvent](03-frontend-react-typescript.md)

### 13. What happens before the first HTTP request?

Startup connects MongoDB, initializes essential indexes and starts or recovers the demo. Only after that does it attach the protocols, start workers and listen on the configured port.

[04.01 · startServer](04-backend-node-express.md)

### 14. Why does Express middleware order matter?

Requests traverse matching layers in registration order. Helmet and CORS precede the bounded JSON parser. The API limiter precedes routers and the final handlers process unmatched requests and errors.

[04.02 · app](04-backend-node-express.md)

### 15. Why disconnect MongoDB near the end?

In-flight simulation and worker operations can still require database access. SIGINT and SIGTERM share a guarded cleanup path. Schedulers stop, workers finish, sockets and HTTP close and then Mongoose disconnects.

[04.09 · shutdown](04-backend-node-express.md)

### 16. How does login avoid exposing account details?

The service explicitly loads the password for comparison and handles either a missing user or a mismatch as failed credentials. Successful login returns a signed access credential and serialized user. A safe projection excludes the hash even after selecting it.

[05.03 · loginUser](05-authentication-security.md)

### 17. Why go beyond decoding a JWT?

Decoding just reads fields. Authorization requires a verified issuer, signature and valid claims. Verification restricts the algorithm and checks subject, email, role and access type. Expired tokens produce a distinct failure classification.

[05.05 · verifyAccessToken](05-authentication-security.md)

### 18. How do guest and invalid socket connections differ?

A public viewer can omit credentials. An explicitly supplied invalid token must fail the handshake. The middleware verifies access credentials and loads the account ID and role. That server identity determines membership in personal rooms.

[05.07 · authenticateSocket](05-authentication-security.md)

### 19. Which index prevents two deliveries at position five?

A unique compound index pairs the physical match ID with its sequence number. Two matches can both contain sequence five. Two rows for that position in one match conflict. A separate unique event ID helps identify the same logical delivery.

[06.03 · ballEventSchema](06-mongodb-database.md)

### 20. What does optimistic concurrency protect?

A transaction can start from a snapshot another writer is about to supersede. The update checks match ID, version, live status and previous event sequence. A stale write must fail rather than replace a newer score.

[06.09 · MatchPersistenceService.persistBallEvent](06-mongodb-database.md)

### 21. What is atomic about admission?

The database evaluates the clock condition and changes the opportunity inside the submission transaction. Closure touches the same document. If a conflicting transaction wins, the retried admission reads a fresh state and time. Failure rolls back the counter too.

[06.10 · admit](06-mongodb-database.md)

### 22. How does a new demo begin?

Startup starts one guarded scheduler instance. The initial run recovers state before normal timed deliveries. Recovery resolves the latest cycle and creates missing squad data for a fresh database. A scheduled match is started automatically.

[07.01 · DemoScheduler.start](07-cricket-simulation-engine.md)

### 23. How does the timer account for work?

Each tick computes a deadline before awaiting delivery work. For a 2500 ms interval and 400 ms of work, the next wait is roughly 2100 ms. After an overrun it schedules with zero remaining delay.

[07.02 · DemoScheduler.run](07-cricket-simulation-engine.md)

### 24. How do weights become a ball outcome?

A random value is scaled to a percentage and compared with cumulative weights. The first threshold strictly above the draw wins. An uncovered draw falls through to a dot. A deterministic generator can target either side of a boundary.

[07.04 · generateBallOutcome](07-cricket-simulation-engine.md)

### 25. What is the difference between an attempt and a legal ball?

Every generated delivery gets the next event sequence, even when over progress stays unchanged. A wide adds one wide and a no-ball adds one no-ball in this generator. Both are illegal. Generated byes and leg byes are zero.

[07.06 · generateBallEvent](07-cricket-simulation-engine.md)

### 26. How do you determine strike after the last single?

Odd running runs change ends, and completion of an over changes ends again. The engine uses bat-run parity or running extras. If the sixth legal ball is a single with both batters active, two swaps leave the original striker facing next.

[07.09 · applyBallEvent](07-cricket-simulation-engine.md)

### 27. Can a chase end on a wide?

Yes. The chase condition checks runs against the target separately from the legal-ball limit. A wide that supplies the final run satisfies that condition. The innings can also finish through ten wickets or reaching the configured overs.

[07.12 · applyBallEvent](07-cricket-simulation-engine.md)

### 28. How do two competing writers affect sequence five?

Both might construct a candidate for the same next position. A stable event ID detects committed retries. The match cursor and version guard stale attempts and the unique index prevents a second insert. The transaction couples score and history.

[07.14 · MatchPersistenceService.persistBallEvent](07-cricket-simulation-engine.md)

### 29. How does rollover preserve public replay?

A completed T20 remains stored. The next cycle receives a new match ID and an offset equal to the prior stream tail. If the old offset was 500 and 210 events committed, the next offset is 710. Its first local delivery becomes public sequence 711.

[07.16 · ensureDemo](07-cricket-simulation-engine.md)

### 30. Why support Socket.IO and native WebSocket together?

Socket.IO supplies named events, acknowledgments, rooms and reconnection for React. The competition also requires a plain ball stream. Both use the HTTP server. Socket.IO leaves unrelated upgrades alone so the native handler can own /ws.

[08.02 · initializeSocketServer](08-websocket-realtime.md)

### 31. How do you replay while new balls arrive?

Register the peer for buffering and capture the committed upper bound before replay. A client at 40 and head 43 receives 41 through 43 from MongoDB. Concurrent 44 waits in pending until history finishes.

[08.07 · recover](08-websocket-realtime.md)

### 32. What prevents a race at the replay boundary?

The server drains pending entries sorted by sequence after reading history. A sequence present in both paths is ignored once the peer cursor has advanced. A gap causes a retryable closure instead of silently skipping ahead.

[08.08 · recover](08-websocket-realtime.md)

### 33. What happens when replay cannot keep up?

Pending live messages are bounded to avoid unbounded memory use. At 128 distinct pending sequences a new entry triggers a 1013 close. The send path also checks buffered bytes and replay can time out while waiting for capacity.

[08.09 · NativeStream.publish](08-websocket-realtime.md)

### 34. How is React recovery different from native replay?

React coordinates room joins with REST snapshots and optional history repair. The room buffers incoming events during synchronization and tracks versions dropped during overflow. It sorts surviving events and rejects a snapshot too old to cover lost changes.

[08.11 · createRoom](08-websocket-realtime.md)

### 35. How did you validate fifty viewers?

The local fixture checks every viewer against the expected ordered sequence and separately measures timing. Fifty viewers and 23 balls produced 1150 deliveries. Ten reconnecting viewers received 30 replays. Hosted testing used a smaller read-only window with 400 frames.

[08.15 · native.load.test](08-websocket-realtime.md)

### 36. Why lock before rather than after scoring?

Once a delivery is generated its outcome could become knowable before persistence completes. Preparation locks the next sequence and includes the over key at a six-ball boundary. Persistence also locks target keys defensively within its scoring transaction.

[09.03 · MatchPersistenceService.prepareDelivery](09-predictions-leaderboard.md)

### 37. What happens when submission races closure?

Admission increments a counter on the very opportunity that closure updates. A conditional filter checks identity, OPEN state and the database time interval. A failed admission returns conflict. Insertion uses the same transaction session.

[09.04 · admit](09-predictions-leaderboard.md)

### 38. How do extras affect a bucket?

Count all team runs in the target over and count only legal attempts toward six. For a wide followed by 1, 0, 4, 0, 2 and 0 the total is eight. Seven records produced six legal deliveries. Evidence must be contiguous.

[09.06 · resolveOutcome](09-predictions-leaderboard.md)

### 39. Why can settlement be retried safely?

The worker reads a pending pick and validates its consistency with the resolved opportunity. The save includes a pending condition. The grade and uniquely keyed ledger row commit in the same transaction. Reprocessing finds no pending work for a settled pick.

[09.11 · settle](09-predictions-leaderboard.md)

### 40. Why can two users share rank two?

The window ranks participants by points alone before paging. Equal scores share a competition rank. Totals of 50, 40, 40 and 20 yield ranks 1, 2, 2 and 4. Secondary criteria stabilize display and personal filtering occurs after ranking.

[09.13 · leaderboard](09-predictions-leaderboard.md)

### 41. Why validate JSON if the SDK supports schemas?

Valid JSON only guarantees syntax. A response may still violate the application contract. The service parses text, runs Zod safeParse and returns a typed result or INVALID_RESPONSE. Feature code then checks semantic facts such as allowed answers.

[10.02 · generateStructured](10-gemini-ai-integration.md)

### 42. How is commentary batched?

A committed ball has factual text immediately. An asynchronous worker later loads pending rows. It reads up to eight in creation order, claims eligible work and sends a structured group of delivery facts. Returned lines are associated with stored records.

[10.06 · CommentaryWorker.processBatch](10-gemini-ai-integration.md)

### 43. How is Ask grounded in stored data?

The service maps supported intents to facts calculated from stored match information. The model receives constrained answer choices. Only an exact permitted choice is accepted and the computed answer remains available otherwise. Unsupported intents receive a refusal.

[10.09 · askMatch](10-gemini-ai-integration.md)

### 44. What happens when moderation is unavailable?

Chat fails closed because publishing unchecked text could expose fans to abuse. The service rejects unsafe content with 422 and reports unavailable screening with 503. Only approved content is stored and broadcast. A fan also has five attempts per ten seconds.

[10.12 · moderate](10-gemini-ai-integration.md)

### 45. How would you investigate all-fallback production commentary?

The hosted audit saw 116 fallback rows. That tells me the output, not the root cause. I would check enablement and configuration errors, then pending age, provider error categories, quota and rejected lines. I would correlate a fresh committed ID with the worker save.

[10.14 · CommentaryWorker.start](10-gemini-ai-integration.md)

### 46. How do you prove a concurrent duplicate is rejected?

Launch two authenticated requests for the same open opportunity before awaiting either. The API test sorts the results and expects one 201 and one 409. I would also verify the stored count for that owner and target.

[11.03 · over](11-testing-quality-assurance.md)

### 47. How can all frames arrive and still fail the requirement?

Completeness, order and latency are different assertions. The local test checks the next expected sequence for each viewer. The hosted audit saw 400 frames but creation timestamps and a client clock offset prevented a reliable one-way bound.

[11.09 · native.load.test](11-testing-quality-assurance.md)

### 48. What caused the Vite TypeScript error?

The configuration referenced process directly while the frontend lacked Node type declarations. Commit 6d6f035 replaced those reads with Vite loadEnv. The Vercel guard still validates HTTPS API and optional socket origins. The config was typechecked separately.

[12.02 · loadEnv](12-deployment-devops.md)

### 49. What changes at 100,000 concurrent fans?

Today one process owns peer sets. I would first model outbound traffic and connection memory before picking a node count. At an illustrative 1 KB per frame every 2.5 seconds, 100,000 viewers require roughly 40 MB per second of payload before overhead.

[13.01 · NativeStream](13-advanced-system-design.md)

### 50. Did you use AI to build this project?

I used AI assistance and would distinguish my own decisions from generated changes. The history includes a navbar correction and associated tests. The project documents Codex assistance and earlier Copilot use. Describe which suggestions you personally reviewed or rewrote.

[14.01 · Navbar](14-ai-assisted-development.md)
