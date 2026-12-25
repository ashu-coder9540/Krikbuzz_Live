# Cricket prediction system design

**Day 4 Steps 1–2 · Architecture and database models · 25 December 2026**

Section 6 describes implemented Mongoose models. The services, routes, socket handlers, opportunity scheduling, settlement and leaderboard remain proposals. The [requirements](requirements.md) sections M3 and M4 govern acceptance. No separate challenge specification was found in the repository. Confirm the policy decisions in section 15 before enabling submissions.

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

M4 mandates prediction integrity and leaderboard behavior. The following prioritization reflects the approved hackathon scope. Exact categories and rewards remain configurable proposals.

| Priority | Type | Allowed selection | Authoritative target |
| --- | --- | --- | --- |
| MVP | `MATCH_WINNER` | One of the two team IDs | Final Match result |
| MVP | `NEXT_BALL` | `DOT`, `RUNS`, `BOUNDARY`, `WICKET`, `WIDE`, `NO_BALL` | One match-wide delivery sequence |
| Optional | `TOSS_WINNER` | One of the two team IDs | A separately revealed and persisted toss winner |
| Optional | `NEXT_OVER_RUNS` | `0_5`, `6_10`, `11_15`, `16_PLUS` | Total runs in a specified innings and over |
| Optional | `WICKET_IN_OVER` | `YES` or `NO` | At least one team wicket in that over |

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

The current [simulator](../backend/src/simulator/match-simulator.ts) generates a ball before calling persistence. The [runtime](../backend/src/simulator/simulation-runtime.ts) forwards committed events to the broadcaster. Add a future pre-generation lock and fan out committed signals to settlement independently. Preserve the existing cricket publisher even when evaluation fails. Keep per-user settlement outside the delivery transaction.

## 5. Prediction opportunity lifecycle

### Window identity and timing

Use one opportunity per match and canonical key. Examples are `winner`, `ball:43`, `toss`, `over-runs:2:4` and `over-wicket:2:4`. Derive all keys on the server. Store the type, target, immutable options, reward version, opening and closing instants and status. All times are UTC. The admission interval is **opensAt ≤ database time < closesAt**, subject to the earlier lock and match eligibility.

| Type | Open | Stop accepting |
| --- | --- | --- |
| Match winner | Scheduled match with two known teams and a future deadline | Earlier of scheduled start and the actual start lock. A delayed start never extends the window. |
| Next ball | Entry into live play or the previous committed delivery, with an active innings | Deadline or pre-generation lock, whichever comes first |
| Toss | Future unrevealed toss with a fixed deadline | Before the winner is drawn or disclosed |
| Over types | Immediately before a new over, while no delivery in that over exists | Before generating its first attempt |

**Timing proposal.** The current [configuration](../backend/src/config/env.ts) defaults to 3,000 ms between deliveries and 10,000 ms between innings. For a prediction-enabled demo propose a 10,000 ms delivery interval, a 7,000 ms entry window and a 3,000 ms margin. Schedule generation from the committed opening transition. Delay from publishing or network transit consumes usable time. Return `serverTime` and `closesAt` so the UI can display an approximate countdown. At the existing three-second pace, skip next-ball windows when the configured window plus margin cannot fit. Keep winner picks available. Never delay cricket for a missing prediction or wait for all fans. This design changes no runtime settings.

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

A prediction stores `PENDING`, `CORRECT`, `INCORRECT` or `VOID`. Display `LOCKED` for pending entries when admission stops and “settling” while their opportunity has a result but grading is pending. A terminal grade is immutable. There is no independent lock flag per fan.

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
- The opportunity snapshots a nonnegative integer reward and positive scoring version. The default version is 1. The approved ledger policy requires a positive reward for correct picks, so the future window service must reject zero-reward configurations before offering a window.
- Locked and resolved windows require a lock time and reason. A directly voided window can skip locking. Terminal windows require a resolution time and `READY` or `DONE`. A void requires a reason. A resolved outcome must belong to the offered options.
- Predictions default to `PENDING` with zero points. Submission must precede the copied deadline. A terminal grade requires an evaluation time at or after submission. Correct and incorrect outcomes must respectively match and differ from the selection. Pending and void picks have no actual outcome. Only correct picks receive positive integer points.
- Ledger reasons are `CORRECT`, `INCORRECT` and `VOID`. Only `CORRECT` accepts a positive safe integer. Other reasons require zero. The ledger requires an explicit scoring version and has a creation timestamp only. Application code must insert entries once and never update, replace or delete them.
- Schemas reject unknown fields and omit version keys from JSON. Opportunity and prediction saves use optimistic concurrency. Map documents to explicit public or owner response fields before returning them. Section 8 proposes wire names such as `type`, `selectedOption`, `winningOption`, `points` and `resolvedAt`.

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

