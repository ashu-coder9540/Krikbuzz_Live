# Six flows to reconstruct from memory

[Question bank](01-top-30-questions.md) · [Code checkpoints](02-critical-code-walkthrough.md)

Each example uses invented inputs for practice. Keep a column for **committed state**, another for **messages** and a third for **what the viewer knows**. They can disagree temporarily.

## 1. One cricket ball

Start at 48/2, 35 legal balls, physical sequence 39, demo offset 500. The next draw is a single.

```mermaid
sequenceDiagram
  participant T as DemoScheduler
  participant S as MatchSimulator
  participant P as MatchPersistenceService
  participant DB as MongoDB
  participant R as Runtime publisher
  participant UI as React
  T->>S: runOneDelivery
  S->>P: prepareDelivery
  P->>DB: Check live state and lock eligible targets
  P-->>S: Scoring state
  S->>S: Generate local delivery 40
  S->>P: persistBallEvent
  P->>P: Check identity and applyBallEvent
  P->>DB: Commit match, event and window updates
  DB-->>P: Success
  P-->>S: Committed result
  S->>R: ball.committed
  R-->>UI: Socket.IO ball and score updates
  R-->>R: Native broadcast and worker signals
```

1. [DemoScheduler.run](../../backend/src/simulator/demo-scheduler.ts#L35-L65) awaits one attempt. [prepareDelivery](../../backend/src/services/match-persistence.service.ts#L398-L410) closes target keys before randomness. That transaction can survive a later scoring failure.
2. [generateBallOutcome](../../backend/src/simulator/ball-generator.ts#L20-L41) uses cumulative weights. [generateBallEvent](../../backend/src/simulator/ball-generator.ts#L44-L135) resolves the innings, bowler, wicket, extras and sequence. A deterministic test can inject the draw.
3. [applyBallEvent](../../backend/src/engine/scoring.engine.ts#L72-L186) updates a clone. The score becomes 49/2, 36 legal balls, displayed 6.0. A single swaps strike and the end of the over swaps again. A wide instead gives the same team total but stays at 5.5 and gives the batter zero.
4. [persistBallEvent](../../backend/src/services/match-persistence.service.ts#L421-L505) guards live status, previous sequence and version. Position 40 becomes public sequence 540. A failed transaction cannot leave a new score without its event.
5. [runOneDelivery](../../backend/src/simulator/match-simulator.ts#L29-L53) publishes after success. [Runtime dispatch](../../backend/src/simulator/simulation-runtime.ts#L23-L26) signals settlement, invokes both broadcasters and signals commentary. The arrows above group these consumers. [Match broadcaster](../../backend/src/sockets/match-broadcaster.ts#L154-L171) sends separate ball and score events.
6. [Match details](../../frontend/src/pages/MatchDetailsPage.tsx#L21) consumes the room through [useLiveMatch](../../frontend/src/hooks/useLiveMatch.ts#L5-L15). [applyEvent](../../frontend/src/utils/liveMatchReducer.ts#L59-L108) separates score progress from delivery progress.

**Counterexample** — A winning wide can finish the chase without finishing the over. A run-out can add a team wicket without adding a bowler wicket. Neither condition can be inferred from the team score alone.

## 2. Disconnect and recovery

```mermaid
sequenceDiagram
  participant C as Viewer
  participant W as NativeStream
  participant D as MongoDB
  C->>W: /ws?matchId=demo&since=40
  W->>W: Register peer with pending map
  W->>D: Read committed head 43
  D-->>W: History 41 through 43
  W->>W: Live 43 and 44 enter pending
  W-->>C: 41, 42, 43
  W->>W: Suppress overlap and drain 44
  W-->>C: 44
  W->>W: Clear pending without an await
  W-->>C: Direct live 45
```

**Native** — [upgrade and peer setup](../../backend/src/sockets/native-stream.ts#L79-L109) validate the request. [replay](../../backend/src/services/ball-stream.ts#L44-L57) reads ascending pages of at most 128 rows, exclusive of the cursor. [send and recover](../../backend/src/sockets/native-stream.ts#L21-L51) enforce continuity. A separate [128-position live buffer](../../backend/src/sockets/native-stream.ts#L122-L127) protects memory. Slow peers can receive 1013. Resume after the last applied position even if the server sent more. A later replay can include enriched commentary for an earlier ball.

**React** — [SocketProvider](../../frontend/src/context/SocketProvider.tsx#L68-L80) handles connection events. [The room service](../../frontend/src/services/match-subscription.service.ts#L70-L124) rejoins and buffers. [reconcile](../../frontend/src/services/match-recovery.service.ts#L48-L63) refreshes a summary and repairs missed history from a previous cursor. Buffered events newer than the baseline are applied by match version. A remaining gap can trigger retries and manual refresh. [Last subscriber cleanup](../../frontend/src/services/match-subscription.service.ts#L166-L182) defers teardown by a microtask.

**Board test** — If the score is at 12 but the last contiguous ball is 10, do not set the history cursor to 12 merely because the total looks correct.

## 3. Prediction to leaderboard

| Phase | State transition | Evidence |
|---|---|---|
| Offer | Open the upcoming over during the preceding one. The fast demo skips short next-ball windows. | [openBall and openOver](../../backend/src/services/opportunity.service.ts#L34-L57), [next window](../../backend/src/services/match-persistence.service.ts#L477-L485) |
| Submit | Fan POSTs `{"innings":1,"over":9,"bucket":"6-10"}` to `/api/matches/demo/predictions`. Resolve one physical match and internal over index 8. | [submitOver](../../backend/src/services/prediction.service.ts#L80-L92) |
| Serialize | Write the open gate with database time in the same session as inserting the answer. A first attempt, including a no-ball, locks the gate. Duplicate owner and opportunity cannot persist. | [admit](../../backend/src/services/prediction.service.ts#L99-L134), [unique pair](../../backend/src/models/prediction.model.ts#L68) |
| Resolve | Wide then 1, 0, 4, 0, 2, 0 totals 8 in seven attempts. Check contiguous evidence and exactly six legal deliveries. | [resolveOutcome](../../backend/src/services/prediction-outcome.ts#L48-L73) |
| Grade | Exact 10, adjacent 3, distant or void 0. For 8 runs both neighbors are adjacent. For 4 runs, 11+ is distant. | [gradeBucket](../../backend/src/utils/over-bucket.ts#L18-L23) |
| Commit | Update only pending state and insert the unique ledger grade in one transaction. | [settle](../../backend/src/services/prediction-evaluation.service.ts#L9-L35), [ledger index](../../backend/src/models/points-ledger.model.ts#L27) |
| Notify | Once committed, notify the owner and invalidate standings. Re-read REST after notification failure. | [evaluate](../../backend/src/services/prediction-evaluation.service.ts#L74-L95), [notifyOwner](../../backend/src/sockets/prediction-notifications.ts#L36-L42) |
| Rank | Aggregate picks and points independently. Union and regroup, rank on points, then select the page. | [leaderboard](../../backend/src/services/leaderboard.service.ts#L44-L98) |

Early innings completion voids an unfinished over. Missing evidence for a supposedly completed over demands investigation. [Settlement reconciliation](../../backend/src/services/settlement-worker.ts#L65-L101) revisits persisted jobs with bounded queries and backoff.

## 4. Commentary

1. [buildCommentary](../../backend/src/simulator/ball-generator.ts#L152) supplies deterministic wording. A committed ball can be shown immediately.
2. [CommentaryWorker.processBatch](../../backend/src/services/ai/commentary.ts#L85-L100) finds up to eight pending rows, claims eligible ones with a lease and records attempts. A lease can expire after a crash.
3. [facts, grounded and generateLines](../../backend/src/services/ai/commentary.ts#L10-L51) restrict content to validated delivery facts. A plausible invented shot distance still fails.
4. [Conditional completion](../../backend/src/services/ai/commentary.ts#L101-L117) retains fallback or saves an AI line. A successful update can emit `match:commentary:update`. [useCommentary](../../frontend/src/hooks/useCommentary.ts#L37-L51) merges the patch. An old cycle must not leak into the current alias.

**Diagnostic split** — Never claimed → configuration or worker path. Claimed but no accepted text → provider or validation path. AI text stored but absent on screen → room, patch identity or stale client path. These are diagnostic possibilities.

## 5. Grounded Ask

[AskPanel](../../frontend/src/components/matches/FanPanels.tsx#L47-L73) → [POST /ask](../../backend/src/routes/engagement.routes.ts#L28-L34) → [askMatch](../../backend/src/services/ai/ask.ts#L72-L97).

- Normalize a question such as “What is the current score?” Recognize an allowed intent. A weather request returns the fixed unavailable response before provider work.
- Load the physical match scorecard. The cache key contains ID, version, last sequence and intent. On a miss compute a verified fact, then offer constrained answer choices.
- Validate JSON and exact choice membership. If the match changes during generation, compute the latest supported answer once with no second model call. A later delivery can still make the returned score stale.
- A valid numeric answer alone cannot distinguish Gemini selection from a computed fallback. This implementation has no arbitrary database tools or open-ended retrieval agent.

## 6. Chat moderation

[ChatPanel](../../frontend/src/components/matches/FanPanels.tsx#L107-L135) → [fan route](../../backend/src/routes/engagement.routes.ts#L42-L54) → [FanLimiter and moderate](../../backend/src/services/chat.service.ts#L9-L41) → [sendChat](../../backend/src/services/chat.service.ts#L50-L58).

The actor comes from the verified account. The rolling limiter takes an attempt before moderation. Five attempts within ten seconds exhaust one fan’s allowance. Local markup or instruction-override patterns may return 422 before Gemini. Remaining text is untrusted data. The structured verdict must both allow the message and classify it as safe. Rejection is 422, unavailable screening is 503 and throttling is 429. Only approved content is inserted. Emission follows persistence. A missed broadcast can be recovered through history.

**Contrast to say aloud** — “A failed commentary request still leaves us with a verified cricket event. A failed moderation request leaves us without permission to publish someone’s words.”
