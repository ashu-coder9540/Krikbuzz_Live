# 30 questions for a 20-minute technical defense

[48-hour plan](07-two-day-preparation-plan.md) · [15 files](02-critical-code-walkthrough.md) · [Timed mocks](06-mock-walkthroughs.md)

These are editorial predictions based on the repository, not a leaked question bank. Prioritize Q02, Q05, Q07, Q10, Q12, Q17, Q19, Q22, Q23 and Q26. One deep answer with a traceable invariant is worth more than a tour of every feature. At a measured pace, speak the answer and rationale in 30–60 seconds. Replace brackets with your own evidence.

Source snapshot `074e059`. The [submission audit](../final-validation-report.md) records earlier tests and deployment probes against a checkout at `99ffb0c`. It does not identify the hosted commit. No new hosted results are asserted. The owner reports submission after the audit.

## Q01 · What problem does Krikbuzz Live solve? Show me one operation that connects its features.

**Spoken answer**

Krikbuzz Live gives fans a continuous simulated T20 where they can watch, predict and ask questions about the same game. The engineering problem is keeping all three consistent when a fan disconnects or a model responds late. For example, a wide must change the score immediately, appear once in history and count toward the over’s runs without consuming a legal ball. Every downstream feature starts from the same committed delivery.

**Hinglish** — Ek hi ball se score aur prediction ka result samajh aata hai.

