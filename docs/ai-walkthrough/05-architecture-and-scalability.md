# Architecture and scalability defense

[Q04, Q07, Q11, Q16, Q20 and Q27–30](01-top-30-questions.md) · [Repository architecture](../../ARCHITECTURE.md)

## Draw the implemented system in 60 seconds

```mermaid
flowchart LR
  V[Vercel static assets] --> B[React browser]
  B <-->|HTTPS| A[Railway Express]
  B <-->|Socket.IO| S[Room broadcaster]
  N[Native viewer] <-->|WSS /ws| W[Native stream]
  T[Demo scheduler] --> P[Prepare and persist]
  P <-->|Transactions| D[(MongoDB Atlas)]
  A <--> D
  P -->|After commit| E[In-process publisher]
  E --> S
  E --> W
  W -->|Replay| D
  E --> L[Settlement worker]
  L --> D
  L --> S
  E --> C[Commentary worker]
  C <--> D
  C --> G[Shared Gemini service]
  A -->|Ask and moderation| G
```

Draw one box around Railway's HTTP server and workers. [Startup](../../backend/src/server.ts#L100-L130) and [shutdown](../../backend/src/server.ts#L27-L80) are the anchors. The two socket protocols share a server. The browser dashboard uses rooms. A plain native viewer has a different protocol and replay contract. An open port alone establishes neither.

## Defend each boundary

| Boundary | What to point to | Cost or counterexample |
|---|---|---|
| Public vs private | [HTTP authentication and role guards](../../backend/src/middleware/auth.middleware.ts#L10-L55) and [socket identity and expiry](../../backend/src/sockets/socket-auth.ts#L14-L69) | CORS restricts browsers. A non-browser client can still make requests. Verify identity and role on protected actions. |
| Durable write vs live notification | [Score transaction](../../backend/src/services/match-persistence.service.ts#L421-L505) and [dispatch](../../backend/src/simulator/simulation-runtime.ts#L23-L26) | Process death between these leaves an event available for replay without its original push. A quiet stream might reveal no gap until reconnect. |
| Stored event vs scoreboard | [Event indexes](../../backend/src/models/ball-event.model.ts#L243-L251) | A unique sequence rejects collisions. It cannot prove all earlier positions exist or every score was computed correctly. |
| User pick vs reward | [Prediction constraint](../../backend/src/models/prediction.model.ts#L68) and [ledger constraint](../../backend/src/models/points-ledger.model.ts#L27) | Separate uniqueness rules protect different operations. Late submissions also need shared writes during closure. |
| Live rank vs query cost | [Leaderboard pipeline](../../backend/src/services/leaderboard.service.ts) | Ranking before pagination protects personal rank. Small pages can still require substantial grouping and sorting. |
| AI vs game correctness | [Shared service](../../backend/src/services/ai/ai.service.ts#L34-L115) | Bounded work protects capacity. Saturation still hurts features sharing that capacity. A failed moderation request must fail closed. |

**Hinglish** — DB commit ke baad process band ho sakta hai. Score bacha rahega, lekin har viewer ko push mila tha, yeh prove nahi hota.

## 100,000 concurrent fans — proposal only

First state the workload. Assume one very popular game, 100,000 native connections, a decimal 1 KB payload and one delivery per 2.5 seconds. That is 100 MB per delivery and 40 MB/s average payload, roughly 320 Mb/s. To drain a synchronized burst within one second needs at least 800 Mb/s of aggregate payload capacity during that second. TLS, Socket.IO updates, retransmits, chat and replay add work. These are planning assumptions.

1. **Protect the writer.** Keep one owner per match. Before adding failover, use a lease with a monotonically increasing epoch checked on every state write. Keep version and sequence guards. A paused former owner must fail its next write.
2. **Deliver across processes.** Persist an outbox entry in the scoring transaction. Relay by match key to gateways. A crash after sending but before marking delivered can duplicate messages. Deduplicate by stream and sequence. Retain MongoDB replay for missed positions.
3. **Contain slow viewers.** Distribute peer sets, serialize shared frames once per gateway and bound queues. Resume from each viewer’s last contiguous cursor. Share immutable replay ranges and add reconnect jitter. If 10% miss 20 frames, plan for 200,000 recovery frames.
4. **Separate read pressure.** Cache public rank pages by scope and version, coalesce refreshes and maintain a rebuildable projection if measured aggregation cost warrants it. Reconcile against ledger totals. Never share personalized responses between users.
5. **Limit amplification.** Generate one commentary result per event for all viewers. Partition AI budgets by feature and enforce shared chat limits across replicas. Keep verified fallback paths. Do not run one simulator per gateway.

### Prove a capacity claim

Ramp isolated stages from 50 to 500, 5,000 and beyond with external generators. Check generator saturation. Track expected cursors per client, simulated ticks, committed events, send queues, receive timestamps, RSS, event-loop delay and database retries. Test a stalled viewer, gateway death, writer pause, reconnect storm and provider outage. Collect p50, p95, p99, maximum and missing frames separately. A percentile can conceal a missed mandatory deadline. Use synchronized clocks with a reported uncertainty bound. Reject a run with missing frames even if the latency of received frames looks excellent.
