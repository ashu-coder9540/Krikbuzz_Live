# Predictions and leaderboards

[Study plan](00-study-roadmap.md) · [Next chapter](10-gemini-ai-integration.md) · 14 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## Work an over on paper

POST `/api/matches/demo/predictions` as a fan with `{"innings":1,"over":9,"bucket":"6-10"}` only when offered. This is an illustration. Use an isolated fixture for practice. Internal target index 8 is pinned to the current match. The first attempt closes the gate before generation.

| Attempt | Outcome | Legal balls so far | Total |
|---|---|---:|---:|
|1|Wide|0|1|
|2|Single|1|2|
|3|Dot|2|2|
|4|Four|3|6|
|5|Dot|4|6|
|6|Two|5|8|
|7|Dot|6|8|

| Pick vs actual | 0-5 | 6-10 | 11+ |
|---|---:|---:|---:|
|0-5|10|3|0|
|6-10|3|10|3|
|11+|0|3|10|

The submitted pick earns 10. Each grade commits alongside a ledger row. A second evaluation should find no pending transition. If notification fails, refresh REST history. If the chase ended at attempt six, the legal count would be five and this over would be void.

## 09.01 · Trace a fan selecting over nine.

**Difficulty** — Intermediate

**Interview Answer**

The fan submits innings, a one-based over and a bucket to the authenticated match predictions route. The service resolves demo to a physical match and constructs an opportunity key using the zero-based index. Admission then works with that exact opportunity. The response can then present a human-readable over again. I would verify that over one in the second innings cannot collide with over one in the first.

**Hinglish Explanation**

Over 9 UI mein hai, storage index 8 hai.

**Actual Project Implementation**

In `submitOver` — Check the physical match ID before and after rollover.