All contracts below are proposals. Follow the [existing API](api.md) envelope and the M4 match routes. A public opportunities response contains no user-specific choices. Use the submission route as the sole MVP write path. If the proposed `prediction:submit` socket command becomes mandatory, delegate to the same authenticated service and return equivalent acknowledgements.

| Method and path | Access | Inputs and successful response |
| --- | --- | --- |
| GET `/api/matches/:matchId/predictions` | Public | Return currently eligible opportunities, UTC server time and revision. Empty list when none are open. |
| POST `/api/matches/:matchId/predictions` | Authenticated fan | Strict body below. Return 201 after commit. |
| GET `/api/matches/:matchId/predictions/me` | Authenticated owner | Match history, optional status, cursor and limit |
| GET `/api/predictions/me` | Authenticated owner | Cross-match history, optional type, cursor and limit |
| GET `/api/points/me` | Authenticated owner | Global summary or optional `matchId` scope |
| GET `/api/leaderboard` | Public | Global ranking, cursor and limit |
| GET `/api/matches/:matchId/leaderboard` | Public | Same ranking shape scoped to the match |

All reads return 200 on success. Use the REST Bearer access token for personal routes. The proposed participation policy restricts submitting to `user` accounts to avoid match operators competing. Admins retain public viewing and REST administration.

**Available opportunities** — example response for a live match.

```json
{
  "success": true,
  "message": "Available prediction opportunities",
  "data": {
    "serverTime": "2026-12-25T10:00:01.000Z",
    "items": [{
      "id": "bbbbbbbbbbbbbbbbbbbbbbbb",
      "matchId": "aaaaaaaaaaaaaaaaaaaaaaaa",
      "type": "NEXT_BALL",
      "opportunityKey": "ball:43",
      "targetSequence": 43,
      "inningsNumber": 1,
      "options": ["DOT", "RUNS", "BOUNDARY", "WICKET", "WIDE", "NO_BALL"],
      "opensAt": "2026-12-25T10:00:00.000Z",
      "closesAt": "2026-12-25T10:00:07.000Z",
      "status": "OPEN",
      "revision": 1,
      "rewardPoints": 10
    }]
  }
}
```

**Submit** — `POST /api/matches/aaaaaaaaaaaaaaaaaaaaaaaa/predictions`.

```json
{ "opportunityId": "bbbbbbbbbbbbbbbbbbbbbbbb", "selectedOption": "BOUNDARY" }
```

For a winner pick, submit the winner opportunity ID and one of its team IDs as the selection. Never accept points, identity, match state, timestamps or eligibility from the body.

```json
{
  "success": true,
  "message": "Prediction accepted",
  "data": {
    "prediction": {
      "id": "cccccccccccccccccccccccc",
      "opportunityId": "bbbbbbbbbbbbbbbbbbbbbbbb",
      "selectedOption": "BOUNDARY",
      "status": "PENDING",
      "submittedAt": "2026-12-25T10:00:04.000Z",
      "lockDeadline": "2026-12-25T10:00:07.000Z",
      "points": 0
    }
  }
}
```

**Read examples** — the following fragments show the `data` field of the common success envelope for history, personal points and standings respectively.

```json
{
  "items": [{
    "id": "cccccccccccccccccccccccc",
    "matchId": "aaaaaaaaaaaaaaaaaaaaaaaa",
    "opportunityId": "bbbbbbbbbbbbbbbbbbbbbbbb",
    "type": "NEXT_BALL",
    "targetSequence": 43,
    "selectedOption": "BOUNDARY",
    "winningOption": "BOUNDARY",
    "status": "CORRECT",
    "points": 10,
    "submittedAt": "2026-12-25T10:00:04.000Z",
    "lockDeadline": "2026-12-25T10:00:07.000Z",
    "resolvedAt": "2026-12-25T10:00:10.200Z"
  }],
  "pagination": { "nextCursor": null, "hasMore": false }
}
```

```json
{ "totalPoints": 10, "correctPredictions": 1, "totalPredictions": 1, "voidCount": 0, "accuracyPercent": 100 }
```

```json
{
  "asOf": "2026-12-25T10:00:11.000Z",
  "items": [{ "rank": 1, "displayName": "Asha", "totalPoints": 10, "correctPredictions": 1, "totalPredictions": 1, "accuracyPercent": 100 }],
  "pagination": { "nextCursor": null, "hasMore": false }
}
```