**Show the code** — [`backend/src/simulator/simulation-runtime.ts:23–26`](../../backend/src/simulator/simulation-runtime.ts#L23-L26) · `publish`

```ts
  settlementWorker.signal(event)
  matchBroadcaster.publish(event)
  nativeStream.publish(event)
  if (event.type === 'ball.committed') commentaryWorker.signal()
```

**Why this choice** — That shared evidence lets me explain exactly why a fan received points.

**Pressure test**

1. **Which part actually needs Gemini?** Language enrichment and moderation use it. The engine and point calculations are deterministic given their inputs.
2. **Is this a live sports data feed?** The teams and scores belong to a simulated T20. No external match API supplies deliveries.

**Avoid** — Claiming an external live cricket feed.

## Q02 · What was your contribution, and what was generated with AI?

**Spoken answer**

I used AI assistance on this project. One decision I can point to is the navbar revision. I requested that the original brand name return beside the new cricket icon, while preserving navigation and the favicon. Codex assisted with the change and the test. For a deeper technical example, I’d show [a change I personally reviewed], explain [the decision I made] and reproduce [the verification I actually performed].

**Hinglish** — AI ka use honestly bolo aur apna actual kaam example se dikhao.

**Show the code** — [`frontend/src/components/Navbar.tsx:27–31`](../../frontend/src/components/Navbar.tsx#L27-L31) · `Navbar`

```tsx
        <Link to="/" className="inline-flex items-center gap-3 no-underline" aria-label="Krikbuzz Live Home" onClick={() => setMenuOpen(false)}>
          <img src="/cricket.svg" alt="" width="40" height="40" />
          <span className="block text-base font-bold tracking-tight text-white">
            Krikbuzz <span className="text-accent-400">Live</span>
          </span>
```

**Why this choice** — Being able to explain a concrete diff is stronger evidence of ownership than an unsupported percentage.

**Pressure test**

1. **What evidence distinguishes a decision from authorship?** A requirement correction documents direction. A commit shows the resulting diff. Neither alone proves who typed each line.
2. **How would you demonstrate ownership now?** Explain one invariant, modify its code unaided and predict the regression test before running it.

**Avoid** — Claiming sole authorship of generated code.

## Q03 · Show me one AI-assisted change that needed debugging.

**Spoken answer**

The deployment guard originally used process in a frontend TypeScript configuration without Node types. An explicit check of the config reproduced TS2580 while the ordinary src check missed it. The assisted correction in commit 6d6f035 used loadEnv and retained insecure-URL rejection. What I can demonstrate now is the standalone check, the configuration boundary and a negative test showing that insecure deployment values are still rejected.

**Hinglish** — Problem ko reproduce karna aur fix explain karna ownership dikhata hai.

**Show the code** — [`frontend/vite.config.ts:6–10`](../../frontend/vite.config.ts#L6-L10) · `loadEnv`

```ts
const env = loadEnv('production', false, ['VERCEL', 'VITE_API_URL', 'VITE_SOCKET_URL'])
if (env.VERCEL === '1') {
  const api = env.VITE_API_URL?.trim() ?? ''
  const socket = env.VITE_SOCKET_URL?.trim()
  if (!URL.canParse(api) || !api.startsWith('https://') || api !== new URL(api).origin + '/api') {
```

**Why this choice** — The installed Vite helper reads the deployment variables without adding a separate Node typing dependency to the frontend.

**Pressure test**

1. **Why did the standard typecheck miss it?** The frontend tsconfig includes src. The Vite config sits outside that directory.
2. **Could you just remove the check?** That would allow a bad deployment URL. Test rejection of HTTP and acceptance of a valid HTTPS API path.

**Avoid** — Saying you personally discovered the cause without evidence.

## Q04 · Draw the production architecture. Where is the first write for a delivery?

**Spoken answer**

The Vercel React bundle calls Railway directly. Express, Socket.IO and native WebSocket share a Node HTTP server. MongoDB stores match state, event history and fan activity. The simulator first prepares the target and can write prediction locks. A separate scoring transaction updates the match and inserts its delivery. The publisher then dispatches to viewers and signals workers. Gemini runs behind the backend service and never computes the score.

**Hinglish** — Frontend static hai, backend par teen communication paths hain.

**Show the code** — [`backend/src/server.ts:124–128`](../../backend/src/server.ts#L124-L128) · `startServer`

```ts
  httpServer = createServer(app)
  initializeSocketServer(httpServer)
  nativeStream.attach(httpServer)
  settlementWorker.start()
  commentaryWorker.start()
```

**Why this choice** — A single process makes local fan-out simple but also couples simulation availability to API restarts.

**Pressure test**

1. **What if initialization fails?** Database and index initialization precede listening. A failed dependency can prevent startup.
2. **Why does one replica matter?** The scheduler and peer registries live in process memory. Even a rollout can briefly overlap writers.

**Avoid** — Drawing separate deployed microservices.

## Q05 · Trace a single delivery. What can happen between preparation and scoring?

**Spoken answer**

The scheduler calls runOneDelivery. It first prepares the active innings and closes relevant windows. The generator draws a weighted outcome and uses the current striker and bowler. Persistence rereads the match, so a pause between preparation and saving can prevent the attempt from committing. It applies the scoring engine, conditionally updates the match and inserts the event. Only a committed result reaches the publisher, which updates viewers and signals workers.

**Hinglish** — Pehle prediction lock karo phir result draw karo.

**Show the code** — [`backend/src/simulator/match-simulator.ts:18–24`](../../backend/src/simulator/match-simulator.ts#L18-L24) · `MatchSimulator.runOneDelivery`

```ts
  async runOneDelivery(matchId: string): Promise<CommittedSimulationResult | null> {
    const match = await this.persistence.prepareDelivery(matchId)
    if (!match || match.status !== 'live' || match.currentInnings === null) {
      return null
    }

    const event = generateBallEvent(
```

**Why this choice** — Early locking protects fairness even when generation or saving takes longer than expected.

**Pressure test**

1. **Does failure roll back the earlier lock?** Preparation already committed separately. Recheck persisted state before resuming. A scoring rollback does not undo that earlier commit.
2. **What does null mean to the publisher?** The simulator exits without publishing a new delivery.

**Avoid** — Generating outcomes in React.

## Q06 · At 5.5 overs, a wide is followed by a single. What changes?

**Spoken answer**

Assume the innings continues. At 5.5 there have been 35 legal deliveries. A wide adds one team run and one bowler run but leaves the legal count unchanged. The single adds one more team run and one batter run. We now have 36 legal balls, displayed as 6.0. The single changes ends and over completion swaps them again. Two event sequences were consumed even though the over advanced by only one legal ball.

**Hinglish** — 5.5 par wide se score badhta hai, single ke baad 36 legal balls aur 6.0 overs hote hain.

**Show the code** — [`backend/src/engine/scoring.engine.ts:106–110`](../../backend/src/engine/scoring.engine.ts#L106-L110) · `applyBallEvent`

```ts
  if (event.isLegalDelivery) {
    innings.legalBalls += 1
    bowler.legalBalls += 1
    innings.currentOverLegalBalls += 1
  }
```

**Why this choice** — Integer counters avoid rounding problems in over limits and run rates.

**Pressure test**

1. **Does a wide move the strike here?** A generated one-run wide has no bat runs or running byes. The parity rule leaves the striker unchanged.
2. **What if the wide wins the chase?** The target condition ends the match. A still-incomplete over is void for bucket settlement.

**Avoid** — Multiplying the displayed decimal by six.

## Q07 · Two simulation attempts both generate sequence five. Which safeguards actually matter?

**Spoken answer**

Both might construct a candidate for the same next position. A stable event ID detects committed retries. The match cursor and version guard stale attempts and the unique index prevents a second insert. The transaction couples score and history. In an integration test I would deliberately overlap the requests and assert one stored sequence, a matching score and no second published delivery.

**Hinglish** — Do draws ho sakte hain par ek position par ek committed event chahiye.

**Show the code** — [`backend/src/services/match-persistence.service.ts:445–451`](../../backend/src/services/match-persistence.service.ts#L445-L451) · `MatchPersistenceService.persistBallEvent`

```ts
        const updateResult = await Match.updateOne(
          {
            _id: matchId,
            __v: match.__v,
            status: 'live',
            lastEventSequence: match.lastEventSequence,
          },
```

**Why this choice** — This protects data integrity but wasted work and scheduling races still justify a single owner.

**Pressure test**

1. **What if their random outcomes differ?** The first accepted write owns the position. A competing candidate has no right to replace the committed evidence.
2. **Does the index guarantee correct timing?** No. Two schedulers could still produce distinct consecutive positions too quickly.

**Avoid** — Relying only on the in-memory timer.

## Q08 · How can demo loop forever without reusing a replay cursor?

**Spoken answer**

A completed T20 remains stored. The next cycle receives a new match ID and an offset equal to the prior stream tail. If the old offset was 500 and 210 events committed, the next offset is 710. Its first local delivery becomes public sequence 711. A fan returning with cursor 710 can request the next frame without knowing the new ObjectId, while old match-specific predictions remain isolated.

**Hinglish** — Naya score zero se, public sequence 711 se.

**Show the code** — [`backend/src/services/demo-match.service.ts:63–67`](../../backend/src/services/demo-match.service.ts#L63-L67) · `ensureDemo`

```ts
    match = await Match.create({
      demoCycle: (match?.demoCycle ?? 0) + 1, demoOffset: cursor,
      title: 'India vs Australia', venue: 'Simulated cricket', scheduledAt: new Date(),
      teamA: a.team, teamB: b.team, teamAPlayingXI: a.xi, teamBPlayingXI: b.xi,
      simulationEnabled: true, format: 'T20',
```

**Why this choice** — Fans resume across cycles while old predictions and scores remain tied to their own physical match.

**Pressure test**

1. **Why retain a physical match ID?** An old prediction, delayed AI patch or chat message must stay with the correct T20.
2. **Could an old client see a lower sequence?** A physical match starts local numbering again. Clients following the demo stream should use its global cursor.

**Avoid** — Resetting the public cursor to one.

## Q09 · What if Match says four balls but a fifth BallEvent already exists?

**Spoken answer**

I would first compare the persisted match cursor with the actual event count and stream tail. Recovery checks ownership, sequence bounds and the offset relationship. A conflict stops unsafe advancement. I would preserve the records and inspect which environment created them. I would also inspect the database selection used by tests. A separate name is necessary, and a disposable server removes more opportunities for accidental contamination.

**Hinglish** — Pehle mismatch ka proof lo, seedha record delete mat karo.

**Show the code** — [`backend/src/services/demo-match.service.ts:45–53`](../../backend/src/services/demo-match.service.ts#L45-L53) · `ensureDemo`

```ts
  if ((tail?.streamSequence ?? 0) !== cursor || (match && (
    match.demoOffset === undefined ||
    (match.lastEventSequence > 0 && (String(tail?.matchId) !== match.id ||
      tail?.sequenceNumber !== match.lastEventSequence)) ||
    await BallEvent.countDocuments({ matchId: match._id }) !== match.lastEventSequence ||
    await BallEvent.exists({ matchId: match._id, $or: [
      { sequenceNumber: { $gt: match.lastEventSequence } },
      { streamId: { $ne: 'demo' } }, { demoCycle: { $ne: match.demoCycle } },
      { $expr: { $ne: ['$streamSequence', { $add: ['$sequenceNumber', previous] }] } },
```

**Why this choice** — An automatic delete could remove genuine match history or hide a test isolation issue.

**Pressure test**

1. **Why not set the cursor to five?** The score, strike and player statistics may lack that event. Moving only the cursor makes the mismatch harder to detect.
2. **How would you reproduce safely?** Create an inconsistent fixture on an isolated replica set and expect recovery to refuse it.

**Avoid** — Assuming every conflict is leftover test data.

## Q10 · Your timer targets 2.5 seconds. Why did the audit find a 9.499-second gap?

**Spoken answer**

The demo scheduler budgets two and a half seconds from the start of a tick. If work takes 400 milliseconds it waits roughly 2.1 seconds. When work overruns, it schedules the next attempt without extra delay. The hosted audit still observed a 9.499-second creation gap ending at sequence 7268. I would correlate event-loop delay, preparation time, transaction retries, database latency and restarts. The cause was never established by that measurement.

**Hinglish** — Kaam ka time interval mein se minus hota hai.

**Show the code** — [`backend/src/simulator/demo-scheduler.ts:62–65`](../../backend/src/simulator/demo-scheduler.ts#L62-L65) · `DemoScheduler.run`

```ts
    if (this.running) {
      this.timer = setTimeout(() => {
        this.active = this.run()
      }, Math.max(0, deadline - performance.now()))
```

**Why this choice** — Serial scheduling avoids overlap but cannot recover time already spent on a slow transaction.

**Pressure test**

1. **Would setInterval fix it?** It could overlap unfinished async tasks and increase contention. Measure the slow stage first.
2. **Does a stored gap prove a network delay?** No. Creation timestamps measure spacing between stored events, not network transit.

**Avoid** — Promising precise setTimeout timing.

## Q11 · Why maintain Socket.IO and plain WebSocket on one server?

**Spoken answer**

Socket.IO supplies named events, acknowledgments, rooms and reconnection for React. The competition also requires a plain ball stream. Both use the HTTP server. Socket.IO leaves unrelated upgrades alone so the native handler can own /ws. For example, a plain viewer sends an exclusive cursor in the URL, whereas the dashboard uses a room join acknowledgment and reconciles match state.

**Hinglish** — Transport common ho sakta hai par message protocol alag hai.

**Show the code** — [`backend/src/sockets/socket-server.ts:164–169`](../../backend/src/sockets/socket-server.ts#L164-L169) · `initializeSocketServer`

```ts
    SocketData
  >(httpServer, {
    destroyUpgrade: false, // The native /ws handler owns other upgrade paths.
    cors: {
      origin: origins,
      credentials: true,
```

**Why this choice** — The two clients use different protocols, so maintaining both requires separate interoperability tests.

**Pressure test**

1. **What prevents path interference?** Socket.IO leaves unrelated upgrades available and the native handler checks its path.
2. **Which protocol handles private rewards?** Authenticated Socket.IO rooms. Native viewers receive public ball frames.

**Avoid** — Connecting a raw WebSocket client to a Socket.IO namespace.

## Q12 · Replay starts at cursor 40 with head 43. What if 43 and 44 arrive live during the read?

**Spoken answer**

I register the peer with a pending buffer before reading the committed head. With a cursor of 40 and head 43, history supplies 41, 42 and 43. Concurrent live events enter the buffer. The server sorts pending positions, discards the repeated 43 and sends 44. It switches to direct delivery without awaiting anything in between. The client should retain the last sequence it applied in case the connection breaks again.

**Hinglish** — Pehle 43 tak purana data complete karo, 44 buffer mein rakho.

**Show the code** — [`backend/src/sockets/native-stream.ts:47–50`](../../backend/src/sockets/native-stream.ts#L47-L50) · `recover`

```ts
  // No await between draining and switching modes. Commits included in
  // both the high-water read and this queue are skipped by send().
  for (const [seq, data] of [...peer.pending!].sort(([a], [b]) => a - b)) send(peer, seq, data)
  peer.pending = undefined
```

**Why this choice** — Without a fixed high-water mark replay can chase a moving stream indefinitely or miss a transition.

**Pressure test**

1. **Why is 43 safe if delivered twice internally?** The send guard discards a sequence already covered by the peer cursor.
2. **Where is the last race avoided?** There is no await between the sorted drain and clearing the pending map.

**Avoid** — Subscribing only after the history read.

## Q13 · What if a native viewer reads more slowly than the match advances?

**Spoken answer**

Pending live messages are bounded to avoid unbounded memory use. At 128 distinct pending sequences a new entry triggers a 1013 close. The send path also checks buffered bytes and replay can time out while waiting for capacity. For manual testing I would resume from the last sequence the application actually processed. A server-side send alone does not acknowledge consumption.

**Hinglish** — Slow fan ka backlog bound rakho, baaki fans ko mat roko.

**Show the code** — [`backend/src/sockets/native-stream.ts:124–127`](../../backend/src/sockets/native-stream.ts#L124-L127) · `NativeStream.publish`

```ts
        if (peer.socket.readyState !== WebSocket.OPEN || seq <= peer.cursor) continue
        if (!peer.pending) send(peer, seq, data)
        else if (peer.pending.size >= 128 && !peer.pending.has(seq)) peer.socket.close(1013, 'Replay overflow')
        else peer.pending.set(seq, data)
```

**Why this choice** — A slow viewer reconnects from its own applied cursor without forcing all other viewers to wait.

**Pressure test**

1. **What does the client resume from?** The last position it successfully applied, which can lag the server’s attempted send.
2. **Does the pending cap bound all memory?** No. Serialized bytes, transport buffers, room membership and other peers also consume memory.

**Avoid** — Assuming send means the browser processed a frame.

## Q14 · How can the scoreboard look current while delivery history has a gap?

**Spoken answer**

A match score update can move the total forward before all delivery rows arrive. The React reducer tracks the score position separately from the last contiguous ball. The shared room buffers traffic while it fetches a REST summary and repairs history. It applies buffered versions newer than the snapshot and checks both cursors again. If evidence is still missing, it reports a synchronization problem rather than silently filling the gap.

**Hinglish** — React ko balls ke saath match ki current state bhi chahiye.

**Show the code** — [`frontend/src/services/match-subscription.service.ts:100–107`](../../frontend/src/services/match-subscription.service.ts#L100-L107) · `createRoom.attempt`

```ts
      let match = await reconcile(matchId, previous, details.size > 0, signal)
      if (signal.aborted || !buffer) return
      if (droppedVersion > match.matchVersion) throw new Error('Buffer overflow')
      const baseline = match.matchVersion
      buffer.sort((a, b) => a.payload.matchVersion - b.payload.matchVersion)
      for (const event of buffer) {
        if (event.payload.matchVersion > baseline) match = applyEvent(match, event)
      }
```

**Why this choice** — The dashboard needs scores and other match state beyond individual delivery frames.

**Pressure test**

1. **Can a new snapshot cover dropped buffered events?** Yes if its match version covers the dropped version. Otherwise synchronization fails and needs another attempt.
2. **How many automatic application retries?** Eligible recovery failures get at most two extra attempts. Socket transport retries have a separate budget.

**Avoid** — Describing the React app as a direct /ws consumer.

## Q15 · Two React widgets watch one match. Why is one shared socket insufficient?

**Spoken answer**

One socket can still have two handlers that process the same event. The live-match hook normalizes the ID, memoizes a subscription and uses React’s useSyncExternalStore to read a shared room view. The subscription service reuses a room for multiple components. Removing one consumer should leave the others active. When the last consumer leaves, deferred cleanup handles an immediate StrictMode remount without accidentally closing a replacement room.

**Hinglish** — Store update bolta hai, React fresh snapshot padhta hai.

**Show the code** — [`frontend/src/hooks/useLiveMatch.ts:5–9`](../../frontend/src/hooks/useLiveMatch.ts#L5-L9) · `useLiveMatch`

```ts
export function useLiveMatch(matchId: string | null, withCard = false) {
  const { socket } = useSocket()
  const id = matchId?.trim().toLowerCase() ?? ''
  const listen = useCallback((notify: () => void) => subscribe(socket, id, notify, withCard), [socket, id, withCard])
  const view = useSyncExternalStore(listen, () => readRoom(id))
```

**Why this choice** — This avoids duplicating a state machine in every scoreboard.

**Pressure test**

1. **Why defer final cleanup?** StrictMode can immediately reacquire the same room. A microtask checks for remaining listeners first.
2. **What if a replacement room has the same ID?** The cleanup compares the room object identity before deleting the map entry.

**Avoid** — Returning a new snapshot on every read.

## Q16 · Can a guest forge a private room subscription or admin role?

**Spoken answer**

A public viewer can omit credentials. An explicitly supplied invalid token must fail the handshake. The middleware verifies access credentials and loads the account ID and role. That server identity determines membership in personal rooms. A handshake containing a forged admin role cannot choose the stored role. The public score room and private reward channel have different trust requirements.

**Hinglish** — Token missing aur token galat do alag cases hain.

**Show the code** — [`backend/src/sockets/socket-auth.ts:14–21`](../../backend/src/sockets/socket-auth.ts#L14-L21) · `authenticateSocket`

```ts
export const authenticateSocket: Middleware = async (socket, next) => {
  const auth = socket.handshake.auth
  socket.handshake.auth = {}
  socket.data.user = null
  if (!auth || !Object.hasOwn(auth, 'token')) return next()

  const reject = () => next(Object.assign(new Error('Invalid or expired access token'), {
    data: { code: 'UNAUTHORIZED' },
```

**Why this choice** — Guests retain access to public scores without receiving other fans’ private results.

**Pressure test**

1. **What if a token property exists but is empty?** The handshake rejects it. Only absent credentials permit public anonymous access.
2. **Why check HTTP roles separately?** Simulation controls are protected REST operations. A room join never grants admin authority.

**Avoid** — Silently downgrading an invalid token.

## Q17 · A pick arrives just as an over starts. Where is the actual serialization point?

**Spoken answer**

The submission transaction conditionally updates the opportunity that the simulator also closes. It checks the target, OPEN state and database time and increments an admission counter. The pick is inserted in the same session. If closure wins, a retry must recheck the predicate and a closed window produces 409. A separate unique user and opportunity index handles two devices. Those controls solve different races. The browser countdown cannot authorize a pick.

**Hinglish** — Sirf read karna kaafi nahi, shared record par write bhi hai.

**Show the code** — [`backend/src/services/prediction.service.ts:120–126`](../../backend/src/services/prediction.service.ts#L120-L126) · `admit`

```ts
      const admitted = await PredictionOpportunity.collection.findOneAndUpdate({
        _id: window._id, matchId, predictionType, opportunityKey, status: 'OPEN',
        ...(targetSequence && { targetSequence, inningsNumber: window.inningsNumber }),
        $expr: { $and: [{ $lte: ['$opensAt', '$$NOW'] }, { $lt: ['$$NOW', '$closesAt'] }] },
      }, [{ $set: { admissionCount: { $add: ['$admissionCount', 1] }, updatedAt: '$$NOW' } }],
      { session, returnDocument: 'after' })
      if (!admitted) throw new AppError('Prediction window closed', 409)
```

**Why this choice** — Competing writes force conflict detection even though the two operations otherwise affect different documents.

**Pressure test**

1. **Why is a unique index insufficient?** It limits duplicates but a first late answer would still be unique.
2. **Does a 24-hour closesAt guarantee availability?** No. That is a safety expiry. The first delivery attempt triggers an earlier lock.

**Avoid** — Relying on disabling the submit button.

## Q18 · Grade a wide followed by 1, 0, 4, 0, 2, 0. What if the chase ends one ball early?

**Spoken answer**

There are seven attempts and six legal deliveries. The wide contributes one run, and the legal balls contribute seven, making eight. The 6-10 bucket earns ten virtual points. Both neighbors earn three as adjacent picks. If the chase ended after the two, only five legal balls would have been bowled. That incomplete final over is void even though its partial total already falls inside a bucket.

**Hinglish** — Wide ka run jodo par legal count mat badhao.

**Show the code** — [`backend/src/services/prediction-outcome.ts:67–72`](../../backend/src/services/prediction-outcome.ts#L67-L72) · `resolveOutcome`

```ts
      deliveryOutcome(ball)
      actualRuns += ball.totalRuns
      if (ball.isLegalDelivery) legal++
    }
    if (legal !== 6) throw new Error('Incomplete committed over evidence')
    return { status: 'RESOLVED', actualOutcome: runBucket(actualRuns), actualRuns,
```

**Why this choice** — Counting only the first six rows could misgrade an over with multiple extras.

**Pressure test**

1. **How does a 6-10 pick compare with 11+ here?** For eight runs the middle earns ten points and the upper neighbor earns three.
2. **What if the innings claims six legal balls but evidence is missing?** The resolver raises an evidence error. That differs from a genuinely unfinished over.

**Avoid** — Summing runsOffBat only.

## Q19 · Prove that replaying a result cannot award points twice.

**Spoken answer**

The worker reads a pending pick and validates its consistency with the resolved opportunity. The save includes a pending condition. The grade and uniquely keyed ledger row commit in the same transaction. Reprocessing finds no pending work for a settled pick. If notification fails after commit, I would query the owner’s history instead of rerunning an award. The saved grade remains the source of truth.

**Hinglish** — Retry par settled pick dobara pay nahi hoti.

**Show the code** — [`backend/src/services/prediction-evaluation.service.ts:28–35`](../../backend/src/services/prediction-evaluation.service.ts#L28-L35) · `settle`

```ts
    pick.$where = { status: 'PENDING' }
    pick.status = status
    if (window.actualOutcome) pick.actualOutcome = window.actualOutcome
    if (window.actualRuns != null) pick.actualRuns = window.actualRuns
    pick.pointsAwarded = bucketPoints(status, window)
    pick.evaluatedAt = new Date()
    await pick.save({ session })
    const ledger = await recordGrade(pick, window.scoringVersion, session)
```

**Why this choice** — The database transition is idempotent even if socket notification delivery is imperfect.

**Pressure test**

1. **Why store a zero-point ledger row?** It records a completed incorrect or void grade and supports reconciliation and ranking metadata.
2. **What if the worker dies between writes?** Until commit there is no visible partial grade. Reconcile persisted state before retrying.

**Avoid** — Emitting rewards inside a retried transaction.

## Q20 · A fan appears twice in a join. How do you prevent inflated totals and preserve shared ranks?

**Spoken answer**

Predictions and ledger entries are grouped separately per user before combining them. Joining raw rows would multiply counts and points. The aggregation ranks by total points before choosing a page or individual. Totals of 50, 40, 40 and 20 yield ranks one, two, two and four. Secondary ordering determines which tied participant appears first without changing the shared rank. A fan with picks and zero points can still appear.

**Hinglish** — Tie ka order alag hai, rank same hai.

**Show the code** — [`backend/src/services/leaderboard.service.ts:77–83`](../../backend/src/services/leaderboard.service.ts#L77-L83) · `leaderboard`

```ts
    { $set: { hasGrade: { $ne: ['$firstGrade', null] }, reachedAt: { $ifNull: ['$lastAward', '$firstGrade'] } } },
    // Only points affect the shared competition rank. Select the owner/page afterwards.
    { $setWindowFields: { sortBy: { totalPoints: -1 }, output: { rank: { $rank: {} } } } },
    { $facet: {
      totals: [{ $count: 'participants' }],
      items: [
        ...selection,
```

**Why this choice** — This preserves ties and gives the right personal rank even outside page one.

**Pressure test**

1. **How does adjacent affect accuracy?** It enters the evaluated denominator but not the exact-correct numerator.
2. **Why might demo and global ranks differ?** The competition board is cycle-specific and bucket-only. Global standings include other matches and optional types.

**Avoid** — Ranking by array position.

## Q21 · Trace a commentary batch from the stored ball to the screen.

**Spoken answer**

A committed ball has factual text immediately. An asynchronous worker later loads pending rows. It reads up to eight in creation order, claims eligible work and sends a structured group of delivery facts. Returned lines are associated with stored records. Each claim has an expiry so a crashed worker does not permanently own a delivery. Only a successful conditional update should produce a patch.

**Hinglish** — Batch ka wait sirf better text ke liye hai, score ke liye nahi.

**Show the code** — [`backend/src/services/ai/commentary.ts:94–98`](../../backend/src/services/ai/commentary.ts#L94-L98) · `CommentaryWorker.processBatch`

```ts
    for (const row of batch) {
      const claim = await BallEvent.updateOne({ ...pending, _id: row._id },
        { $set: { commentaryLease: lease }, $inc: { commentaryAttempts: 1 } })
      if (claim.modifiedCount) claimed.push(row)
    }
```

**Why this choice** — One request can cover multiple balls, reducing overhead while increasing enrichment delay.

**Pressure test**

1. **Why can an old worker fail to save?** Its conditional update must still match the pending state and lease. A recovered claim can supersede it.
2. **What if a ball has already been rendered?** The update patches the identified delivery without adding a new score event.

**Avoid** — Claiming one paid call per delivery.

## Q22 · The hosted sample had 116 fallback lines. Did AI commentary work?

**Spoken answer**

The project has an AI commentary implementation, but that sample does not demonstrate successful hosted generation. The audit rechecked older rows and all 116 carried the fallback label. I would first confirm worker enablement and whether pending rows were claimed. Then I’d compare provider results, quota errors, grounding rejections and successful saves. A visible, factual line proves the fallback worked. It does not establish why enrichment failed.

**Hinglish** — Fallback dekh kar quota khatam maan lena jaldi hogi.

**Show the code** — [`backend/src/services/ai/commentary.ts:58–61`](../../backend/src/services/ai/commentary.ts#L58-L61) · `CommentaryWorker.start`

```ts
  start() {
    if (this.running || !aiConfig.AI_ENABLED || aiConfig.error) return
    this.running = true
    this.signal()
```

**Why this choice** — This separates a stopped worker from provider failure and from overly strict grounding before changing behavior.

**Pressure test**

1. **Does a successful READY smoke test settle this?** It establishes one provider request. It does not exercise batch claiming, grounding or patch delivery.
2. **How would you distinguish disabled AI from rejected wording?** Check worker eligibility and pending age first. Then correlate request results with accepted lines and conditional saves.

**Avoid** — Claiming the production fault was resolved.

## Q23 · How does Ask avoid inventing a score when another ball commits mid-answer?

**Spoken answer**

Ask recognizes supported intents and calculates the answer from stored match data. Gemini can select only an approved answer. If a wicket falls during generation, the service rechecks the physical match version and sequence and computes the latest fact once more without another model call. The cache key includes the state version and intent. Unsupported questions get a refusal. This is constrained question answering, not unrestricted database access.

**Hinglish** — Score calculation code karta hai, model answer select karta hai.

**Show the code** — [`backend/src/services/ai/ask.ts:90–95`](../../backend/src/services/ai/ask.ts#L90-L95) · `askMatch`

```ts
  if (!await Match.exists({ _id: id, __v: card.matchVersion, lastEventSequence: card.lastEventSequence })) {
    const latest = await fact(await cards.getScorecard(id), intent)
    return latest && latest.length <= 480 ? latest : unavailable
  }
  const verified = result.ok && choices.includes(result.value.answer) ? result.value.answer : answer
  if (cache.size >= 256) cache.delete(cache.keys().next().value!)
```

**Why this choice** — This narrows what fans can ask while keeping arithmetic outside the model.

**Pressure test**

1. **Could an unsupported question still cause a provider call?** An unrecognized intent returns unavailable before the model step.
2. **Is the answer guaranteed current forever?** No. One recheck narrows the race. A later commit can immediately make an answer stale.

**Avoid** — Claiming arbitrary natural-language database queries.

## Q24 · Does the hosted 422 prove Gemini moderated chat?

**Spoken answer**

No. The production audit submitted markup that a local filter rejected before the provider call. In the full path a fan has five attempts per ten seconds. Moderation requires an allowed verdict and a safe category. A denied message gets 422, while unavailable screening returns 503. Only approved text is saved and then broadcast. Local mocked tests cover those branches. A successful hosted moderation and publication still needs independent evidence.

**Hinglish** — Moderation fail toh message publish nahi hoga.

**Show the code** — [`backend/src/services/chat.service.ts:50–56`](../../backend/src/services/chat.service.ts#L50-L56) · `sendChat`

```ts
export async function sendChat(id: string, demo: boolean, user: UserDocument, text: string) {
  limiter.take(String(user._id))
  await moderate(text)
  const saved = await ChatMessage.create({ matchId: id, userId: user._id, name: user.name, text, moderation: 'approved' })
  const message = present(saved, demo)
  try {
    tryGetSocketServer()?.to(await viewerRooms(id, demo)).emit('match:chat:message', message)
```

**Why this choice** — This deliberately sacrifices availability for chat while scoring can continue independently.

**Pressure test**

1. **Why count rejected attempts?** The limiter runs before moderation, which bounds repeated abuse and provider costs.
2. **What if saving succeeds but broadcasting fails?** The approved message remains in history. Re-read it instead of posting a duplicate.

**Avoid** — Using commentary-style fallback to approve chat.

## Q25 · When should Gemini retries stop, and how do they interact with queueing?

**Spoken answer**

A temporary rate limit, selected provider errors and some network failures can recover. Invalid credentials require intervention. The adapter reads Retry-After and compares it with exponential delay plus jitter. It stops when the next attempt would cross the deadline. Normal requests allow up to three attempts. For instance, if the provider asks us to wait longer than the time left, starting another call would violate the budget. The service should stop early.

**Hinglish** — Har error par loop nahi, retry ka time bhi check karo.

**Show the code** — [`backend/src/services/ai/gemini.ts:73–78`](../../backend/src/services/ai/gemini.ts#L73-L78) · `generate`

```ts
      signal.throwIfAborted()
      const { code, retry } = classify(error)
      if (!retry || attempt >= attempts) return code
      const backoff = Math.max(retryAfter, 200 * 2 ** (attempt - 1) + Math.random() * 100)
      if (Date.now() + backoff >= deadline) return code
      await delay(backoff, undefined, { signal })
```

**Why this choice** — This bounds cost and avoids simultaneous retry bursts. A short budget may prevent any retry.

**Pressure test**

1. **Where does a fourth concurrent call go at the default limit?** It waits if all three slots are active and the queue has room. Twenty waiting calls is the cap.
2. **Can a response pass JSON validation and still be wrong?** Yes. The feature must also check the answer choice, delivery facts or moderation decision.

**Avoid** — Retrying a rejected credential indefinitely.

## Q26 · You claim 376 tests and 50 viewers. Exactly what have you proved?

**Spoken answer**

The recorded audit reports 266 backend tests, 109 frontend tests and one separate load test. Locally fifty clients received 23 balls each, or 1,150 frames, including 30 replays. The maximum measured live commit-to-client delay was 6.89 milliseconds locally. A separate hosted probe observed 400 ordered frames. Stored creation timestamps and clock skew prevent me from claiming production met the one-second bound. The production cadence problem is a separate measurement.

**Hinglish** — Sab balls milna aur time par milna alag checks hain.

**Show the code** — [`backend/load/native.load.test.ts:134–139`](../../backend/load/native.load.test.ts#L134-L139) · `it` inside the fifty-viewer test starting at L32

```ts
    expect(fallback).toBeGreaterThanOrEqual(2)
    expect(ai + fallback).toBe(23)
    for (const v of viewers) expect(v.received).toEqual(expected)
    expect(Math.max(...live)).toBeLessThanOrEqual(1000)
    expect(Math.max(...total)).toBeLessThanOrEqual(1000)
    expect(report.maxGapMs).toBeLessThanOrEqual(3000)
```

**Why this choice** — A correct sequence says nothing about how late individual viewers received it.

**Pressure test**

1. **Why not run the existing fixture directly on Railway?** It owns a simulator and temporary database cleanup. The hosted probe must be read-only.
2. **How would you certify a one-second maximum?** Correlate post-commit timestamps with synchronized client receipts, include clock error bounds and inspect every live sample.

**Avoid** — Inferring a latency guarantee from zero loss.

## Q27 · Vercel loads but the live match does not. How would you isolate the fault?

**Spoken answer**

I’d start with the browser network panel and verify that the bundle calls the Railway HTTPS URL ending in /api. Then I’d check the API health response, database details and whether the demo cursor advances. For cross-origin failures I’d compare the Vercel browser origin against CLIENT_URL and any explicit socket origins. If only streaming fails, I’d inspect the upgrade and join acknowledgment. Changing a Vite variable requires rebuilding the frontend.

**Hinglish** — CLIENT_URL mein frontend origin hai, API path nahi.

**Show the code** — [`backend/src/config/env.ts:114–119`](../../backend/src/config/env.ts#L114-L119) · `checkOrigin`

```ts
  function checkOrigin(value: string, key: string) {
    if (!URL.canParse(value) || !value.startsWith('https://') || new URL(value).origin !== value) {
      ctx.addIssue({ code: 'custom', path: [key], message: 'Expected an HTTPS origin without a path' })
    }
  }
  checkOrigin(config.CLIENT_URL, 'CLIENT_URL')
```

**Why this choice** — Keeping a narrow list avoids giving every preview environment access accidentally.

**Pressure test**

1. **Why is a 200 from the frontend inconclusive?** A rewrite can return an HTML shell even if JavaScript or API initialization fails.
2. **What if REST works but Socket.IO fails?** Check the root socket origin, explicit allowed origins, upgrade response, token expiry and join acknowledgment.

**Avoid** — Adding wildcard origins to silence CORS errors.

## Q28 · The process dies after commit and before publishing. What is lost?

**Spoken answer**

The ball remains available from history although an in-memory callback may never run. Today replay and settlement reconciliation repair important consequences. For stronger delivery I would insert an outbox row in the scoring transaction and let a relay retry it. The crash test should cover both an unsent outbox item and an item published twice because the relay lost its final acknowledgment.

**Hinglish** — Database commit bach gaya, signal dobara dene ka system chahiye.

**Show the code** — [`backend/src/simulator/match-simulator.ts:29–35`](../../backend/src/simulator/match-simulator.ts#L29-L35) · `MatchSimulator.runOneDelivery`

```ts
    const committed = await this.persistence.persistBallEvent(matchId, event, this.intervalMs)
    if (!committed) return null

    this.publisher?.({
      type: 'ball.committed',
      matchId,
      result: committed,
```

**Why this choice** — A relay can repeat messages so consumers would still deduplicate by stream and sequence.

**Pressure test**

1. **Who handles delivery after a future relay crash?** A proposed relay retries outstanding outbox entries. Consumers deduplicate even if publication happened before acknowledgment.
2. **Will a connected viewer always see the final missed event?** No later gap may trigger repair. A reconnect or explicit REST refresh can be necessary.

**Avoid** — Assuming a broker alone removes the dual-write gap.

## Q29 · How would 100,000 fans change your design?

**Spoken answer**

One process currently holds the peer sets. At an illustrative one kilobyte every 2.5 seconds, a hundred thousand viewers require roughly 40 megabytes per second of payload before overhead or replay. I would distribute connection gateways, keep one fenced simulator writer per match and distribute committed events to gateways for local fan-out. MongoDB remains the replay source. I would measure memory per peer and reconnect pressure before choosing a node count.

**Hinglish** — Pehle bandwidth ka estimate banao, phir servers decide karo.

**Show the code** — [`backend/src/sockets/native-stream.ts:119–124`](../../backend/src/sockets/native-stream.ts#L119-L124) · `NativeStream.publish`

```ts
    const broadcast = (id: string, seq: number) => {
      const peers = this.rooms.get(id)
      if (!peers) return
      const data = JSON.stringify(publicBall(id, matchId, seq, ball, timestamp, score))
      for (const peer of peers) {
        if (peer.socket.readyState !== WebSocket.OPEN || seq <= peer.cursor) continue
```

**Why this choice** — I would partition gateways, fan out locally and measure regional tail latency. The current fifty-client test is only a starting point.

**Pressure test**

1. **What survives if a Redis subscriber disconnects?** Committed history in MongoDB. Pub/sub alone does not supply durable replay.
2. **Can a lease alone stop an old simulator?** No. A stale process can resume. Check a monotonically increasing fencing epoch on every protected write.

**Avoid** — Presenting a hypothetical capacity as measured.

## Q30 · What would you fix first if you had one more week?

**Spoken answer**

I’d spend the first part of the week making the hosted timing and AI failures measurable. I’d correlate each sequence with tick start, transaction completion, dispatch and synchronized receipt. For commentary I’d separate skipped work, provider errors and validation failures. Then I’d fix the dominant measured cause and repeat a bounded comparison under the same load. My release evidence would include the worst gap, delivery completeness and verified AI coverage.

**Hinglish** — Pehle measured problems solve karo, phir naya feature socho.

**Show the code** — [`backend/src/simulator/demo-scheduler.ts:35–41`](../../backend/src/simulator/demo-scheduler.ts#L35-L41) · `DemoScheduler.run`

```ts
  private async run(initial = false) {
    const deadline = performance.now() + this.interval
    try {
      if (!this.current) await this.recover()
      if (!initial && this.running) {
        const id = this.current!.matchId
        const result = await this.simulator.runOneDelivery(id)
```

**Why this choice** — The audit identifies measurable gaps. Adjust priorities to reflect your actual goals and available infrastructure.

**Pressure test**

1. **What result would change your priority?** Evidence of inconsistent scores or duplicate awards would take precedence over performance tuning.
2. **How would you know an AI fix worked?** Track eligible deliveries, verified AI updates, fallback reasons and pending age over a specified interval.

**Avoid** — Reporting a proposed roadmap as shipped work.
