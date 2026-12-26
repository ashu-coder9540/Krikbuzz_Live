# MongoDB and database design

[Study plan](00-study-roadmap.md) · [Next chapter](07-cricket-simulation-engine.md) · 11 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## 06.01 · Why embed innings inside Match?

**Difficulty** — Intermediate

**Interview Answer**

The scoreboard frequently needs innings totals, current players and the last committed sequence together. The match maintains compact current state while individual deliveries occupy separate documents. The persistence layer updates them together. For example, rendering the score should not require reading every historical delivery, while verifying an over reward still needs the individual events.

**Hinglish Explanation**

Score ek jagah rakho, detailed balls alag padho.

**Actual Project Implementation**

In `IMatch` — Compare current aggregate size with delivery history growth.

**Source Code Reference** — [`backend/src/models/match.model.ts:79–80`](../../backend/src/models/match.model.ts#L79-L80) · `IMatch`

**Code Snippet**

```ts
  lastEventSequence: number
  result: MatchResult
```

**Why This Approach**

This avoids growing a single array across unlimited demo cycles while keeping the current score easy to retrieve.

**Follow-up Questions**

- **How are teams and players related?** Players reference a team and a match selects playing XIs for its two sides. Demo setup finds a team by short name and reads a bounded roster by team ID. It fills missing squad entries from seed data.
- **Which index prevents two deliveries at position five?** A unique compound index pairs the physical match ID with its sequence number. Two matches can both contain sequence five. Two rows for that position in one match conflict. A separate unique event ID helps identify the same logical delivery.

**Common Mistake** — Embedding the entire infinite stream.

## 06.02 · How are teams and players related?

**Difficulty** — Intermediate

**Interview Answer**

Players reference a team and a match selects playing XIs for its two sides. Demo setup finds a team by short name and reads a bounded roster by team ID. It fills missing squad entries from seed data. The distinction becomes important when a roster changes later. An old scorecard should still refer to the players selected for that match.

**Hinglish Explanation**

Team roster aur match ki playing XI same concept nahi hain.

**Actual Project Implementation**

In `squad` — Check that the same player can appear in multiple matches.

**Source Code Reference** — [`backend/src/services/demo-match.service.ts:25–26`](../../backend/src/services/demo-match.service.ts#L25-L26) · `squad`

**Code Snippet**

```ts
  const roster = await Player.find({ teamId: team._id }).sort({ jerseyNumber: 1 }).limit(11)
  for (const player of players) {
```

**Why This Approach**

Shared player identities support repeated matches while the match owns its selected lineup.

**Follow-up Questions**

- **Which index prevents two deliveries at position five?** A unique compound index pairs the physical match ID with its sequence number. Two matches can both contain sequence five. Two rows for that position in one match conflict. A separate unique event ID helps identify the same logical delivery.
- **Why embed innings inside Match?** The scoreboard frequently needs innings totals, current players and the last committed sequence together. The match maintains compact current state while individual deliveries occupy separate documents. The persistence layer updates them together.

**Common Mistake** — Assuming references enforce team membership automatically.

## 06.03 · Which index prevents two deliveries at position five?

**Difficulty** — Intermediate

**Interview Answer**

A unique compound index pairs the physical match ID with its sequence number. Two matches can both contain sequence five. Two rows for that position in one match conflict. A separate unique event ID helps identify the same logical delivery. Even if two application processes both observe the same previous event, the database enforces the final uniqueness constraint at write time.

**Hinglish Explanation**

Paanchvi ball har match mein alag ho sakti hai.

**Actual Project Implementation**

In `ballEventSchema` — Insert the same sequence in two different test matches.

**Source Code Reference** — [`backend/src/models/ball-event.model.ts:250–251`](../../backend/src/models/ball-event.model.ts#L250-L251) · `ballEventSchema`

**Code Snippet**

```ts
ballEventSchema.index({ matchId: 1, sequenceNumber: 1 }, { unique: true })
ballEventSchema.index({ matchId: 1, inningsNumber: 1, sequenceNumber: 1 })
```

**Why This Approach**

The constraint survives concurrent writers even when both checked for absence.

**Follow-up Questions**

- **Why is there a partial unique stream index?** Only demo deliveries participate in the continuous public sequence. The partial filter selects the demo stream. The unique key pairs stream identity with stream sequence while ordinary matches keep their local cursors.
- **How are teams and players related?** Players reference a team and a match selects playing XIs for its two sides. Demo setup finds a team by short name and reads a bounded roster by team ID. It fills missing squad entries from seed data.

**Common Mistake** — Making sequenceNumber alone globally unique.

## 06.04 · Why is there a partial unique stream index?

**Difficulty** — Intermediate

**Interview Answer**

Only demo deliveries participate in the continuous public sequence. The partial filter selects the demo stream. The unique key pairs stream identity with stream sequence while ordinary matches keep their local cursors. For example, match A and match B may both start with local sequence one. Only a demo event needs a position in the shared replay history.

**Hinglish Explanation**

Demo ka global counter normal matches par force mat karo.

**Actual Project Implementation**

In `ballEventSchema` — Compare an ordinary event with a demo event.

**Source Code Reference** — [`backend/src/models/ball-event.model.ts:244–245`](../../backend/src/models/ball-event.model.ts#L244-L245) · `ballEventSchema`

**Code Snippet**

```ts
  unique: true, partialFilterExpression: { streamId: 'demo' },
})
```

**Why This Approach**

Unrelated rows with missing stream fields avoid collisions and unnecessary index entries.

**Follow-up Questions**

- **What does the opportunity document represent?** It identifies one server-authorized question for a particular match. The unique key combines match and target identity. Selections, reward and times describe admission. Separate work fields allow evaluation to continue after closure.
- **Which index prevents two deliveries at position five?** A unique compound index pairs the physical match ID with its sequence number. Two matches can both contain sequence five. Two rows for that position in one match conflict. A separate unique event ID helps identify the same logical delivery.

**Common Mistake** — Confusing local and stream sequence.

## 06.05 · What does the opportunity document represent?

**Difficulty** — Intermediate

**Interview Answer**

It identifies one server-authorized question for a particular match. The unique key combines match and target identity. Selections, reward and times describe admission. Separate work fields allow evaluation to continue after closure. A new match can use the same over index without reviving old predictions because the match ID is part of the identity.

**Hinglish Explanation**

Ek sawal bahut fans ke liye common hai.

**Actual Project Implementation**

In `PredictionOpportunity` — Trace an over key from creation to closure.

**Source Code Reference** — [`backend/src/models/prediction-opportunity.model.ts:114–115`](../../backend/src/models/prediction-opportunity.model.ts#L114-L115) · `PredictionOpportunity`

**Code Snippet**

```ts
schema.index({ matchId: 1, opportunityKey: 1 }, { unique: true })
schema.index({ matchId: 1, status: 1, closesAt: 1 })
```

**Why This Approach**

One authoritative target keeps all fans on the same rules but can become a hot document.

**Follow-up Questions**

- **How do you model a fan’s answer?** Prediction references a user and an opportunity, and copies match information for scoped reads. The unique pair guarantees one answer while a second index supports pending evaluation. History uses submission time and an ID tie breaker.
- **Why is there a partial unique stream index?** Only demo deliveries participate in the continuous public sequence. The partial filter selects the demo stream. The unique key pairs stream identity with stream sequence while ordinary matches keep their local cursors.

**Common Mistake** — Creating a new opportunity per fan.

## 06.06 · How do you model a fan’s answer?

**Difficulty** — Intermediate

**Interview Answer**

Prediction references a user and an opportunity, and copies match information for scoped reads. The unique pair guarantees one answer while a second index supports pending evaluation. History uses submission time and an ID tie breaker. One fan can predict two different overs and two fans can predict the same over. The uniqueness rule must permit both of those cases.

**Hinglish Explanation**

Answer fan ka hai, rules opportunity ke hain.

**Actual Project Implementation**

In `Prediction` — Compare two fans choosing the same target.

**Source Code Reference** — [`backend/src/models/prediction.model.ts:68–69`](../../backend/src/models/prediction.model.ts#L68-L69) · `Prediction`

**Code Snippet**

```ts
schema.index({ userId: 1, opportunityId: 1 }, { unique: true })
schema.index({ opportunityId: 1, status: 1, _id: 1 })
```

**Why This Approach**

Read-oriented duplication improves queries but the service must derive matching references.

**Follow-up Questions**

- **Why keep zero-point ledger entries?** An evaluated miss is different from unfinished work even though neither increases points. The ledger validates reasons and permits zero for incorrect or void results. A unique prediction ID limits settlement to one grade record.
- **What does the opportunity document represent?** It identifies one server-authorized question for a particular match. The unique key combines match and target identity. Selections, reward and times describe admission. Separate work fields allow evaluation to continue after closure.

**Common Mistake** — Accepting the fan ID from request JSON.

## 06.07 · Why keep zero-point ledger entries?

**Difficulty** — Intermediate

**Interview Answer**

An evaluated miss is different from unfinished work even though neither increases points. The ledger validates reasons and permits zero for incorrect or void results. A unique prediction ID limits settlement to one grade record. For example, a retry after an incorrect prediction should find a completed grade even though the total points have stayed exactly the same.

**Hinglish Explanation**

Zero ka record bhi batata hai grading ho chuki hai.

**Actual Project Implementation**

In `PointsLedger` — Check a valid zero-point row against an invalid positive miss.

**Source Code Reference** — [`backend/src/models/points-ledger.model.ts:27–28`](../../backend/src/models/points-ledger.model.ts#L27-L28) · `PointsLedger`

**Code Snippet**

```ts
schema.index({ predictionId: 1 }, { unique: true })
schema.index({ userId: 1, createdAt: -1, _id: -1 })
```

**Why This Approach**

This supports reconciliation and timing-based tie display without mutable balance updates.

**Follow-up Questions**

- **Why does chat fetch one extra row?** A history page needs a continuation signal without counting every stored message. The service scopes approved rows to a physical match, sorts descending by ID and fetches 31. It returns at most 30 in display order and a cursor.
- **How do you model a fan’s answer?** Prediction references a user and an opportunity, and copies match information for scoped reads. The unique pair guarantees one answer while a second index supports pending evaluation. History uses submission time and an ID tie breaker.

**Common Mistake** — Describing the ledger as positive rewards only.

## 06.08 · Why does chat fetch one extra row?

**Difficulty** — Intermediate

**Interview Answer**

A history page needs a continuation signal without counting every stored message. The service scopes approved rows to a physical match, sorts descending by ID and fetches 31. It returns at most 30 in display order and a cursor. If new messages arrive while a user reads older ones, the next cursor still identifies the boundary of the previously returned page.

**Hinglish Explanation**

Extra row se pata chalta hai aur messages bache hain.

**Actual Project Implementation**

In `history` — Fetch consecutive pages and check their boundary IDs.

**Source Code Reference** — [`backend/src/services/chat.service.ts:63–64`](../../backend/src/services/chat.service.ts#L63-L64) · `history`

**Code Snippet**

```ts
    .sort({ _id: -1 }).limit(31).lean()
  const messages = rows.slice(0, 30).reverse().map(row => present(row, demo))
```

**Why This Approach**

Cursor paging avoids repeatedly skipping a growing prefix during live inserts.

**Follow-up Questions**

- **What does optimistic concurrency protect?** A transaction can start from a snapshot another writer is about to supersede. The update checks match ID, version, live status and previous event sequence. A stale write must fail rather than replace a newer score.
- **Why keep zero-point ledger entries?** An evaluated miss is different from unfinished work even though neither increases points. The ledger validates reasons and permits zero for incorrect or void results. A unique prediction ID limits settlement to one grade record.

**Common Mistake** — Returning unapproved messages in history.

## 06.09 · What does optimistic concurrency protect?

**Difficulty** — Intermediate

**Interview Answer**

A transaction can start from a snapshot another writer is about to supersede. The update checks match ID, version, live status and previous event sequence. A stale write must fail rather than replace a newer score. For example, the match may still exist after an admin pause, but the old scoring attempt must no longer qualify for a live update.

**Hinglish Explanation**

Purani version se naya score overwrite mat karo.

**Actual Project Implementation**

In `MatchPersistenceService.persistBallEvent` — Pause after the read and before the conditional write.

**Source Code Reference** — [`backend/src/services/match-persistence.service.ts:448–449`](../../backend/src/services/match-persistence.service.ts#L448-L449) · `MatchPersistenceService.persistBallEvent`

**Code Snippet**

```ts
            __v: match.__v,
            status: 'live',
```

**Why This Approach**

The extra check handles competing state changes such as a pause while scoring.

**Follow-up Questions**

- **What is atomic about admission?** The database evaluates the clock condition and changes the opportunity inside the submission transaction. Closure touches the same document. If a conflicting transaction wins, the retried admission reads a fresh state and time. Failure rolls back the counter too.
- **Why does chat fetch one extra row?** A history page needs a continuation signal without counting every stored message. The service scopes approved rows to a physical match, sorts descending by ID and fetches 31. It returns at most 30 in display order and a cursor.

**Common Mistake** — Using a blind update by match ID.

## 06.10 · What is atomic about admission?

**Difficulty** — Intermediate

**Interview Answer**

The database evaluates the clock condition and changes the opportunity inside the submission transaction. Closure touches the same document. If a conflicting transaction wins, the retried admission reads a fresh state and time. Failure rolls back the counter too. The exclusive upper bound matters at the exact closing instant. The server should refuse an answer at that boundary even if the browser button is still visible.

**Hinglish Explanation**

Dono operations ek record par compete karte hain.

**Actual Project Implementation**

In `admit` — Test equality at the closing timestamp.

**Source Code Reference** — [`backend/src/services/prediction.service.ts:123–124`](../../backend/src/services/prediction.service.ts#L123-L124) · `admit`

**Code Snippet**

```ts
        $expr: { $and: [{ $lte: ['$opensAt', '$$NOW'] }, { $lt: ['$$NOW', '$closesAt'] }] },
      }, [{ $set: { admissionCount: { $add: ['$admissionCount', 1] }, updatedAt: '$$NOW' } }],
```

**Why This Approach**

A read followed only by an unrelated insert would leave a race.

**Follow-up Questions**

- **Why use MongoDB here instead of PostgreSQL?** A bounded innings snapshot fits a document and Mongoose already handles schema validation and transactions. The leaderboard shows the other side of that decision. Grouping and unioning collections requires explicit work that SQL could express with grouped relations and windows.
- **What does optimistic concurrency protect?** A transaction can start from a snapshot another writer is about to supersede. The update checks match ID, version, live status and previous event sequence. A stale write must fail rather than replace a newer score.

**Common Mistake** — Thinking every transaction automatically prevents write skew.

## 06.11 · Why use MongoDB here instead of PostgreSQL?

**Difficulty** — Intermediate

**Interview Answer**

A bounded innings snapshot fits a document and Mongoose already handles schema validation and transactions. The leaderboard shows the other side of that decision. Grouping and unioning collections requires explicit work that SQL could express with grouped relations and windows. If ranking dominated the workload, I would compare actual execution plans and index costs for the same data distribution and consistency requirements.

**Hinglish Explanation**

Document score ke liye convenient hai, ranking relational bhi ho sakti hai.

**Actual Project Implementation**

In `leaderboard` — Compare the leaderboard pipeline with two grouped SQL subqueries.

**Source Code Reference** — [`backend/src/services/leaderboard.service.ts:56–59`](../../backend/src/services/leaderboard.service.ts#L56-L59) · `leaderboard`

**Code Snippet**

```ts
    { $unionWith: { coll: PointsLedger.collection.name, pipeline: [
      { $match: scope },
      { $group: {
        _id: '$userId', totalPoints: { $sum: '$points' },
```

**Why This Approach**

Both stores could support this design. I would compare query plans and team expertise before migrating.

**Follow-up Questions**

- **Why embed innings inside Match?** The scoreboard frequently needs innings totals, current players and the last committed sequence together. The match maintains compact current state while individual deliveries occupy separate documents. The persistence layer updates them together.
- **What is atomic about admission?** The database evaluates the clock condition and changes the opportunity inside the submission transaction. Closure touches the same document. If a conflicting transaction wins, the retried admission reads a fresh state and time. Failure rolls back the counter too.

**Common Mistake** — Claiming PostgreSQL cannot handle live data.
