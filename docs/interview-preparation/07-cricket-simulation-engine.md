# Cricket simulation and scoring

[Study plan](00-study-roadmap.md) · [Next chapter](08-websocket-realtime.md) · 16 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## Trace one ball without running the application

Hypothetical first innings, 48/2 after 5.5 overs, local cursor 39 and cycle offset 500. A wide earlier explains why delivery count can exceed the 35 legal balls. Assume this delivery is a single and no wicket falls.

```mermaid
sequenceDiagram
 participant T as DemoScheduler
 participant S as MatchSimulator
 participant P as MatchPersistenceService
 participant M as MongoDB
 participant E as Publisher
 participant R as React
 T->>S: runOneDelivery
 S->>P: prepareDelivery
 P->>M: Check live state and close applicable keys
 P-->>S: Scoring state
 S->>S: Draw single, local sequence 40
 S->>P: persistBallEvent
 P->>P: applyBallEvent
 P->>M: Conditional match write and event insert
 M-->>P: Commit
 P-->>S: Committed result
 S->>E: ball.committed
 E-->>R: Socket.IO room update
 R->>R: applyEvent then readRoom
```

1. The demo tick waits for preparation. The current over started earlier so its pick was already locked. A speedy demo need not have a next-ball pick.
2. The generator uses local sequence 40. The engine adds one team, batter and bowler run. The legal count becomes 36, displayed as 6.0. The single and end-of-over swaps cancel. The current bowler clears.
3. The conditional match write checks the prior version and sequence. The transaction stores 49/2 and delivery 40. The public demo sequence is 540. If insertion fails, those scoring writes roll back. The earlier preparation was a separate transaction.
4. Socket.IO updates subscribed UI state. Native viewers independently receive a ball frame. Async settlement can grade the finished over. AI may later patch commentary.
5. Change only the draw to a wide. The score is still 49/2 and the public sequence is still 540, but legal progress stays 5.5. The batter gets zero and the over remains unsettled.

## 07.01 · How does a new demo begin?

**Difficulty** — Intermediate

**Interview Answer**

Startup starts one guarded scheduler instance. The initial run recovers state before normal timed deliveries. Recovery resolves the latest cycle and creates missing squad data for a fresh database. A scheduled match is started automatically. I would distinguish resuming a live match from recovering a scheduled one. A restart must not replace an innings already in progress.

**Hinglish Explanation**

Ek process ka running flag doosre process ko nahi rokta.

**Actual Project Implementation**

In `DemoScheduler.start` — Invoke start twice and inspect the active promise.