**Failures.** Use 400 for malformed IDs, invalid selections, extra fields or invalid pagination, 401 for missing or expired credentials, 403 for excluded roles, 404 for unknown matches or opportunities outside that match, 409 for a duplicate, closed window or stale state, 429 for throttling and 503 for unavailable transaction support or exhausted transient retries. Keep unexpected 500 responses generic. Use the existing validation detail shape.

```json
{
  "success": false,
  "message": "Request validation failed",
  "errors": [{ "path": "selectedOption", "message": "Choose one of the available options" }]
}
```

After a timed-out POST, query the owner's history for the opportunity. A second submission cannot replace a choice. On 409 refresh windows and history before offering any further action.

## 9. Points rules and leaderboard

| Correct pick | Proposed virtual points |
| --- | ---: |
| Match winner | 100 |
| Next ball | 10 |
| Toss winner | 20 |
| Next over runs | 25 |
| Wicket in over | 30 |
| Incorrect or void, all types | 0 |

Server configuration defines bounded, nonnegative integer values and a scoring version. Freeze the reward and option definitions when opening a window. Changing tomorrow's configuration must leave old picks unchanged. No negative scores, multipliers or client-defined rules.

Calculate points as the sum of ledger deltas. Count correct and incorrect rows as graded predictions. Exclude void and pending picks from accuracy and ranking counts. Accuracy is `100 × correct / graded`, rounded for display, or null when graded is zero. Include participants with a graded pick even if they scored zero. Scope by `matchId` before grouping for a match board. Global standings span all matches.

Order by points descending, correct count descending, earliest time reaching that score, then stable user ID ascending. Use the latest positive award time for a positive score and first graded time for a zero score. Assign consecutive ranks. Resolve only display names for the requested page, substituting a neutral label for a missing account.

For the hackathon, derive results from the ledger and coalesce recomputations after settlement batches. Serve short-lived, versioned top-100 snapshots with page size 20, maximum 50. Bind cursors to scope and snapshot, and restart from page one if the snapshot expires. Cap aggregation execution time and concurrent recomputations. A final limit alone cannot bound the work needed to group the ledger. For larger volumes, replace repeated full scans with a per-scope, per-user projection updated in the award transaction and rebuildable from the ledger. Keep personal history independently cursor-paginated by descending submission time and ID.

## 10. Event evaluation workflow

1. In future match transitions, persist the opportunity changes described in section 11. Publish window notifications only after commit.
2. Use the existing [simulation event union](../backend/src/simulator/simulation-publisher.ts) as wake-up signals. Route `ball.committed` to the matching sequence, `innings.completed` to unfinished innings targets and `match.completed` to winner settlement. REST cancellation currently calls the broadcaster's `publishLifecycle` directly. Also signal reconciliation from that committed transition using `match.status` with `cancelled`. A future toss reveal needs its own committed transition.
3. Load Match and corresponding BallEvent records from MongoDB. Verify target sequence, match, innings and `sequenceNumber <= Match.lastEventSequence`. For a finished match verify result type and participating winner. On a final delivery, grade the ball and any completed over before voiding impossible future targets.
4. Conditionally finalize the opportunity once, storing normalized evidence and setting work to `READY`. Process pending predictions in bounded batches, for example 50 IDs at a time, with the per-pick transaction in section 11. Mark `DONE` only after no pending picks remain.
5. After successful grade commits, notify owners and invalidate affected rankings. A missed notification never causes an extra award.

**Recovery.** Run a bounded sweep at startup and periodically, for example every five seconds. Use indexed pages and a rotating cursor to revisit overdue open windows, locked targets and ready jobs. Reconcile against persisted facts even if no callback arrived. A process crash after a grade commit leaves a terminal prediction and a ledger row. Restart skips it. Retry transient failures with capped exponential backoff and jitter. Record attempts and a sanitized reason. After repeated failures flag for review, retain work and support safe replay. Never award from a guessed result or silently discard a job.

### Proposed typed Socket.IO payloads

Type names below are contract sketches. `Id` is a canonical ObjectId string, `Instant` is a UTC ISO string and `Window` is the public opportunity shape in section 8.

```ts
type CloseReason = 'deadline' | 'early' | 'void'
type Grade = 'CORRECT' | 'INCORRECT' | 'VOID'
type Scope = 'global' | 'match'
```