**Source Code Reference** — [`backend/src/services/prediction.service.ts:84–85`](../../backend/src/services/prediction.service.ts#L84-L85) · `submitOver`

**Code Snippet**

```ts
  const opportunityKey = overKey(input.innings, input.over - 1)
  // Pin the cycle before any retries. Never redirect a racing pick into a new T20.
```

**Why This Approach**

Pinning the ID before retries prevents a pick moving to a new cycle.

**Follow-up Questions**

- **Does a 24-hour closing timestamp mean all-day betting?** No. The long expiry bounds abandoned records. The real cutoff is the first attempt of the target over. The service opens one opportunity for the target and stores its reward settings. Preparation locks it before the first draw, even for a wide.
- **Why lock before rather than after scoring?** Once a delivery is generated its outcome could become knowable before persistence completes. Preparation locks the next sequence and includes the over key at a six-ball boundary. Persistence also locks target keys defensively within its scoring transaction.

**Common Mistake** — Trusting a client-supplied cycle or reward.

## 09.02 · Does a 24-hour closing timestamp mean all-day betting?

**Difficulty** — Intermediate

**Interview Answer**

No. The long expiry bounds abandoned records. The real cutoff is the first attempt of the target over. The service opens one opportunity for the target and stores its reward settings. Preparation locks it before the first draw, even for a wide. Repeated wides make it difficult to predict the exact start time from a timer. That is why I would check both the opportunity status and the delivery boundary.

**Hinglish Explanation**

Expiry safety limit hai, actual lock pehli attempt se pehle.

**Actual Project Implementation**

In `openOver` — Inspect a late pick while the safety timestamp is still in the future.

**Source Code Reference** — [`backend/src/services/opportunity.service.ts:56–57`](../../backend/src/services/opportunity.service.ts#L56-L57) · `openOver`

**Code Snippet**

```ts
    opensAt, closesAt: new Date(opensAt.getTime() + 24 * 60 * 60 * 1000),
  }).save({ session })
```

**Why This Approach**

This avoids estimating the duration of an over containing illegal balls.

**Follow-up Questions**

- **Why lock before rather than after scoring?** Once a delivery is generated its outcome could become knowable before persistence completes. Preparation locks the next sequence and includes the over key at a six-ball boundary. Persistence also locks target keys defensively within its scoring transaction.
- **Trace a fan selecting over nine.** The fan submits innings, a one-based over and a bucket to the authenticated match predictions route. The service resolves demo to a physical match and constructs an opportunity key using the zero-based index. Admission then works with that exact opportunity.

**Common Mistake** — Using closesAt alone for over eligibility.

## 09.03 · Why lock before rather than after scoring?

**Difficulty** — Intermediate

**Interview Answer**

Once a delivery is generated its outcome could become knowable before persistence completes. Preparation locks the next sequence and includes the over key at a six-ball boundary. Persistence also locks target keys defensively within its scoring transaction. Even if a process fails after preparation, a previously closed gate should not accept a new guess just because the score is still unchanged.

**Hinglish Explanation**

Pehli wide bhi prediction band karti hai.

**Actual Project Implementation**

In `MatchPersistenceService.prepareDelivery` — Trace the first no-ball through the target lock.

**Source Code Reference** — [`backend/src/services/match-persistence.service.ts:408–409`](../../backend/src/services/match-persistence.service.ts#L408-L409) · `MatchPersistenceService.prepareDelivery`

**Code Snippet**

```ts
      await lockWindows(matchId, session, keys)
      return toScoringMatch(match)
```

**Why This Approach**

The extra transaction costs latency but separates the fairness cutoff from final publication.

**Follow-up Questions**

- **What happens when submission races closure?** Admission increments a counter on the very opportunity that closure updates. A conditional filter checks identity, OPEN state and the database time interval. A failed admission returns conflict. Insertion uses the same transaction session.
- **Does a 24-hour closing timestamp mean all-day betting?** No. The long expiry bounds abandoned records. The real cutoff is the first attempt of the target over. The service opens one opportunity for the target and stores its reward settings. Preparation locks it before the first draw, even for a wide.

**Common Mistake** — Assuming only a legal delivery starts the lock.

## 09.04 · What happens when submission races closure?

**Difficulty** — Intermediate

**Interview Answer**

Admission increments a counter on the very opportunity that closure updates. A conditional filter checks identity, OPEN state and the database time interval. A failed admission returns conflict. Insertion uses the same transaction session. For example, a transaction retried after closure must check the current predicate. A previously accepted browser countdown is irrelevant to that decision.

**Hinglish Explanation**

Sirf read karna kaafi nahi, shared record par write bhi hai.

**Actual Project Implementation**

In `admit` — Draw both transaction commit orders.

**Source Code Reference** — [`backend/src/services/prediction.service.ts:124–125`](../../backend/src/services/prediction.service.ts#L124-L125) · `admit`

**Code Snippet**

```ts
      }, [{ $set: { admissionCount: { $add: ['$admissionCount', 1] }, updatedAt: '$$NOW' } }],
      { session, returnDocument: 'after' })
```

**Why This Approach**

Competing writes force conflict detection even though the two operations otherwise affect different documents.

**Follow-up Questions**

- **Two devices submit simultaneously. Who wins?** Both requests might appear eligible when they start. Only one user and opportunity combination may persist. The database unique index arbitrates. The rejected transaction cannot leave a second pick, and the API converts the duplicate into a conflict.
- **Why lock before rather than after scoring?** Once a delivery is generated its outcome could become knowable before persistence completes. Preparation locks the next sequence and includes the over key at a six-ball boundary. Persistence also locks target keys defensively within its scoring transaction.

**Common Mistake** — Relying on disabling the submit button.

## 09.05 · Two devices submit simultaneously. Who wins?

**Difficulty** — Intermediate

**Interview Answer**

Both requests might appear eligible when they start. Only one user and opportunity combination may persist. The database unique index arbitrates. The rejected transaction cannot leave a second pick, and the API converts the duplicate into a conflict. A fan should see a useful duplicate message and be able to retrieve the existing answer rather than guessing whether a network retry created another one.

**Hinglish Explanation**

Ek fan ke do tabs, database mein ek answer.

**Actual Project Implementation**

In `Prediction` — Verify the number of stored picks after both responses.

**Source Code Reference** — [`backend/src/models/prediction.model.ts:68–69`](../../backend/src/models/prediction.model.ts#L68-L69) · `Prediction`

**Code Snippet**

```ts
schema.index({ userId: 1, opportunityId: 1 }, { unique: true })
schema.index({ opportunityId: 1, status: 1, _id: 1 })
```

**Why This Approach**

This remains correct across tabs where client-local submission flags cannot coordinate.

**Follow-up Questions**

- **How do extras affect a bucket?** Count all team runs in the target over and count only legal attempts toward six. For a wide followed by 1, 0, 4, 0, 2 and 0 the total is eight. Seven records produced six legal deliveries. Evidence must be contiguous.
- **What happens when submission races closure?** Admission increments a counter on the very opportunity that closure updates. A conditional filter checks identity, OPEN state and the database time interval. A failed admission returns conflict. Insertion uses the same transaction session.

**Common Mistake** — Checking duplicates only with findOne.

## 09.06 · How do extras affect a bucket?

**Difficulty** — Intermediate

**Interview Answer**

Count all team runs in the target over and count only legal attempts toward six. For a wide followed by 1, 0, 4, 0, 2 and 0 the total is eight. Seven records produced six legal deliveries. Evidence must be contiguous. A complete test should verify the resulting run bucket, the two sequence boundaries and the exact number of legal deliveries before checking points.

**Hinglish Explanation**

Wide ka run jodo par legal count mat badhao.

**Actual Project Implementation**

In `resolveOutcome` — Label every legal ball in the seven-record example.

**Source Code Reference** — [`backend/src/services/prediction-outcome.ts:68–69`](../../backend/src/services/prediction-outcome.ts#L68-L69) · `resolveOutcome`

**Code Snippet**

```ts
      actualRuns += ball.totalRuns
      if (ball.isLegalDelivery) legal++
```

**Why This Approach**

Counting only the first six rows could misgrade an over with multiple extras.

**Follow-up Questions**

- **How does the 10/3/0 rule work?** The ordered bucket indices turn distance into a grade. Distance zero is exact and one is adjacent. Eight runs makes 6-10 exact and both neighbors adjacent. Four runs makes 11+ a miss. The frozen opportunity terms translate grades into points.
- **Two devices submit simultaneously. Who wins?** Both requests might appear eligible when they start. Only one user and opportunity combination may persist. The database unique index arbitrates. The rejected transaction cannot leave a second pick, and the API converts the duplicate into a conflict.

**Common Mistake** — Summing runsOffBat only.

## 09.07 · How does the 10/3/0 rule work?

**Difficulty** — Intermediate

**Interview Answer**

The ordered bucket indices turn distance into a grade. Distance zero is exact and one is adjacent. Eight runs makes 6-10 exact and both neighbors adjacent. Four runs makes 11+ a miss. The frozen opportunity terms translate grades into points. The reason to preserve the grade is visible on the dashboard. A fan can earn three points without increasing the number of exact predictions.

**Hinglish Explanation**

Beech wale result ke dono side teen points hain.

**Actual Project Implementation**

In `gradeBucket` — Work through all three choices against a total of four.

**Source Code Reference** — [`backend/src/utils/over-bucket.ts:23–24`](../../backend/src/utils/over-bucket.ts#L23-L24) · `gradeBucket`

**Code Snippet**

```ts
  return pick === actual ? 'CORRECT' : Math.abs(pick - actual) === 1 ? 'ADJACENT' : 'INCORRECT'
}
```

**Why This Approach**

A distinct adjacent status preserves partial credit without inflating exact accuracy.

**Follow-up Questions**

- **How do you handle an incomplete final over?** A target that can still finish remains unresolved. An innings that ends early makes its unfinished over void. The resolver checks legal-ball progress and innings status. If the match claims a full over but history is inconsistent, the service raises an evidence error instead.
- **How do extras affect a bucket?** Count all team runs in the target over and count only legal attempts toward six. For a wide followed by 1, 0, 4, 0, 2 and 0 the total is eight. Seven records produced six legal deliveries. Evidence must be contiguous.

**Common Mistake** — Treating every non-exact answer as zero.

## 09.08 · How do you handle an incomplete final over?

**Difficulty** — Intermediate

**Interview Answer**

A target that can still finish remains unresolved. An innings that ends early makes its unfinished over void. The resolver checks legal-ball progress and innings status. If the match claims a full over but history is inconsistent, the service raises an evidence error instead. I would compare a chase won in five balls against an innings claiming six with the last row missing. They demand different recovery decisions.

**Hinglish Explanation**

Adhoora over aur missing record alag problems hain.

**Actual Project Implementation**

In `resolveOutcome` — Contrast a chase ending early with a corrupt six-ball history.

**Source Code Reference** — [`backend/src/services/prediction-outcome.ts:53–54`](../../backend/src/services/prediction-outcome.ts#L53-L54) · `resolveOutcome`

**Code Snippet**

```ts
      return { status: 'VOID', voidReason: 'Incomplete or unplayed over' } as const
    }
```

**Why This Approach**

Voiding a genuine early finish is fair. Missing rows in a completed over require investigation.

**Follow-up Questions**

- **What next-ball categories are actually implemented?** The resolver validates the evidence before applying precedence. Wicket wins first, followed by wide and no-ball. Four or six bat runs map to BOUNDARY. Remaining deliveries become DOT or RUNS. Fast demo ticks suppress short next-ball windows.
- **How does the 10/3/0 rule work?** The ordered bucket indices turn distance into a grade. Distance zero is exact and one is adjacent. Eight runs makes 6-10 exact and both neighbors adjacent. Four runs makes 11+ a miss. The frozen opportunity terms translate grades into points.

**Common Mistake** — Grading three deliveries as a full over.

## 09.09 · What next-ball categories are actually implemented?

**Difficulty** — Intermediate

**Interview Answer**

The resolver validates the evidence before applying precedence. Wicket wins first, followed by wide and no-ball. Four or six bat runs map to BOUNDARY. Remaining deliveries become DOT or RUNS. Fast demo ticks suppress short next-ball windows. For example, if a supported record contains a no-ball and bat runs, the no-ball branch takes precedence over the ordinary bat-run classification.

**Hinglish Explanation**

Four aur six dono BOUNDARY hain.

**Actual Project Implementation**

In `deliveryOutcome` — Classify a boundary on a no-ball using precedence.

**Source Code Reference** — [`backend/src/services/prediction-outcome.ts:17–21`](../../backend/src/services/prediction-outcome.ts#L17-L21) · `deliveryOutcome`

**Code Snippet**

```ts
  if (wicket.isWicket) return 'WICKET'
  if (wides) return 'WIDE'
  if (noBalls) return 'NO_BALL'
  if (runsOffBat === 4 || runsOffBat === 6) return 'BOUNDARY'
  return totalRuns === 0 ? 'DOT' : 'RUNS'
```

**Why This Approach**

The offered values must match this resolver, even if a UI design once listed individual run values.

**Follow-up Questions**

- **What happens to winner picks on a tie?** The resolver waits for a terminal match and checks that both teams were offered. Cancellation voids the opportunity. A tie or no-result without a winner also voids it. An inconsistent winner reference raises an error.
- **How do you handle an incomplete final over?** A target that can still finish remains unresolved. An innings that ends early makes its unfinished over void. The resolver checks legal-ball progress and innings status. If the match claims a full over but history is inconsistent, the service raises an evidence error instead.

**Common Mistake** — Inventing a separate ONE option.

## 09.10 · What happens to winner picks on a tie?

**Difficulty** — Advanced

**Interview Answer**

The resolver waits for a terminal match and checks that both teams were offered. Cancellation voids the opportunity. A tie or no-result without a winner also voids it. An inconsistent winner reference raises an error. I would verify that an invalid winner cannot be silently converted into a legitimate tie. That would hide inconsistent cricket data behind a plausible grade.

**Hinglish Explanation**

Tie par fake winner choose nahi karna.

**Actual Project Implementation**

In `resolveOutcome` — Compare a tied result with an inconsistent winner ID.

**Source Code Reference** — [`backend/src/services/prediction-outcome.ts:36–37`](../../backend/src/services/prediction-outcome.ts#L36-L37) · `resolveOutcome`

**Code Snippet**

```ts
    if ((type === 'tie' || type === 'no_result') && !winnerTeamId) {
      return { status: 'VOID', voidReason: type } as const
```

**Why This Approach**

This distinguishes a valid neutral result from corrupted match evidence.

**Follow-up Questions**

- **Why can settlement be retried safely?** The worker reads a pending pick and validates its consistency with the resolved opportunity. The save includes a pending condition. The grade and uniquely keyed ledger row commit in the same transaction. Reprocessing finds no pending work for a settled pick.
- **What next-ball categories are actually implemented?** The resolver validates the evidence before applying precedence. Wicket wins first, followed by wide and no-ball. Four or six bat runs map to BOUNDARY. Remaining deliveries become DOT or RUNS. Fast demo ticks suppress short next-ball windows.

**Common Mistake** — Awarding the first team on a tie.

## 09.11 · Why can settlement be retried safely?

**Difficulty** — Advanced

**Interview Answer**

The worker reads a pending pick and validates its consistency with the resolved opportunity. The save includes a pending condition. The grade and uniquely keyed ledger row commit in the same transaction. Reprocessing finds no pending work for a settled pick. If notification fails after commit, I would query the owner’s history instead of rerunning an award. The saved grade remains the source of truth.

**Hinglish Explanation**

Retry par settled pick dobara pay nahi hoti.

**Actual Project Implementation**

In `settle` — Inject failure immediately before ledger insertion.

**Source Code Reference** — [`backend/src/services/prediction-evaluation.service.ts:28–35`](../../backend/src/services/prediction-evaluation.service.ts#L28-L35) · `settle`

**Code Snippet**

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

**Why This Approach**

The database transition is idempotent even if socket notification delivery is imperfect.

**Follow-up Questions**

- **How does settlement recover after a process crash?** A signal is a prompt to scan. Durable database status tells the worker what remains. The worker scans bounded pages of expired, locked and ready work. Failed ready jobs receive a delayed retry with backoff and jitter.
- **What happens to winner picks on a tie?** The resolver waits for a terminal match and checks that both teams were offered. Cancellation voids the opportunity. A tie or no-result without a winner also voids it. An inconsistent winner reference raises an error.

**Common Mistake** — Emitting rewards inside a retried transaction.

## 09.12 · How does settlement recover after a process crash?

**Difficulty** — Advanced

**Interview Answer**

A signal is a prompt to scan. Durable database status tells the worker what remains. The worker scans bounded pages of expired, locked and ready work. Failed ready jobs receive a delayed retry with backoff and jitter. On restart, the test should leave one completed batch and another outstanding. Only the unsettled entries should change on the next pass.

**Hinglish Explanation**

Crash ke baad pending kaam DB se milta hai.

**Actual Project Implementation**

In `SettlementWorker.reconcile` — Stop after one batch and identify the next eligible pick.

**Source Code Reference** — [`backend/src/services/settlement-worker.ts:98–99`](../../backend/src/services/settlement-worker.ts#L98-L99) · `SettlementWorker.reconcile`

**Code Snippet**

```ts
        const delay = Math.min(300_000, 5000 * 2 ** Math.min(job.attempts, 6))
        await Window.updateOne({ _id: item._id, workStatus: 'READY', attempts: job.attempts }, {
```

**Why This Approach**

A scan costs reads but catches lost in-memory notifications and partial batches.

**Follow-up Questions**

- **Why can two users share rank two?** The window ranks participants by points alone before paging. Equal scores share a competition rank. Totals of 50, 40, 40 and 20 yield ranks 1, 2, 2 and 4. Secondary criteria stabilize display and personal filtering occurs after ranking.
- **Why can settlement be retried safely?** The worker reads a pending pick and validates its consistency with the resolved opportunity. The save includes a pending condition. The grade and uniquely keyed ledger row commit in the same transaction. Reprocessing finds no pending work for a settled pick.

**Common Mistake** — Assuming Socket.IO acknowledgments are a job queue.

## 09.13 · Why can two users share rank two?

**Difficulty** — Advanced

**Interview Answer**

The window ranks participants by points alone before paging. Equal scores share a competition rank. Totals of 50, 40, 40 and 20 yield ranks 1, 2, 2 and 4. Secondary criteria stabilize display and personal filtering occurs after ranking. I would force the tie to span two pages, then compare the displayed position with the personal endpoint. The results must agree for that same snapshot.

**Hinglish Explanation**

Tie ka order alag hai, rank same hai.

**Actual Project Implementation**

In `leaderboard` — Calculate ranks for a tie split across pages.

**Source Code Reference** — [`backend/src/services/leaderboard.service.ts:79–80`](../../backend/src/services/leaderboard.service.ts#L79-L80) · `leaderboard`

**Code Snippet**

```ts
    { $setWindowFields: { sortBy: { totalPoints: -1 }, output: { rank: { $rank: {} } } } },
    { $facet: {
```

**Why This Approach**

This preserves ties and gives the right personal rank even outside page one.

**Follow-up Questions**

- **How is accuracy related to points?** Accuracy measures the share of evaluated predictions that were exactly correct. Adjacent outcomes enter the denominator alongside incorrect answers. Pending and void picks stay out. One exact and one adjacent gives 50 percent accuracy with 13 over points.
- **How does settlement recover after a process crash?** A signal is a prompt to scan. Durable database status tells the worker what remains. The worker scans bounded pages of expired, locked and ready work. Failed ready jobs receive a delayed retry with backoff and jitter.

**Common Mistake** — Ranking by array position.

## 09.14 · How is accuracy related to points?

**Difficulty** — Advanced

**Interview Answer**

Accuracy measures the share of evaluated predictions that were exactly correct. Adjacent outcomes enter the denominator alongside incorrect answers. Pending and void picks stay out. One exact and one adjacent gives 50 percent accuracy with 13 over points. If there are no exact, adjacent or incorrect evaluations yet, the service must return zero accuracy. That prevents a division-by-zero display on a new account.

**Hinglish Explanation**

Points milna aur exact sahi hona alag metrics hain.

**Actual Project Implementation**

In `leaderboard` — Compare a pending, void, exact and adjacent pick together.

**Source Code Reference** — [`backend/src/services/leaderboard.service.ts:98–99`](../../backend/src/services/leaderboard.service.ts#L98-L99) · `leaderboard`

**Code Snippet**

```ts
    ...entry, accuracyPercent: accuracyPercent(entry.correctPredictions, entry.incorrectPredictions + entry.adjacentPredictions),
  }))
```

**Why This Approach**

Separating ledger totals from counts avoids multiplying rows during aggregation.

**Follow-up Questions**

- **Trace a fan selecting over nine.** The fan submits innings, a one-based over and a bucket to the authenticated match predictions route. The service resolves demo to a physical match and constructs an opportunity key using the zero-based index. Admission then works with that exact opportunity.
- **Why can two users share rank two?** The window ranks participants by points alone before paging. Equal scores share a competition rank. Totals of 50, 40, 40 and 20 yield ranks 1, 2, 2 and 4. Secondary criteria stabilize display and personal filtering occurs after ranking.

**Common Mistake** — Computing accuracy from total rewards.