**Source Code Reference** — [`backend/src/simulator/demo-scheduler.ts:25–26`](../../backend/src/simulator/demo-scheduler.ts#L25-L26) · `DemoScheduler.start`

**Code Snippet**

```ts
      this.active = this.run(true)
    }
```

**Why This Approach**

A repeated start in this instance shares active work. It cannot exclude another container.

**Follow-up Questions**

- **How does the timer account for work?** Each tick computes a deadline before awaiting delivery work. For a 2500 ms interval and 400 ms of work, the next wait is roughly 2100 ms. After an overrun it schedules with zero remaining delay.
- **What happens before the random draw?** The simulator asks persistence to prepare the next delivery. The preparation transaction checks that the match is live and closes relevant opportunities before returning scoring state. No eligible match means no generation.

**Common Mistake** — Claiming a distributed lock.

## 07.02 · How does the timer account for work?

**Difficulty** — Intermediate

**Interview Answer**

Each tick computes a deadline before awaiting delivery work. For a 2500 ms interval and 400 ms of work, the next wait is roughly 2100 ms. After an overrun it schedules with zero remaining delay. If a database operation takes four seconds, scheduling another tick immediately still leaves a gap. I would inspect that work before reducing the nominal interval.

**Hinglish Explanation**

Kaam ka time interval mein se minus hota hai.

**Actual Project Implementation**

In `DemoScheduler.run` — Simulate 3.2 seconds of work on a 2.5-second budget.

**Source Code Reference** — [`backend/src/simulator/demo-scheduler.ts:65–66`](../../backend/src/simulator/demo-scheduler.ts#L65-L66) · `DemoScheduler.run`

**Code Snippet**

```ts
      }, Math.max(0, deadline - performance.now()))
    }
```

**Why This Approach**

Serial scheduling avoids overlap but cannot recover time already spent on a slow transaction.

**Follow-up Questions**

- **What happens before the random draw?** The simulator asks persistence to prepare the next delivery. The preparation transaction checks that the match is live and closes relevant opportunities before returning scoring state. No eligible match means no generation.
- **How does a new demo begin?** Startup starts one guarded scheduler instance. The initial run recovers state before normal timed deliveries. Recovery resolves the latest cycle and creates missing squad data for a fresh database. A scheduled match is started automatically.

**Common Mistake** — Promising precise setTimeout timing.

## 07.03 · What happens before the random draw?

**Difficulty** — Intermediate

**Interview Answer**

The simulator asks persistence to prepare the next delivery. The preparation transaction checks that the match is live and closes relevant opportunities before returning scoring state. No eligible match means no generation. An admin pause between preparation and commit is another important edge case. Persistence must independently confirm that the match can still accept the event.

**Hinglish Explanation**

Pehle prediction lock karo phir result draw karo.

**Actual Project Implementation**

In `MatchSimulator.runOneDelivery` — Try to tick a paused match.

**Source Code Reference** — [`backend/src/simulator/match-simulator.ts:19–20`](../../backend/src/simulator/match-simulator.ts#L19-L20) · `MatchSimulator.runOneDelivery`

**Code Snippet**

```ts
    const match = await this.persistence.prepareDelivery(matchId)
    if (!match || match.status !== 'live' || match.currentInnings === null) {
```

**Why This Approach**

Early locking protects fairness even when generation or saving takes longer than expected.

**Follow-up Questions**

- **How do weights become a ball outcome?** A random value is scaled to a percentage and compared with cumulative weights. The first threshold strictly above the draw wins. An uncovered draw falls through to a dot. A deterministic generator can target either side of a boundary.
- **How does the timer account for work?** Each tick computes a deadline before awaiting delivery work. For a 2500 ms interval and 400 ms of work, the next wait is roughly 2100 ms. After an overrun it schedules with zero remaining delay.

**Common Mistake** — Generating outcomes in React.

## 07.04 · How do weights become a ball outcome?

**Difficulty** — Intermediate

**Interview Answer**

A random value is scaled to a percentage and compared with cumulative weights. The first threshold strictly above the draw wins. An uncovered draw falls through to a dot. A deterministic generator can target either side of a boundary. If the roll exactly equals a cumulative threshold, the strict comparison moves to the following interval. That gives me a precise boundary test.

**Hinglish Explanation**

Har outcome ka interval banta hai, draw jis interval mein hai wahi select hota hai.

**Actual Project Implementation**

In `generateBallOutcome` — Set the roll exactly on a cumulative boundary.

**Source Code Reference** — [`backend/src/simulator/ball-generator.ts:39–40`](../../backend/src/simulator/ball-generator.ts#L39-L40) · `generateBallOutcome`

**Code Snippet**

```ts
    if (roll < cumulative) return outcome
  }
```

**Why This Approach**

This is compact and testable but misconfigured weights can bias dots.

**Follow-up Questions**

- **How is a new bowler selected?** An existing bowler continues during the over. Otherwise the generator looks at the fielding XI. It filters out the previous bowler and players with 24 legal balls, then draws a candidate. A first-player fallback exists if selection fails.
- **What happens before the random draw?** The simulator asks persistence to prepare the next delivery. The preparation transaction checks that the match is live and closes relevant opportunities before returning scoring state. No eligible match means no generation.

**Common Mistake** — Assuming each listed outcome is equally likely.

## 07.05 · How is a new bowler selected?

**Difficulty** — Intermediate

**Interview Answer**

An existing bowler continues during the over. Otherwise the generator looks at the fielding XI. It filters out the previous bowler and players with 24 legal balls, then draws a candidate. A first-player fallback exists if selection fails. I would also distinguish the current bowler from a new selection. An illegal delivery should not start a new bowler selection for the same over.

**Hinglish Explanation**

Normal filter aur fallback dono trace karo.

**Actual Project Implementation**

In `generateBallEvent` — Construct a roster with no eligible candidates.

**Source Code Reference** — [`backend/src/simulator/ball-generator.ts:82–83`](../../backend/src/simulator/ball-generator.ts#L82-L83) · `generateBallEvent`

**Code Snippet**

```ts
        (innings.bowlingStats.find((stat) => stat.playerId === playerId)?.legalBalls ?? 0) < 24,
    )
```

**Why This Approach**

I would specifically test exhausted candidates because the fallback can bypass the intended filter.

**Follow-up Questions**

- **What is the difference between an attempt and a legal ball?** Every generated delivery gets the next event sequence, even when over progress stays unchanged. A wide adds one wide and a no-ball adds one no-ball in this generator. Both are illegal. Generated byes and leg byes are zero.
- **How do weights become a ball outcome?** A random value is scaled to a percentage and compared with cumulative weights. The first threshold strictly above the draw wins. An uncovered draw falls through to a dot. A deterministic generator can target either side of a boundary.

**Common Mistake** — Promising every fallback enforces the bowling cap.

## 07.06 · What is the difference between an attempt and a legal ball?

**Difficulty** — Intermediate

**Interview Answer**

Every generated delivery gets the next event sequence, even when over progress stays unchanged. A wide adds one wide and a no-ball adds one no-ball in this generator. Both are illegal. Generated byes and leg byes are zero. Two attempts can therefore refer to the same upcoming legal ball. They must still have separate sequence numbers for replay and auditing.

**Hinglish Explanation**

Wide ke baad bhi next legal ball ka number wahi hai.

**Actual Project Implementation**

In `generateBallEvent` — Compare sequence and legal count across consecutive wides.

**Source Code Reference** — [`backend/src/simulator/ball-generator.ts:127–129`](../../backend/src/simulator/ball-generator.ts#L127-L129) · `generateBallEvent`

**Code Snippet**

```ts
  const isLegalDelivery = !isWide && !isNoBall
  const totalRuns =
    runsOffBat + extras.wides + extras.noBalls
```

**Why This Approach**

Event identity must survive repeated ball positions so over notation cannot be the primary key.

**Follow-up Questions**

- **How do team and individual scores differ?** The engine clones the input and computes team runs from bat runs plus extras. It updates the innings total and separate extras counters. The batter gets bat runs only. The bowler is charged bat runs, wides and no-balls.
- **How is a new bowler selected?** An existing bowler continues during the over. Otherwise the generator looks at the fielding XI. It filters out the previous bowler and players with 24 legal balls, then draws a candidate. A first-player fallback exists if selection fails.

**Common Mistake** — Saying the generator simulates every possible extra.

## 07.07 · How do team and individual scores differ?

**Difficulty** — Intermediate

**Interview Answer**

The engine clones the input and computes team runs from bat runs plus extras. It updates the innings total and separate extras counters. The batter gets bat runs only. The bowler is charged bat runs, wides and no-balls. For example, two byes add two team runs without adding two bat runs. The generator and the scoring model support different ranges of situations.

**Hinglish Explanation**

Team ko extras milte hain, batter ko sirf bat ke runs.

**Actual Project Implementation**

In `applyBallEvent` — Reconcile bat, team and bowler runs for two byes.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:87–88`](../../backend/src/engine/scoring.engine.ts#L87-L88) · `applyBallEvent`

**Code Snippet**

```ts
  innings.runs += totalRuns
  innings.extras.wides += event.extras.wides
```

**Why This Approach**

These separate views explain why summing batter runs can understate the team total.

**Follow-up Questions**

- **Why is 4.5 overs different from 4.5 decimal units?** Cricket notation counts full groups of six plus remaining legal balls. The engine increments innings, bowler and current-over counters only on legal attempts. At 29 legal balls the display is 4.5. At 30 it becomes 5.0.
- **What is the difference between an attempt and a legal ball?** Every generated delivery gets the next event sequence, even when over progress stays unchanged. A wide adds one wide and a no-ball adds one no-ball in this generator. Both are illegal. Generated byes and leg byes are zero.

**Common Mistake** — Charging leg byes to the bowler.

## 07.08 · Why is 4.5 overs different from 4.5 decimal units?

**Difficulty** — Intermediate

**Interview Answer**

Cricket notation counts full groups of six plus remaining legal balls. The engine increments innings, bowler and current-over counters only on legal attempts. At 29 legal balls the display is 4.5. At 30 it becomes 5.0. For a run-rate calculation I would use the ratio of runs to legal balls multiplied by six and handle zero legal balls explicitly.

**Hinglish Explanation**

Chaar over aur paanch ball matlab untees legal ball.

**Actual Project Implementation**

In `applyBallEvent` — Calculate overs at 5, 6 and 7 legal balls.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:107–109`](../../backend/src/engine/scoring.engine.ts#L107-L109) · `applyBallEvent`

**Code Snippet**

```ts
    innings.legalBalls += 1
    bowler.legalBalls += 1
    innings.currentOverLegalBalls += 1
```

**Why This Approach**

Integer counters avoid rounding problems in over limits and run rates.

**Follow-up Questions**

- **How do you determine strike after the last single?** Odd running runs change ends, and completion of an over changes ends again. The engine uses bat-run parity or running extras. If the sixth legal ball is a single with both batters active, two swaps leave the original striker facing next.
- **How do team and individual scores differ?** The engine clones the input and computes team runs from bat runs plus extras. It updates the innings total and separate extras counters. The batter gets bat runs only. The bowler is charged bat runs, wides and no-balls.

**Common Mistake** — Multiplying the displayed decimal by six.

## 07.09 · How do you determine strike after the last single?

**Difficulty** — Intermediate

**Interview Answer**

Odd running runs change ends, and completion of an over changes ends again. The engine uses bat-run parity or running extras. If the sixth legal ball is a single with both batters active, two swaps leave the original striker facing next. I would repeat the example on the fifth legal ball. Only the run swap applies then, so the next striker should be different.

**Hinglish Explanation**

Ek run pe swap, over end pe dobara swap.

**Actual Project Implementation**

In `applyBallEvent` — Trace the two swaps with named batters.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:119–120`](../../backend/src/engine/scoring.engine.ts#L119-L120) · `applyBallEvent`

**Code Snippet**

```ts
  let strikerChanges = event.runsOffBat % 2 === 1
  const hasRunningExtras = event.extras.byes > 0 || event.extras.legByes > 0
```

**Why This Approach**

Walking through the two operations prevents an easy end-of-over bug.

**Follow-up Questions**

- **Why might a wicket leave the bowler’s wicket count unchanged?** A run-out dismisses a batter and increments team wickets without crediting the bowler. The engine tracks the dismissed player, writes dismissal details and replaces the appropriate end while wickets remain. The generator can dismiss the non-striker too.
- **Why is 4.5 overs different from 4.5 decimal units?** Cricket notation counts full groups of six plus remaining legal balls. The engine increments innings, bowler and current-over counters only on legal attempts. At 29 legal balls the display is 4.5. At 30 it becomes 5.0.

**Common Mistake** — Swapping just once on the sixth-ball single.

## 07.10 · Why might a wicket leave the bowler’s wicket count unchanged?

**Difficulty** — Advanced

**Interview Answer**

A run-out dismisses a batter and increments team wickets without crediting the bowler. The engine tracks the dismissed player, writes dismissal details and replaces the appropriate end while wickets remain. The generator can dismiss the non-striker too. If the non-striker is dismissed, I would check that the replacement enters at the right end and that the surviving batter is not marked out.

**Hinglish Explanation**

Run-out team wicket hai, bowler wicket nahi.

**Actual Project Implementation**

In `applyBallEvent` — Dismiss the non-striker with nine wickets down.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:144–145`](../../backend/src/engine/scoring.engine.ts#L144-L145) · `applyBallEvent`

**Code Snippet**

```ts
    if (event.wicket.dismissalType !== 'run_out') {
      bowler.wickets += 1
```

**Why This Approach**

Team wickets and bowling figures must therefore be asserted separately.

**Follow-up Questions**

- **When is a maiden credited?** The over must finish on a legal delivery with zero runs charged to the bowler in this implementation. The engine tracks current-over bowler runs, credits a maiden when appropriate, stores the previous bowler and resets the over counters.
- **How do you determine strike after the last single?** Odd running runs change ends, and completion of an over changes ends again. The engine uses bat-run parity or running extras. If the sixth legal ball is a single with both batters active, two swaps leave the original striker facing next.

**Common Mistake** — Always replacing the striker.

## 07.11 · When is a maiden credited?

**Difficulty** — Advanced

**Interview Answer**

The over must finish on a legal delivery with zero runs charged to the bowler in this implementation. The engine tracks current-over bowler runs, credits a maiden when appropriate, stores the previous bowler and resets the over counters. On the next delivery the generator can select another bowler. That next choice depends on the previous bowler state preserved at the boundary.

**Hinglish Explanation**

Team runs aur bowler ke charged runs alag rakho.

**Actual Project Implementation**

In `applyBallEvent` — Use a bye-only over to distinguish team and bowler totals.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:172–173`](../../backend/src/engine/scoring.engine.ts#L172-L173) · `applyBallEvent`

**Code Snippet**

```ts
    if (innings.currentOverBowlerRuns === 0) bowler.maidens += 1
    if (innings.striker && innings.nonStriker) {
```

**Why This Approach**

This lets a team receive byes without necessarily denying a maiden.

**Follow-up Questions**

- **Can a chase end on a wide?** Yes. The chase condition checks runs against the target separately from the legal-ball limit. A wide that supplies the final run satisfies that condition. The innings can also finish through ten wickets or reaching the configured overs.
- **Why might a wicket leave the bowler’s wicket count unchanged?** A run-out dismisses a batter and increments team wickets without crediting the bowler. The engine tracks the dismissed player, writes dismissal details and replaces the appropriate end while wickets remain. The generator can dismiss the non-striker too.

**Common Mistake** — Counting six attempted deliveries as a completed over.

## 07.12 · Can a chase end on a wide?

**Difficulty** — Advanced

**Interview Answer**

Yes. The chase condition checks runs against the target separately from the legal-ball limit. A wide that supplies the final run satisfies that condition. The innings can also finish through ten wickets or reaching the configured overs. I would verify both the match result and the incomplete-over grade. A successful chase can leave a valid pending pick with no complete target over.

**Hinglish Explanation**

Winning wide pe match khatam, over adhoora reh sakta hai.

**Actual Project Implementation**

In `applyBallEvent` — Start one run short of target with five wickets left.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:194–195`](../../backend/src/engine/scoring.engine.ts#L194-L195) · `applyBallEvent`

**Code Snippet**

```ts
  if (event.inningsNumber === 2 && innings.target !== null && innings.runs >= innings.target) {
    innings.isCompleted = true
```

**Why This Approach**

This means match completion and over completion are independent facts for prediction settlement.

**Follow-up Questions**

- **What changes at the innings break?** After innings one the engine moves to innings_break, clears the active innings and prepares the chase. The demo scheduler resumes the break through persistence. Second-innings completion instead sets completed and computes a result.
- **When is a maiden credited?** The over must finish on a legal delivery with zero runs charged to the bowler in this implementation. The engine tracks current-over bowler runs, credits a maiden when appropriate, stores the previous bowler and resets the over counters.

**Common Mistake** — Waiting for the sixth legal delivery to declare a winner.

## 07.13 · What changes at the innings break?

**Difficulty** — Advanced

**Interview Answer**

After innings one the engine moves to innings_break, clears the active innings and prepares the chase. The demo scheduler resumes the break through persistence. Second-innings completion instead sets completed and computes a result. If the second innings ends level with the first, the result helper records a tie, which has a separate consequence for match-winner predictions.

**Hinglish Explanation**

Pehli innings ke baad target ready hai par next delivery se pehle resume chahiye.

**Actual Project Implementation**

In `applyBallEvent` — Trace the active innings pointer at the break.

**Source Code Reference** — [`backend/src/engine/scoring.engine.ts:204–205`](../../backend/src/engine/scoring.engine.ts#L204-L205) · `applyBallEvent`

**Code Snippet**

```ts
      match.status = 'innings_break'
      match.currentInnings = null
```

**Why This Approach**

Separate transitions let ordinary simulation and the demo use different break timing.

**Follow-up Questions**

- **How do two competing writers affect sequence five?** Both might construct a candidate for the same next position. A stable event ID detects committed retries. The match cursor and version guard stale attempts and the unique index prevents a second insert. The transaction couples score and history.
- **Can a chase end on a wide?** Yes. The chase condition checks runs against the target separately from the legal-ball limit. A wide that supplies the final run satisfies that condition. The innings can also finish through ten wickets or reaching the configured overs.

**Common Mistake** — Resetting the match event counter between innings.

## 07.14 · How do two competing writers affect sequence five?

**Difficulty** — Advanced

**Interview Answer**

Both might construct a candidate for the same next position. A stable event ID detects committed retries. The match cursor and version guard stale attempts and the unique index prevents a second insert. The transaction couples score and history. In an integration test I would deliberately overlap the requests and assert one stored sequence, a matching score and no second published delivery.

**Hinglish Explanation**

Do draws ho sakte hain par ek position par ek committed event chahiye.

**Actual Project Implementation**

In `MatchPersistenceService.persistBallEvent` — Compare a stable retry with an unexpected sequence jump.

**Source Code Reference** — [`backend/src/services/match-persistence.service.ts:427–428`](../../backend/src/services/match-persistence.service.ts#L427-L428) · `MatchPersistenceService.persistBallEvent`

**Code Snippet**

```ts
        const stableEventId = `sim-${matchId}-${event.sequenceNumber}`
        const existing = await BallEvent.findOne({ eventId: stableEventId })
```

**Why This Approach**

This protects data integrity but wasted work and scheduling races still justify a single owner.

**Follow-up Questions**

- **How would you investigate an occupied sequence after restart?** I would first compare the persisted match cursor with the actual event count and stream tail. Recovery checks ownership, sequence bounds and the offset relationship. A conflict stops unsafe advancement. I would preserve the records and inspect which environment created them.
- **What changes at the innings break?** After innings one the engine moves to innings_break, clears the active innings and prepares the chase. The demo scheduler resumes the break through persistence. Second-innings completion instead sets completed and computes a result.

**Common Mistake** — Relying only on the in-memory timer.

## 07.15 · How would you investigate an occupied sequence after restart?

**Difficulty** — Advanced

**Interview Answer**

I would first compare the persisted match cursor with the actual event count and stream tail. Recovery checks ownership, sequence bounds and the offset relationship. A conflict stops unsafe advancement. I would preserve the records and inspect which environment created them. I would also inspect the database selection used by tests. A separate name is necessary, and a disposable server removes more opportunities for accidental contamination.

**Hinglish Explanation**

Pehle mismatch ka proof lo, seedha record delete mat karo.

**Actual Project Implementation**

In `ensureDemo` — Compare count, highest sequence and stream tail before any repair.

**Source Code Reference** — [`backend/src/services/demo-match.service.ts:49–50`](../../backend/src/services/demo-match.service.ts#L49-L50) · `ensureDemo`

**Code Snippet**

```ts
    await BallEvent.countDocuments({ matchId: match._id }) !== match.lastEventSequence ||
    await BallEvent.exists({ matchId: match._id, $or: [
```

**Why This Approach**

An automatic delete could remove genuine match history or hide a test isolation issue.

**Follow-up Questions**

- **How does rollover preserve public replay?** A completed T20 remains stored. The next cycle receives a new match ID and an offset equal to the prior stream tail. If the old offset was 500 and 210 events committed, the next offset is 710. Its first local delivery becomes public sequence 711.
- **How do two competing writers affect sequence five?** Both might construct a candidate for the same next position. A stable event ID detects committed retries. The match cursor and version guard stale attempts and the unique index prevents a second insert. The transaction couples score and history.

**Common Mistake** — Assuming every conflict is leftover test data.

## 07.16 · How does rollover preserve public replay?

**Difficulty** — Advanced

**Interview Answer**

A completed T20 remains stored. The next cycle receives a new match ID and an offset equal to the prior stream tail. If the old offset was 500 and 210 events committed, the next offset is 710. Its first local delivery becomes public sequence 711. A fan returning with cursor 710 can request the next frame without knowing the new ObjectId, while old match-specific predictions remain isolated.

**Hinglish Explanation**

Naya score zero se, public sequence 711 se.

**Actual Project Implementation**

In `ensureDemo` — Calculate the first public sequence of a third cycle.

**Source Code Reference** — [`backend/src/services/demo-match.service.ts:64–65`](../../backend/src/services/demo-match.service.ts#L64-L65) · `ensureDemo`

**Code Snippet**

```ts
      demoCycle: (match?.demoCycle ?? 0) + 1, demoOffset: cursor,
      title: 'India vs Australia', venue: 'Simulated cricket', scheduledAt: new Date(),
```

**Why This Approach**

Fans resume across cycles while old predictions and scores remain tied to their own physical match.

**Follow-up Questions**

- **How does a new demo begin?** Startup starts one guarded scheduler instance. The initial run recovers state before normal timed deliveries. Recovery resolves the latest cycle and creates missing squad data for a fresh database. A scheduled match is started automatically.
- **How would you investigate an occupied sequence after restart?** I would first compare the persisted match cursor with the actual event count and stream tail. Recovery checks ownership, sequence bounds and the offset relationship. A conflict stops unsafe advancement. I would preserve the records and inspect which environment created them.

**Common Mistake** — Resetting the public cursor to one.
