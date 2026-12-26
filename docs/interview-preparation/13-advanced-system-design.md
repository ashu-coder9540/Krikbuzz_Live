# Advanced system design

[Study plan](00-study-roadmap.md) · [Next chapter](14-ai-assisted-development.md) · 10 questions

All changes below are design proposals. The excerpts show current boundaries.

## 13.01 · What changes at 100,000 concurrent fans?

**Difficulty** — Advanced

**Interview Answer**

Today one process owns peer sets. I would first model outbound traffic and connection memory before picking a node count. At an illustrative 1 KB per frame every 2.5 seconds, 100,000 viewers require roughly 40 MB per second of payload before overhead. The peak might be much higher when fans reconnect together. Historical replay adds database and network work beyond the steady stream of new balls.

**Hinglish Explanation**

Pehle bandwidth ka estimate banao, phir servers decide karo.

**Actual Project Implementation**

In `NativeStream` — Estimate the traffic again for a two-kilobyte frame.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:54–55`](../../backend/src/sockets/native-stream.ts#L54-L55) · `NativeStream`

**Code Snippet**

```ts
  private rooms = new Map<string, Set<Peer>>()
  private wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 })
```

**Why This Approach**

I would partition gateways, fan out locally and measure regional tail latency. The current fifty-client test is only a starting point.

**Follow-up Questions**

- **What happens if MongoDB disappears mid-ball?** The simulator cannot safely invent a committed score during a database outage. A failed transaction must leave no partial grade or score from that transaction. A lost commit acknowledgment is ambiguous, so I would reload the authoritative cursor before acting.
- **What if Node dies after commit but before publication?** The ball remains available from history although an in-memory callback may never run. Today replay and settlement reconciliation repair important consequences. For stronger delivery I would insert an outbox row in the scoring transaction and let a relay retry it.

**Common Mistake** — Presenting a hypothetical capacity as measured.

## 13.02 · What happens if MongoDB disappears mid-ball?

**Difficulty** — Advanced

**Interview Answer**

The simulator cannot safely invent a committed score during a database outage. A failed transaction must leave no partial grade or score from that transaction. A lost commit acknowledgment is ambiguous, so I would reload the authoritative cursor before acting. A worker recovering from the outage can reconcile persisted facts. I would avoid treating a client’s last visible score as an authoritative recovery record.

**Hinglish Explanation**

Timeout ka matlab hamesha rollback nahi, pehle cursor check karo.

**Actual Project Implementation**

In `MatchPersistenceService.persistBallEvent` — Compare an aborted write with a lost acknowledgment.

**Source Code Reference** — [`backend/src/services/match-persistence.service.ts:421–422`](../../backend/src/services/match-persistence.service.ts#L421-L422) · `MatchPersistenceService.persistBallEvent`

**Code Snippet**

```ts
      await session.withTransaction(async () => {
        // A retried transaction may find the event already committed by another writer.
```

**Why This Approach**

During recovery I would expose the last confirmed score as stale and alert on commit age.

**Follow-up Questions**

- **What if Node dies after commit but before publication?** The ball remains available from history although an in-memory callback may never run. Today replay and settlement reconciliation repair important consequences. For stronger delivery I would insert an outbox row in the scoring transaction and let a relay retry it.
- **What changes at 100,000 concurrent fans?** Today one process owns peer sets. I would first model outbound traffic and connection memory before picking a node count. At an illustrative 1 KB per frame every 2.5 seconds, 100,000 viewers require roughly 40 MB per second of payload before overhead.

**Common Mistake** — Broadcasting provisional scores to hide downtime.

## 13.03 · What if Node dies after commit but before publication?

**Difficulty** — Advanced

**Interview Answer**

The ball remains available from history although an in-memory callback may never run. Today replay and settlement reconciliation repair important consequences. For stronger delivery I would insert an outbox row in the scoring transaction and let a relay retry it. The crash test should cover both an unsent outbox item and an item published twice because the relay lost its final acknowledgment.

**Hinglish Explanation**

Database commit bach gaya, signal dobara dene ka system chahiye.

**Actual Project Implementation**

In `runOneDelivery` — Draw the outbox retry after relay failure.

**Source Code Reference** — [`backend/src/simulator/match-simulator.ts:32–33`](../../backend/src/simulator/match-simulator.ts#L32-L33) · `runOneDelivery`

**Code Snippet**

```ts
    this.publisher?.({
      type: 'ball.committed',
```

**Why This Approach**

A relay can repeat messages so consumers would still deduplicate by stream and sequence.

**Follow-up Questions**

- **How would you prevent two simulator owners?** Today the running flag is local. A future lease would identify one owner per logical stream. I would atomically acquire a lease with a monotonically increasing fencing number and check that number inside every scoring write. A paused old owner must fail after takeover.
- **What happens if MongoDB disappears mid-ball?** The simulator cannot safely invent a committed score during a database outage. A failed transaction must leave no partial grade or score from that transaction. A lost commit acknowledgment is ambiguous, so I would reload the authoritative cursor before acting.

**Common Mistake** — Assuming a broker alone removes the dual-write gap.

## 13.04 · How would you prevent two simulator owners?

**Difficulty** — Advanced

**Interview Answer**

Today the running flag is local. A future lease would identify one owner per logical stream. I would atomically acquire a lease with a monotonically increasing fencing number and check that number inside every scoring write. A paused old owner must fail after takeover. I would test this by suspending one writer, transferring ownership and resuming the old writer after the new owner has advanced the match.

**Hinglish Explanation**

Purane owner ka token takeover ke baad reject hona chahiye.

**Actual Project Implementation**

In `DemoScheduler.start` — Let the old process resume after its lease expires.

**Source Code Reference** — [`backend/src/simulator/demo-scheduler.ts:23–24`](../../backend/src/simulator/demo-scheduler.ts#L23-L24) · `DemoScheduler.start`

**Code Snippet**

```ts
    if (!this.running) {
      this.running = true
```

**Why This Approach**

Expiry restores availability while fencing prevents a resumed stale process from committing.

**Follow-up Questions**

- **Where would Redis help?** I would use shared infrastructure for cross-node room distribution and rate limits once gateways scale horizontally. Current subscriptions are per socket in memory. A Socket.IO adapter could distribute notifications while native peers need a separate feed. MongoDB would remain the replay source.
- **What if Node dies after commit but before publication?** The ball remains available from history although an in-memory callback may never run. Today replay and settlement reconciliation repair important consequences. For stronger delivery I would insert an outbox row in the scoring transaction and let a relay retry it.

**Common Mistake** — Using lock expiry without fencing.

## 13.05 · Where would Redis help?

**Difficulty** — Advanced

**Interview Answer**

I would use shared infrastructure for cross-node room distribution and rate limits once gateways scale horizontally. Current subscriptions are per socket in memory. A Socket.IO adapter could distribute notifications while native peers need a separate feed. MongoDB would remain the replay source. A gateway losing its subscription should recover from a durable cursor. Room distribution and replay reliability are independent requirements even after adding Redis.

**Hinglish Explanation**

Redis se signal bhejo, history durable store se lao.

**Actual Project Implementation**

In `initializeSocketServer` — Separate room routing from durable replay.

**Source Code Reference** — [`backend/src/sockets/socket-server.ts:261–262`](../../backend/src/sockets/socket-server.ts#L261-L262) · `initializeSocketServer`

**Code Snippet**

```ts
      if (socket.data.matchSubscriptions.has(matchId)) {
        acknowledge(acknowledgeJoin(matchId, room))
```

**Why This Approach**

Ephemeral pub/sub helps fan-out but cannot reconstruct all missed events. Polling may also require session affinity.

**Follow-up Questions**

- **How would you introduce a queue?** I would move independent heavy work such as settlement batches and commentary into separate bounded consumers. The existing persisted READY state and retry time form a useful recovery model. Future jobs would carry IDs and versions so workers reload authoritative evidence.
- **How would you prevent two simulator owners?** Today the running flag is local. A future lease would identify one owner per logical stream. I would atomically acquire a lease with a monotonically increasing fencing number and check that number inside every scoring write. A paused old owner must fail after takeover.

**Common Mistake** — Assuming an adapter automatically supports raw ws clients.

## 13.06 · How would you introduce a queue?

**Difficulty** — Advanced

**Interview Answer**

I would move independent heavy work such as settlement batches and commentary into separate bounded consumers. The existing persisted READY state and retry time form a useful recovery model. Future jobs would carry IDs and versions so workers reload authoritative evidence. The cricket feed must continue if the queue is slow. I would monitor the age of the oldest unfinished item as well as queue length.

**Hinglish Explanation**

Job mein ID bhejo, actual result committed record se padho.

**Actual Project Implementation**

In `SettlementWorker.reconcile` — Trace the same job delivered twice.

**Source Code Reference** — [`backend/src/services/settlement-worker.ts:86–87`](../../backend/src/services/settlement-worker.ts#L86-L87) · `SettlementWorker.reconcile`

**Code Snippet**

```ts
      $or: [{ nextAttemptAt: null }, { nextAttemptAt: { $lte: new Date() } }],
    }).sort({ nextAttemptAt: 1, _id: 1 }).limit(pageSize).select('_id').lean()
```

**Why This Approach**

Queues smooth bursts but delayed or repeated jobs still require idempotent database writes.

**Follow-up Questions**

- **How would you handle a daily Gemini quota outage?** Existing bounded concurrency handles local saturation. A provider-wide quota failure can last much longer. I would add an error-aware circuit breaker and reserve capacity for moderation. Keep factual text, serve verified Ask results and refuse unscreened chat.
- **Where would Redis help?** I would use shared infrastructure for cross-node room distribution and rate limits once gateways scale horizontally. Current subscriptions are per socket in memory. A Socket.IO adapter could distribute notifications while native peers need a separate feed. MongoDB would remain the replay source.

**Common Mistake** — Embedding a trusted point value in queue input.

## 13.07 · How would you handle a daily Gemini quota outage?

**Difficulty** — Advanced

**Interview Answer**

Existing bounded concurrency handles local saturation. A provider-wide quota failure can last much longer. I would add an error-aware circuit breaker and reserve capacity for moderation. Keep factual text, serve verified Ask results and refuse unscreened chat. Once the provider recovers I would allow a small probe before restoring normal throughput. A large retry burst could immediately consume remaining capacity.

**Hinglish Explanation**

Quota khatam ho toh har ball par useless retry mat karo.

**Actual Project Implementation**

In `schedule` — Describe which feature must refuse service.

**Source Code Reference** — [`backend/src/services/ai/ai.service.ts:51–52`](../../backend/src/services/ai/ai.service.ts#L51-L52) · `schedule`

**Code Snippet**

```ts
    if (active >= aiConfig.AI_MAX_CONCURRENT_REQUESTS && pending.size >= 20) return resolve(fail('BUSY'))
    signal.addEventListener('abort', cancel, { once: true })
```

**Why This Approach**

Feature-specific degradation protects the live feed and makes the moderation policy explicit.

**Follow-up Questions**

- **What if thousands submit in the last second?** The shared admission counter intentionally serializes conflicting writes on one popular opportunity. I would measure write conflicts and retries before redesign. A candidate is partitioned admission gates with a deterministic owner shard and an atomic close across every shard.
- **How would you introduce a queue?** I would move independent heavy work such as settlement batches and commentary into separate bounded consumers. The existing persisted READY state and retry time form a useful recovery model. Future jobs would carry IDs and versions so workers reload authoritative evidence.

**Common Mistake** — Calling the current queue a quota circuit breaker.

## 13.08 · What if thousands submit in the last second?

**Difficulty** — Advanced

**Interview Answer**

The shared admission counter intentionally serializes conflicting writes on one popular opportunity. I would measure write conflicts and retries before redesign. A candidate is partitioned admission gates with a deterministic owner shard and an atomic close across every shard. A hot target makes the trade-off visible. Dividing writes can help contention, but a fan cannot be allowed to submit through a shard that closed late.

**Hinglish Explanation**

Throughput badhane ke chakkar mein lock guarantee mat todo.

**Actual Project Implementation**

In `admit` — Specify a correctness test before optimizing the gate.

**Source Code Reference** — [`backend/src/services/prediction.service.ts:124–125`](../../backend/src/services/prediction.service.ts#L124-L125) · `admit`

**Code Snippet**

```ts
      }, [{ $set: { admissionCount: { $add: ['$admissionCount', 1] }, updatedAt: '$$NOW' } }],
      { session, returnDocument: 'after' })
```

**Why This Approach**

This increases closure complexity. The benchmark must prove no accepted late picks before adoption.

**Follow-up Questions**

- **How would you reduce ranking cost at scale?** Today each ranking query can aggregate activity for all eligible participants. I would maintain rebuildable projections from ledger and grade events, with separate global and match scopes. A versioned snapshot would keep pages consistent during heavy churn.
- **How would you handle a daily Gemini quota outage?** Existing bounded concurrency handles local saturation. A provider-wide quota failure can last much longer. I would add an error-aware circuit breaker and reserve capacity for moderation. Keep factual text, serve verified Ask results and refuse unscreened chat.

**Common Mistake** — Removing the shared write without an equivalent protocol.

## 13.09 · How would you reduce ranking cost at scale?

**Difficulty** — Advanced

**Interview Answer**

Today each ranking query can aggregate activity for all eligible participants. I would maintain rebuildable projections from ledger and grade events, with separate global and match scopes. A versioned snapshot would keep pages consistent during heavy churn. For exact personal standings I would expose a consistent ranking revision and verify it against the authoritative aggregation before switching the read path.

**Hinglish Explanation**

Cached ranking ko ledger se dobara bana sakna chahiye.

**Actual Project Implementation**

In `leaderboard` — Describe how a viewer knows the ranking snapshot is stale.

**Source Code Reference** — [`backend/src/services/leaderboard.service.ts:79–80`](../../backend/src/services/leaderboard.service.ts#L79-L80) · `leaderboard`

**Code Snippet**

```ts
    { $setWindowFields: { sortBy: { totalPoints: -1 }, output: { rank: { $rank: {} } } } },
    { $facet: {
```

**Why This Approach**

Projections reduce read cost but introduce lag. Reconcile regularly and keep the ledger authoritative.

**Follow-up Questions**

- **What if a regional outage triggers mass reconnects?** A reconnect storm creates simultaneous authentication, room joins and history reads. Native recovery already bounds pending work. I would add jittered admission, shared caches for immutable event segments and limits per gateway, while keeping fresh commentary patches separate.
- **What if thousands submit in the last second?** The shared admission counter intentionally serializes conflicting writes on one popular opportunity. I would measure write conflicts and retries before redesign. A candidate is partitioned admission gates with a deterministic owner shard and an atomic close across every shard.

**Common Mistake** — Replacing financial-style audit history with a mutable counter.

## 13.10 · What if a regional outage triggers mass reconnects?

**Difficulty** — Advanced

**Interview Answer**

A reconnect storm creates simultaneous authentication, room joins and history reads. Native recovery already bounds pending work. I would add jittered admission, shared caches for immutable event segments and limits per gateway, while keeping fresh commentary patches separate. I would also test clients with widely different cursors. A returning viewer needing hundreds of events should not delay a viewer who missed only one.

**Hinglish Explanation**

Sabko same millisecond par reconnect karne se load spike hota hai.

**Actual Project Implementation**

In `recover` — Budget reconnect reads separately from new connections.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:41–42`](../../backend/src/sockets/native-stream.ts#L41-L42) · `recover`

**Code Snippet**

```ts
        if (Date.now() >= deadline) throw new Error('Replay stalled')
        await wait(20)
```

**Why This Approach**

These protect storage but require a measurable recovery-time objective and graceful slow-client behavior.

**Follow-up Questions**

- **What changes at 100,000 concurrent fans?** Today one process owns peer sets. I would first model outbound traffic and connection memory before picking a node count. At an illustrative 1 KB per frame every 2.5 seconds, 100,000 viewers require roughly 40 MB per second of payload before overhead.
- **How would you reduce ranking cost at scale?** Today each ranking query can aggregate activity for all eligible participants. I would maintain rebuildable projections from ledger and grade events, with separate global and match scopes. A versioned snapshot would keep pages consistent during heavy churn.

**Common Mistake** — Caching mutable commentary forever as immutable data.
