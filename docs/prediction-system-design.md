# Cricket prediction system design

**Day 4 Steps 1-6 | Predictions, settlement, leaderboards and fan UI**

M4 requires OVER_RUNS_BUCKET. MATCH_WINNER and NEXT_BALL remain bonus games. See [requirements](requirements.md) M3 and M4, [REST contracts](api.md#prediction-apis) and [private socket events](socket-api.md#private-prediction-events). Section 9 describes how the backend computes standings. See [frontend synchronization](#frontend-synchronization) for client behavior.

## 1. Problem statement

A signed-in fan should be able to pick an upcoming outcome, see when entries close and later verify the result against the same cricket history shown in the match centre. A delayed request, server restart or duplicate callback must never give a fan advance knowledge or a second award. Points are virtual, non-transferable and have no monetary value. There are no stakes, payments, purchases, withdrawals or redemption.

## 2. Functional requirements

| Requirement | Acceptance evidence |
| --- | --- |
| Authenticated predictions | A valid fan can submit. Guests can follow public scores and standings. |
| Server-controlled windows | The server rejects an entry at or after the deadline and closes early before the relevant outcome can be generated or revealed. |
| One choice per opportunity | Duplicate and concurrent attempts leave a single immutable prediction. |
| Authoritative settlement | Each outcome can be traced to a committed Match or BallEvent. Replaying the evidence leaves points unchanged. |
| Persistent history | The owner can read the selection, deadline, outcome, status and award after reconnecting. |
| Automatic rankings | Global and match standings reflect committed awards and show rank, display name, points, correct count and total graded picks. |
| Real-time updates | Public rooms receive windows and ranking changes. Only the owner receives personal results and points. REST reconciles missed messages. |

Reuse the [cricket engine](cricket-engine-design.md), [REST authentication](api.md) and [socket identity and rooms](socket-api.md). Keep existing match administration and public viewing contracts intact.

## 3. MVP scope

The competition contract takes precedence over the original optional four-band proposal.

| Priority | Type | Allowed selection | Authoritative target |
| --- | --- | --- | --- |
| Mandatory | `OVER_RUNS_BUCKET` | `0-5`, `6-10`, `11+` | Six legal deliveries including all extras |
| Bonus | `MATCH_WINNER` | One of the two team IDs | Final Match result |
| Bonus | `NEXT_BALL` | `DOT`, `RUNS`, `BOUNDARY`, `WICKET`, `WIDE`, `NO_BALL` | One match-wide delivery sequence |
| Optional | `TOSS_WINNER` | One of the two team IDs | A separately revealed and persisted toss winner |
| Inactive legacy proposal | `NEXT_OVER_RUNS` | `0_5`, `6_10`, `11_15`, `16_PLUS` | Total runs in a specified innings and over |
| Optional | `WICKET_IN_OVER` | `YES` or `NO` | At least one team wicket in that over |

### Competition over buckets

| Pick / actual runs | 0-5 | 6-10 | 11+ |
| --- | ---: | ---: | ---: |
| 0-5 | 10 | 3 | 0 |
| 6-10 | 3 | 10 | 3 |
| 11+ | 0 | 3 | 10 |

Use the [competition endpoints](api.md#competition-over-buckets). A physical
Match identifies one cycle. The demo alias resolves at request time. The UI
pins the Match ID on submission because identical innings and over numbers
can recur after rollover. Public overs 1-20 map to stored indexes 0-19.

- Open over 1 at innings start when possible. The first committed attempt
  of each over opens the next eligible over. A wide can open that window.
  No additional delay is introduced. Over 1 can be very brief and a running
  match upgraded mid-over may need to reach the next opening transition.
- Admission writes the same opportunity revision as the pre-simulation lock.
  The unique match/key and user/opportunity indexes enforce one pick.
  The first attempt locks even on a wide or no-ball. Pause or innings end
  can close admission early. The 24-hour safety expiry bounds abandoned
  windows. The UI displays the event cutoff instead of a speculative timer.
- The worker checks the committed innings cursor, contiguous sequences and
  six legal balls, summing totalRuns including illegal attempts. Missing
  committed evidence requires investigation. Incomplete or unplayed targets
  become VOID when the innings ends or a match is cancelled. Completed
  overs keep their results. Scoring version 2 freezes 10 and 3 on opening.
- Commit the grade and ledger entry together. The conditional PENDING
  transition and unique predictionId protect retries and reconciliation.
  Notify the owner and invalidate standings after commit. Filter both
  aggregation branches by OVER_RUNS_BUCKET for the competition board.
  Demo standings cover one cycle. Global totals include bonus predictions.

**Isolated verification.** Follow the [test setup](../README.md#isolated-test-setup)
and run npm test in each package. The M4 run passed 236 backend and 95
frontend tests. The 9 integration and 29 socket checks are backend subsets.
Seven local demo broadcasts yielded gaps of 2493, 2521, 2503, 2534, 2495
and 2508 ms. These measurements cover one local run, not a load guarantee.
Both collection templates returned 200, 200, 201, 409, 400, 409, 200, 200
in the [manual workflow](thunder-client/README.md#m4---over-buckets)
using a request harness. A 375 px browser run verified an adjacent result
and 3 points with accelerated simulation.

**Next-ball classification.** Apply the first matching rule. A team wicket wins precedence, then a wide, then a no-ball, then four or six off the bat, then zero total runs, then any other positive total. A no-ball with four off the bat is `NO_BALL`. A run-out on a wide is `WICKET`. Four byes are `RUNS`. Reject inconsistent evidence for investigation. Never classify from commentary text.

**Over predictions.** Use the engine's zero-based `overNumber` and one-based `inningsNumber`. Open before the first attempted delivery of the target over, including illegal attempts. Sum `totalRuns` across all attempts until six legal deliveries. Use `wicket.isWicket` for the team wicket test, including run-outs. Void both prediction types on a shortened over. The same over can have both types because each asks a different question.

**Toss prerequisite.** A scheduled Match can already contain a public `toss.tossWinner`. Skip toss predictions entirely until a separate pre-toss phase and controlled reveal exist. Hiding an existing result in React cannot secure a prediction window.

## 4. System architecture

Keep the existing Node process, service layer and MongoDB replica set. Use a small in-process worker with persisted work status. No external queue, new database or separate scoring engine is required.

```mermaid
flowchart TD
    Fan[React match centre] -->|JWT and selection| API[Express and Zod]
    API --> Submit[Prediction service]
    Submit -->|Admission transaction| DB[(MongoDB)]
    Sim[Simulation manager] -->|Lock before generation| Gate[Opportunity service]
    Gate --> DB
    Sim --> Persist[Match persistence service]
    Persist -->|Match and BallEvent transaction| DB
    Persist -->|After commit| Publisher[Existing publisher]
    Publisher --> Broadcast[Match broadcaster]
    Publisher --> Worker[Settlement worker]
    Sweep[Startup and periodic reconciliation] --> Worker
    Worker -->|Read evidence and commit grades| DB
    DB --> Board[Rankings and personal totals]
    Worker -->|After commit| Notify[Socket notifications]
    Notify --> Fan
    Board -->|REST snapshots| Fan
```

The [simulator](../backend/src/simulator/match-simulator.ts) locks the target before generating a delivery. The [runtime](../backend/src/simulator/simulation-runtime.ts) signals settlement and publishes cricket updates after the scoring transaction commits. Each fan's settlement runs independently of cricket persistence.

## 5. Prediction opportunity lifecycle

### Window identity and timing

Use one opportunity per match and canonical key. Examples are `winner`, `ball:43`, `toss`, `over-runs:2:4` and `over-wicket:2:4`. Derive all keys on the server. Store the type, target, immutable options, reward version, opening and closing instants and status. All times are UTC. The admission interval is **opensAt ≤ database time < closesAt**, subject to the earlier lock and match eligibility.

| Type | Open | Stop accepting |
| --- | --- | --- |
| Match winner | Scheduled match with two known teams and a future deadline | Earlier of scheduled start and the actual start lock. A delayed start never extends the window. |
| Next ball | Entry into live play or the previous committed delivery, with an active innings | Deadline or pre-generation lock, whichever comes first |
| Toss | Future unrevealed toss with a fixed deadline | Before the winner is drawn or disclosed |
| Over types | Immediately before a new over, while no delivery in that over exists | Before generating its first attempt |

**Timing.** The [runtime](../backend/src/config/env.ts) defaults to 10,000 ms between deliveries and 10,000 ms between innings. [Prediction configuration](../backend/src/config/prediction.config.ts) allows 7,000 ms for entry with a minimum 3,000 ms margin. Faster simulations skip next-ball opportunities. Winner windows remain available. Network and commit latency consume usable time. MongoDB supplies the opening time. The scheduled start sets the winner deadline and a fixed offset sets the ball deadline. PREDICTION_WINDOW_MS is not an environment option. The local 20,000 ms interval leaves a nominal 13,000 ms after the seven-second window. The REST server returns database time. A deadline immediately ends eligibility even if the stored OPEN state changes to LOCKED only at the next lifecycle transition. No backfill runs for existing matches.

**Delivery identity.** Read `Match.lastEventSequence + 1` at the transition that opens the window. The sequence spans both innings. If sequence 42 was a wide and 43 is a no-ball, each consumes its own opportunity even if the next legal ball repeats the notation. Sequence 44 receives a new key. Do not predict the next *legal* ball unless a separate opportunity defines it.

### States

```mermaid
stateDiagram-v2
    [*] --> OPEN
    OPEN --> LOCKED: deadline or early lock
    OPEN --> VOID: cancelled before target
    LOCKED --> RESOLVED: verified outcome
    LOCKED --> VOID: target cannot occur
    RESOLVED --> [*]
    VOID --> [*]
```

An opportunity is effectively locked as soon as its deadline passes, even if the timer has not written `LOCKED`. Persist an early lock with its reason and time. `RESOLVED` fixes the winning option. Individual awards may still be processing. `VOID` fixes a reason and zero reward. Never reopen or retarget a key.

A prediction stores `PENDING`, `CORRECT`, `ADJACENT`, `INCORRECT` or `VOID`. Display `LOCKED` for pending entries when admission stops and “settling” while their opportunity has a result but grading is pending. A terminal grade is immutable. There is no independent lock flag per fan.

## 6. Implemented database schemas

All references use MongoDB ObjectIds. Dates use BSON Date. Validate positive sequence numbers, nonnegative integer points and type-specific targets and choices. Keep references and bounded scalar snapshots rather than growing arrays on Match or User.

The models use the default Mongoose connection and named exports. Import each model before initializing its indexes. See [shared types](../backend/src/types/prediction.types.ts), [selection validation](../backend/src/validators/prediction.validator.ts) and [reward defaults](../backend/src/config/prediction.config.ts). Fields marked with `?` are optional or conditional.

| Model | Stored fields |
| --- | --- |
| [PredictionOpportunity](../backend/src/models/prediction-opportunity.model.ts) | `_id, matchId, predictionType, opportunityKey, targetSequence?, inningsNumber?, overNumber?, allowedSelections[], opensAt, closesAt, status, lockedAt?, lockReason?, scoringVersion, rewardPoints, admissionCount, revision, actualOutcome?, outcomeEventId?, firstSequence?, lastSequence?, outcomeMatchVersion?, voidReason?, resolvedAt?, workStatus?, nextAttemptAt?, attempts, createdAt, updatedAt` |
| [Prediction](../backend/src/models/prediction.model.ts) | `_id, userId, matchId, opportunityId, predictionType, targetSequence?, selection, submittedAt, lockDeadline, status, actualOutcome?, pointsAwarded, evaluatedAt?, createdAt, updatedAt` |
| [PointsLedger](../backend/src/models/points-ledger.model.ts) | `_id, predictionId, userId, matchId, opportunityId, reason, points, scoringVersion, createdAt`. One immutable entry per terminal prediction, including a zero entry for incorrect or void outcomes. |

### Document validation

- Opportunities start `OPEN` at revision 1 with zero admissions and attempts. Closing must follow opening. The target determines the canonical key in section 5. Only next-ball windows carry a positive sequence. Ball and over types require innings 1 or 2. Only over types use a zero-based over from 0 to 19.
- Winner and toss options are two distinct lowercase 24-hex team IDs stored as selection strings. Other types require the complete distinct option set in section 3. Optional types have schema support only. A sequence identifies the attempted delivery even for wides and no-balls.
- The opportunity snapshots a nonnegative integer reward and positive scoring version. The default version is 1. The approved ledger policy requires a positive reward for correct picks, so the configuration rejects nonpositive rewards for active types at startup.
- Locked and resolved windows require a lock time and reason. A directly voided window can skip locking. Terminal windows require a resolution time and `READY` or `DONE`. A void requires a reason. A resolved outcome must belong to the offered options.
- Predictions default to `PENDING` with zero points. Submission must precede the copied deadline. A terminal grade requires an evaluation time at or after submission. Correct and incorrect outcomes must respectively match and differ from the selection. Pending and void picks have no actual outcome. Exact and adjacent picks receive positive integer points.
- Ledger reasons are `CORRECT`, `ADJACENT`, `INCORRECT` and `VOID`. Exact and adjacent rewards require a positive safe integer. Other reasons require zero. The ledger requires an explicit scoring version and has a creation timestamp only. Application code must insert entries once and never update, replace or delete them.
- Schemas reject unknown fields and omit version keys from JSON. Opportunity and prediction saves use optimistic concurrency. Map documents to explicit public or owner response fields before returning them. Section 8 links the current wire format.

For a ball, retain `BallEvent.eventId` as evidence and verify the match and sequence. For match and toss results retain the Match version plus the normalized outcome. For completed overs retain the inclusive sequence range and final event ID. A locked window awaiting a future event has no settlement job yet. Terminal opportunities have `workStatus = READY` until all pending entries are processed, then `DONE`. Keep retries independent of the cricket status.

| Collection | Index | Purpose |
| --- | --- | --- |
| Opportunity | Unique `(matchId, opportunityKey)` | One window even across retries and restarts |
| Opportunity | `(matchId, status, closesAt)`, `(status, closesAt, _id)`, `(workStatus, nextAttemptAt, _id)` | Read open windows, reconcile overdue targets and retry grades |
| Opportunity | `(matchId, targetSequence)` partial on `predictionType = NEXT_BALL` | Delivery lookup with the type predicate |
| Prediction | Unique `(userId, opportunityId)` | Exactly one selection per fan per opportunity |
| Prediction | `(opportunityId, status, _id)` | Bounded, resumable settlement batches |
| Prediction | `(userId, submittedAt desc, _id desc)` and `(userId, matchId, submittedAt desc, _id desc)` | Personal history with stable cursors |
| Prediction | `(matchId, submittedAt desc, _id desc)` | Match-wide history |
| Ledger | Unique `(predictionId)` | Final defense against duplicate awards |
| Ledger | `(userId, createdAt desc, _id desc)`, `(userId, matchId, createdAt)`, `(matchId, userId, createdAt)` | User history and user-first or match-first aggregation. Global totals still require grouping. |

The requirements database proposal suggests uniqueness on user, match and target sequence. The two unique constraints above enforce that rule for `ball:N` and also distinguish non-ball predictions and independent over questions. Avoid a nullable sequence-only key that collides for toss and winner. Build unique indexes before enabling writes. Preserve history and ledger entries without a TTL.

### Step 3 service responsibilities

ObjectId references do not prove existence. Verify the authenticated account, the match teams, opportunity ownership, type, target, option membership, match status and committed evidence. Derive keys, identity, timestamps, reward snapshots and grades on the server. Use a strict request allowlist. Never bind client input directly to a model.

Enforce transitions, the live deadline and atomic admission using section 11. A valid document alone cannot prevent a late write or reopening a window. Query updates, replacements and raw driver writes can bypass document hooks or immutability. Restrict write paths accordingly. Copy reward and version from the stored opportunity, verify the grade matches its outcome and insert the ledger row with the terminal prediction update in one transaction. Handle duplicate key code 11000 at the service boundary. Uniqueness depends on installed database indexes.

## 7. Entity relationships

```mermaid
erDiagram
    USER ||--o{ PREDICTION : submits
    MATCH ||--o{ OPPORTUNITY : offers
    MATCH ||--o{ BALL_EVENT : records
    OPPORTUNITY ||--o{ PREDICTION : accepts
    BALL_EVENT o|--o{ OPPORTUNITY : supplies_final_evidence
    PREDICTION ||--o| POINTS_LEDGER : settles
    USER ||--o{ POINTS_LEDGER : earns
    MATCH ||--o{ POINTS_LEDGER : scopes
```

User identity and display name come from User. Team eligibility, status and the committed cursor come from Match. Every ledger entry copies its user and match from the prediction. Do not add a mutable points balance to User for the MVP.

## 8. API contracts

The [REST reference](api.md#prediction-apis) contains the implemented payloads, pagination and error examples. These paths supersede the earlier M4 placeholders.

| Method and path | Access | Result |
| --- | --- | --- |
| GET `/api/matches/:id/prediction-opportunities` | Public | Eligible window and server time |
| POST `/api/predictions` | Fan | 201 after admission and insert commit |
| GET `/api/predictions/me` | Owner | Cursor history with matchId, predictionType and status filters |
| GET `/api/predictions/me/summary` | Owner | Counts, accuracy and ledger total |
| GET `/api/predictions/:id` | Owner | Single prediction or 404 |

An ambiguous POST can be checked through owner history. A second POST cannot replace an accepted pick. See [leaderboard routes](api.md#leaderboard-apis) for global and match standings.

## 9. Points rules and leaderboard

| Correct pick | Proposed virtual points |
| --- | ---: |
| Match winner | 100 |
| Next ball | 10 |
| Toss winner | 20 |
| M4 exact over bucket | 10 |
| M4 adjacent over bucket | 3 |
| Wicket in over | 30 |
| Incorrect or void, all types | 0 |

Server configuration defines bounded, nonnegative integer values and a scoring version. Freeze the reward and option definitions when opening a window. Changing tomorrow's configuration must leave old picks unchanged. No negative scores, multipliers or client-defined rules.

### Leaderboard reads

[Leaderboard service](../backend/src/services/leaderboard.service.ts) uses one MongoDB snapshot aggregation per read. Match routes check existence first. Both branches filter by the same match ID before grouping. Global reads omit that filter. The Prediction branch counts picks in all five states by user. The PointsLedger branch sums immutable credits and derives tie times per user. `$unionWith` combines those summaries, and a second group gives one row per participant. This avoids multiplying credits by prediction count. A missing ledger sum contributes zero. A ledger-only orphan does not create a participant.

All participants with at least one prediction appear, including pending-only and void-only users. Accuracy is `100 * correct / (correct + incorrect + adjacent)` rounded to two decimal places or 0 without graded picks. The prediction summary uses the same helper. Cancellation retains committed points. No match status hides activity.

MongoDB `$setWindowFields` assigns `$rank` by total points descending before pagination or personal filtering. Scores 500, 400, 400, 300 produce ranks 1, 2, 2, 4. Display ties sort by more correct picks, then earliest time reaching the current balance, then ascending user ID. Use the last positive award time for positive totals, the first graded entry for zero totals, and put accounts without a grade last within that tie. Display ordering never splits a shared rank.

A facet counts participants and selects the requested page or owner. Only then does the lookup project display names. Missing accounts display as Former player. Each page defaults to 20 rows, capped at 50. Personal reads include the owner's full-scope rank regardless of page and return a null rank for no activity.

**Performance limits.** MongoDB 5.0+ with snapshot reads is required. Existing match-leading indexes support scoped reads. Global reads still group and rank the full population, even for a single personal rank. A five-second aggregate timeout bounds database work. Pages are independent snapshots and may move between requests. No Redis, cached top-100 list or mutable balance is maintained. Consider a rebuildable projection only after measuring larger workloads.

## 10. Event evaluation workflow

1. The [worker](../backend/src/services/settlement-worker.ts) wakes on committed ball, match completion and REST cancellation signals. They carry a match ID for lookup. The [resolver](../backend/src/services/prediction-outcome.ts) reloads persisted facts and ignores any outcome supplied in a notification.
2. Check the match cursor, innings and sequence against BallEvent. Classify with section 3 precedence. Validate the final winner against both participating teams. Tie and no result void winner picks. On cancellation, grade committed targets and void unplayed ones. Keep missing or inconsistent evidence pending for investigation.
3. A version-checked save transitions a LOCKED window to RESOLVED or VOID and sets workStatus to READY. Store the delivery event ID or final match version for resolved targets. A concurrent worker losing this transition leaves the winner's durable work intact.
4. The [evaluator](../backend/src/services/prediction-evaluation.service.ts) reads up to 25 pending picks per window, checking admission and the frozen reward. A conditional PENDING save and [ledger insert](../backend/src/services/points-ledger.service.ts) share a transaction per pick. Correct picks earn the frozen amount. Incorrect and void picks record zero. Set DONE only when no pending picks remain.
5. Notify the owner after commit. History and the snapshot-consistent ledger summary are authoritative. If a socket misses the event, refetch over REST. Settlement never retries solely to deliver a notification.

**Recovery.** Startup and five-second sweeps revisit up to 20 expired, 20 locked and 20 due READY windows per pass. A rotating cursor skips past outstanding long matches. Signals coalesce by match, with at most 64 IDs queued. Overflow requests a global sweep. A single drain prevents overlapping scans per process. Shutdown stops the timer and drains the active pass before disconnecting MongoDB.

Each retry reloads the durable outcome and pending picks. MongoDB handles transient transaction conflicts. Failed READY work records attempts and nextAttemptAt with exponential backoff capped at five minutes plus jitter under one second. A failed pick leaves other picks in its batch eligible. A duplicate ledger key on a pending pick indicates inconsistent data. Inspect the logged opportunity ID, repair the source inconsistency and let recovery resume. Missing committed evidence stays LOCKED for rescanning. There is no external queue, durable socket replay or automated data repair.

### Socket.IO contracts

See [private prediction events](socket-api.md#private-prediction-events) for implemented payloads. Public opportunity events remain proposals.

Type names below are contract sketches. `Id` is a canonical ObjectId string, `Instant` is a UTC ISO string and `Window` is the public opportunity shape in section 8.

```ts
type CloseReason = 'deadline' | 'early' | 'void'
type Grade = 'CORRECT' | 'ADJACENT' | 'INCORRECT' | 'VOID'
type Scope = 'global' | 'match'
```

| Event | Target | Payload |
| --- | --- | --- |
| `prediction:opened` | `match:<matchId>` | `{ opportunity: Window, serverTime: Instant }` |
| `prediction:locked` | Match room | `{ matchId: Id, opportunityId: Id, revision: number, closedAt: Instant, reason: CloseReason }` |
| `prediction:evaluated` | Owner only | Grade, selection, actual outcome or null, IDs, awarded points and timestamp |
| `prediction:points:updated` | Owner only | Ledger and prediction IDs, match ID, points awarded and evaluation timestamp |
| `leaderboard:updated` | Match viewers and authenticated connections | `{ matchId: string }` once per changed settlement batch |

Use a coalesced global invalidation without personal payloads. Require a match ID for match scope. Discard stale opportunity revisions, deduplicate by prediction or ledger ID and refetch totals when ordering is uncertain. Never add socket deltas to a local balance. On reconnect, fetch windows, owner history and points as permitted, then refresh visible standings. Keep prediction revisions separate from the cricket delivery cursor.

## 11. Concurrency and idempotency

### Transaction A — create and close opportunities

Create a winner window with match creation. Create the first ball window in the start or second-innings transition and subsequent windows in the preceding delivery's transaction. Only create a successor for a live, active innings. In the same transaction close affected gates on start, pause, cancellation, innings change and completion. Pause, cancellation and second-innings entry use transactions when changing windows. Reuse the Match version and cursor conditions already used by [match persistence](../backend/src/services/match-persistence.service.ts). Never upsert a fresh window for a previously targeted sequence during restart or replay.

Before calling `generateBallEvent`, atomically lock the upcoming ball window and any windows for the upcoming over, then await commit. The simulator must verify the active match and expected sequence. If the lock fails due to a database error, retry before drawing. If there is no window because it was disabled or skipped by the committed opening transition, cricket can proceed. No independent background job may create a late window. Keep a locked window closed if generation or persistence fails. Only a committed outcome can trigger grading.

### Transaction B — admit one prediction

1. Authenticate, validate the strict request, and load the match and scoped opportunity in one MongoDB session. Check status, innings, target, options and eligibility. A live ball target must equal `lastEventSequence + 1`.
2. Inside the transaction, make a **real conditional write** to the same opportunity document that closure updates. Require the expected ID, match, target, `OPEN` and `opensAt <= $$NOW < closesAt` using MongoDB server time. Increment `admissionCount` and capture that same admission instant for `submittedAt`. A no-match result rejects the request. The public lifecycle revision changes only on transitions.
3. Insert the immutable prediction in that transaction. A duplicate key aborts the whole transaction, including the counter change. Return 201 only after commit. Recheck the deadline and eligibility on every transaction retry. Respond with 409 if the window closed during a retry.

The admission instant is the successful conditional write in the transaction that ultimately commits. Queue arrival, browser time and response time have no authority. A request admitted just before the deadline may receive its response later. The simulator cannot draw until the competing lock commits. A snapshot read followed only by a new Prediction insert would let a concurrent closure pass unnoticed.

```mermaid
sequenceDiagram
    participant F as Fan
    participant A as Prediction API
    participant D as MongoDB
    participant S as Simulator
    F->>A: Submit option for ball 43
    A->>D: Conditional admission write and insert
    S->>D: Lock the same opportunity
    alt Admission wins before deadline
        D-->>A: Commit prediction
        A-->>F: 201 accepted
        D-->>S: Commit lock after admission
    else Lock wins or deadline passed
        D-->>S: Lock committed
        D-->>A: Condition failed or retry sees closed gate
        A-->>F: 409 closed
    end
    S->>S: Generate delivery
    S->>D: Commit Match and BallEvent
```

### Transaction C — settle one prediction

Read the immutable terminal opportunity. Conditionally change a matching `PENDING` prediction to its final grade with the frozen points and resolution timestamp. If no row changes, another worker already handled it. In the same transaction insert the unique ledger row. A failed insert rolls back the grade. A duplicate ledger row paired with a still-pending prediction signals inconsistent data and requires investigation. Never silently mark that case successful.

Use the driver transaction retry rules for transient conflicts and unknown commit results. Check durable state before replaying ambiguous work. Do not emit, mutate a cache or increment an external counter inside a retryable callback. No full-match transaction spans all fans. The admission counter serializes competing writes per window. This limits throughput on popular matches. Load-test it before scaling.

## 12. Security and performance

- Use existing JWT `authenticate`, database-backed roles, `authorizeRoles`, Zod and the Express error envelope. Scope every personal query to the authenticated account. Never trust a body, URL or handshake role.
- Keep writes on REST with HTTPS. Use WSS, allowed origins and the existing private room assignment for notifications. Anonymous sockets can read public windows and standings. No selection, email, JWT or private prediction history belongs in a public message.
- Retain the global API limiter. Apply a per-process submission limit of 10 attempts per authenticated account per 10 seconds plus an IP cap. Count rejected attempts. Return 429 with retry guidance. Rate limits supplement database constraints.
- Validate ObjectIds, enum values, pagination limits and opaque cursors. Reject unknown fields, arbitrary sort expressions and query operators. Apply maximum query times and bounded worker concurrency. Coalesce ranking refreshes per scope.
- Require transaction support. If unavailable, fail closed for prediction writes and retain unsettled work. Monitor overdue locks, conflicts, pending age, failed grades and ledger discrepancies. Log identifiers and reason codes without credentials or private selections.

## 13. Edge cases

| Situation | Decision |
| --- | --- |
| Start occurs early or late | Lock winner on early start. A late start keeps the original deadline. No new entries after either cutoff. |
| Paused or innings break | Lock any open live targets. Do not admit new picks. Resume with the same locked sequence and grade when it occurs. Offer new windows only at the next eligible transition. |
| Wide or no-ball | Consume that event sequence, including its extras. Advance the opportunity sequence even when the legal-ball counter is unchanged. |
| Tie or no result | Void the match winner predictions. Keep grades supported by completed deliveries. |
| Cancellation | Lock immediately. First reconcile targets already committed before cancellation, including delayed worker jobs. Void remaining targets that cannot occur. Preserve prior awards. |
| Chase ends early, all out or truncated over | Grade the final ball. Void unplayed targets and predictions for incomplete overs. Never carry an over or ball opportunity into the next innings. |
| Missing evidence | Wait for an unplayed target on a live match. If the cursor includes a missing event or a completed win lacks a valid team, flag for repair. Void only when the outcome is definitively unavailable. |
| Server restarts after lock | Keep the original key and deadline. Resume cricket from persisted state and reconcile pending work. Never extend the window. |
| Logout or account switch | Clear personal UI data, cancel stale requests and refetch the new owner's history. Existing public subscriptions follow Day 3 recovery. |
| Post-settlement correction | Automatic regrading is outside MVP. Preserve the audit trail and require a separately approved adjustment policy. |

## 14. Testing strategy

For the implemented [model tests](../backend/src/models/prediction.model.test.ts), follow the [isolated test setup](../README.md#isolated-test-setup) and run `npx --no-install vitest run src/models/prediction.model.test.ts` in `backend`. The suite calls `init()` on each model before exercising real unique indexes. It checks field order, immutable snapshots, zero-point entries and references, then removes only records with its generated match ID. Run `npm test` with the seeded replica set for compatibility checks. Never use production records.

The following scenarios cover implemented services and future UI.

| Layer | Required scenarios and assertions |
| --- | --- |
| Rules | Test every mutually exclusive ball mapping, boundary extras, run-outs, tie, cancellation, over range endpoints and frozen reward versions. |
| REST | Check guest 401, disallowed role 403, illegal option 400, wrong match 404, duplicate or closed 409 and throttled 429. Check owner-only history and rejection of injected identity or points. |
| Deadline | Exercise before opening, just before close, exactly at close and after close using controlled server time. Delay the timer and prove the database predicate still rejects late writes. |
| Concurrent writes | Race many requests by one user and distinct fans. Force both admission-first and lock-first schedules, including early start, pause and cancellation. Assert no accepted pick follows the draw and no duplicate counter increment survives. |
| Settlement | Replay callbacks and run workers concurrently. Fail between grade and ledger insert, after cricket commit before publish and after award commit before notification. Restart and verify one grade and one ledger entry per settled pick. |
| Deterministic T20 | Include a wide and no-ball with repeated notation, both innings, pause, restart and a winning chase. Compare all evidence and scores against stored events. Repeat with cancellation and partial overs. |
| Leaderboards | Rebuild global and match results from ledger rows. Check tied scores, zero points, accuracy exclusions, shared ranks across pages, personal scope, maximum limits and post-commit invalidation. |
| Socket and UI | Verify public windows, owner-only results, guest isolation, session changes, missed notifications, reordered duplicates, stale countdowns and resync without double counting. |

Release checks should include two invariants. Every terminal prediction has exactly one matching ledger row. For each user and scope, the sum of terminal prediction points equals the ledger total and the displayed score.

## 15. Implementation roadmap

1. **Step 1 complete.** Document architecture, policy choices and contracts.
2. **Step 2 complete.** Define shared types, reward defaults, model validation, indexes and isolated model tests.
3. **Step 3 complete.** Transactional opportunity management, fan admission, owner history and read-only totals. Run `npx --no-install vitest run src/routes/prediction-api.test.ts` after the isolated database setup and cricket seed.
4. **Step 4 complete.** Automatic evaluation, transactional virtual points, bounded recovery and private notifications. Run `npm test` after the isolated replica-set setup. Resolver cases live in `src/services/prediction-outcome.test.ts`. API integration tests exercise retries, partial work, concurrent workers, cancellation and private Socket.IO delivery.
5. **Step 5 complete.** Global and match standings, JWT-scoped personal ranks and coalesced settlement notifications. Run `npx --no-install vitest run src/routes/leaderboard-api.test.ts` in backend against the isolated test replica set.
6. **Step 6 complete.** Prediction cards, points dashboard, personal history and global and scoped leaderboards. See the [manual workflow](../README.md#predictions-and-rankings).
7. Real-time chat is deferred.
8. **Step 8 verified.** See [integration results](../README.md#day-4-verification).
   The full-match test uses REST login and committed simulator signals. It checks
   the ledger and both personal standings after the worker settles. The socket
   test breaks the transport, rejoins and checks owner-only grades alongside
   public score and leaderboard signals. Replays cannot create another credit
   because the pending transition and unique ledger write commit together.

### Sequence conflict regression

The read-model test deliberately inserts a fifth event beyond the committed
cursor of four. An interrupted suite could leave that sequence occupied on a
recoverable match. This explains the failure mechanism without establishing
the provenance of any historical record. Disable simulation before inserting
the marker, register fixture cleanup and use a dedicated test replica set.
The regression checks that recovery cannot start that fixture, a duplicate
fails on the sequence index, and after removing only the test marker a real
fifth delivery commits and replays once. For existing inconsistencies stop
and report the match ID and cursor. Never remove events automatically.

### Frontend synchronization

The [typed REST service](../frontend/src/services/prediction.service.ts) uses the
existing Axios instance and session handling. The [match panel](../frontend/src/components/predictions/PredictionPanel.tsx)
renders only the allowed selections and sends opportunityId and selection.
Account and opportunity IDs key the form. The newest owner picks for the match
restore submitted state. A conflict locks the current form and refreshes server data.
Only the backend accepts a pick or classifies a delivery.

The countdown projects closesAt onto the local clock using serverTime and the
request start time. It charges the full round trip against the window, so a slow
connection can close the UI slightly early. Each tick recomputes from the deadline.
The form keeps the earliest deadline across refreshes and uses an elapsed-time
cutoff to guard against wall-clock changes. Visibility restoration refreshes REST
data. The server may lock earlier, especially at start or pause.

There is no dedicated window broadcast. The existing live match subscription
provides phase and sequence changes. The panel uses these to fetch opportunities,
checks unavailable or expired live windows every six seconds while visible, and
rechecks scheduled matches every 30 seconds. Pauses, innings breaks and terminal
phases disable entry. Fast simulations may skip next-ball windows entirely.

[FanProvider](../frontend/src/context/FanProvider.tsx) reuses the socket and
coalesces owner updates. It keeps a bounded deduplication set for grades and
ledger changes. The navigation balance uses the summary response. Account changes
clear private results and abort obsolete requests. History uses ten records per
cursor page. Match details come from one request per distinct uncached match
on the page, with a bounded cache and ID fallback if metadata is unavailable.

The [leaderboard](../frontend/src/components/predictions/Leaderboard.tsx) reads
ten rows per page and preserves the server's shared ranks. It refreshes only
the visible scope after invalidation. Anonymous global viewers poll every
30 seconds because they have no authenticated room. Pages are independent
snapshots. Brief notices are best effort. REST is the recovery path.

### Open decisions for later steps

- Confirm optional partial-over rules and whether a separate pre-toss reveal is in scope.
- Measure aggregation latency before introducing persistent ranking projections.