| Event | Target | Payload |
| --- | --- | --- |
| `prediction:opened` | `match:<matchId>` | `{ opportunity: Window, serverTime: Instant }` |
| `prediction:locked` | Match room | `{ matchId: Id, opportunityId: Id, revision: number, closedAt: Instant, reason: CloseReason }` |
| `prediction:resolved` | `user:<verifiedUserId>` | `{ predictionId: Id, opportunityId: Id, matchId: Id, status: Grade, points: number, resolvedAt: Instant }` |
| `points:updated` | Owner's private room | `{ ledgerId: Id, matchId: Id, totalPoints: number, matchPoints: number, asOf: Instant }` |
| `leaderboard:update` | Match room for match scope, public dashboard viewers for global scope | `{ scope: Scope, matchId?: Id, snapshotId: string, asOf: Instant }` |

Use a coalesced global invalidation without personal payloads. Require a match ID for match scope. Discard stale opportunity revisions, deduplicate by prediction or ledger ID and refetch totals when ordering is uncertain. Never add socket deltas to a local balance. On reconnect, fetch windows, owner history and points as permitted, then refresh visible standings. Keep prediction revisions separate from the cricket delivery cursor.

## 11. Concurrency and idempotency

### Transaction A — create and close opportunities

Create a winner window with match creation. Create the first ball window in the start or second-innings transition and subsequent windows in the preceding delivery's transaction. Only create a successor for a live, active innings. In the same transaction close affected gates on start, pause, cancellation, innings change and completion. Existing single-document lifecycle writes would need transaction coverage when they also change opportunities. Reuse the Match version and cursor conditions already used by [match persistence](../backend/src/services/match-persistence.service.ts). Never upsert a fresh window for a previously targeted sequence during restart or replay.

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
- Retain the global API limiter. Add a proposed submission limit of 10 attempts per authenticated account per 10 seconds plus an IP cap. Count rejected attempts. Return 429 with retry guidance. Rate limits supplement database constraints.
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

The following acceptance tests cover future services and UI.

| Layer | Required scenarios and assertions |
| --- | --- |
| Rules | Test every mutually exclusive ball mapping, boundary extras, run-outs, tie, cancellation, over range endpoints and frozen reward versions. |
| REST | Check guest 401, disallowed role 403, illegal option 400, wrong match 404, duplicate or closed 409 and throttled 429. Check owner-only history and rejection of injected identity or points. |
| Deadline | Exercise before opening, just before close, exactly at close and after close using controlled server time. Delay the timer and prove the database predicate still rejects late writes. |
| Concurrent writes | Race many requests by one user and distinct fans. Force both admission-first and lock-first schedules, including early start, pause and cancellation. Assert no accepted pick follows the draw and no duplicate counter increment survives. |
| Settlement | Replay callbacks and run workers concurrently. Fail between grade and ledger insert, after cricket commit before publish and after award commit before notification. Restart and verify one grade and one ledger entry per settled pick. |
| Deterministic T20 | Include a wide and no-ball with repeated notation, both innings, pause, restart and a winning chase. Compare all evidence and scores against stored events. Repeat with cancellation and partial overs. |
| Leaderboards | Rebuild global and match results from ledger rows. Check tied scores, zero points, void exclusion, cursors, maximum limits and cache invalidation. |
| Socket and UI | Verify public windows, owner-only results, guest isolation, session changes, missed notifications, reordered duplicates, stale countdowns and resync without double counting. |

Release checks should include two invariants. Every terminal prediction has exactly one matching ledger row. For each user and scope, the sum of terminal prediction points equals the ledger total and the displayed score.

## 15. Implementation roadmap

1. **Step 1 complete.** Document architecture, policy choices and contracts.
2. **Step 2 complete.** Define shared types, reward defaults, model validation, indexes and isolated model tests.
3. Add opportunity transitions and the pre-generation lock. Prove early-close and concurrency behavior before accepting submissions.
4. Add authenticated submission and owner history. Test duplicate requests, authorization and deadline boundaries.
5. Implement settlement, ledger, recovery sweep and reconciliation checks. Validate deterministic match replay.
6. Derive bounded standings and personal totals. Add public and private notifications, then the fan UI and reconnect tests.
7. Consider optional types only after MVP acceptance. A toss prediction requires a new reveal boundary.

### Open decisions before implementation

- Confirm the original challenge's required categories, exact scoring, API paths, transport requirements and whether admins may compete. The proposed default is fan-only submission.
- Confirm the proposed 10-second demo pace, 7-second window and skip policy for fast simulations.
- Confirm wicket precedence, tie and partial-over void rules, preservation of committed awards after cancellation and leaderboard tie-breaks.
- Confirm whether global standings need deeper history than the proposed top 100 and whether a separate pre-toss reveal is in scope.
