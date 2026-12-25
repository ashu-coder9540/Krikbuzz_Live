# Cricket Match Engine Architecture and Domain Design

## 1. Purpose and Scope

This document defines the domain model and architecture for the Day 2
cricket match engine in Krikbuzz Live.

It covers the simplified T20 rules, match lifecycle, database design,
scoring function interface, simulation service, concurrency strategy, and
MVP limitations. It does not implement models, APIs, Socket.IO, or the
simulation engine.

The repository requirements are the source of truth for implementation.
The exact original recruitment challenge has not been supplied in this
workspace. Challenge-specific limits or API contracts that cannot be
verified are listed as `Cannot verify` rather than assumed.

## 2. Simplified T20 Domain Rules

### 2.1 Match format

The MVP supports one match format: Twenty20.

- Exactly two teams participate.
- Each team has a match-specific playing XI of exactly 11 players.
- The match consists of two innings.
- Each innings begins with a batting team and a bowling team.
- The first innings is limited to 20 overs.
- The second innings is limited to 20 overs unless it completes earlier
  by reaching or exceeding the target.
- One over contains six valid legal deliveries.
- The match is controlled by one persisted match record and ordered
  ball events.

### 2.2 Runs and boundaries

Supported batting outcomes:

- Dot: zero runs
- One run
- Two runs
- Three runs
- Four runs: boundary
- Six runs: boundary
- Wicket

The simulator may generate only outcomes from a validated enum. Runs,
extras, and wicket state must remain consistent with one event.

### 2.3 Wides

- A wide is an extra.
- A wide awards one run to the batting innings unless the event explicitly
  applies an additional penalty.
- A wide is not a legal delivery.
- The wide does not advance the legal ball count.
- A batsman is not credited with runs for a wide.
- No batsman dismissal is represented from a normal wide in the MVP.

### 2.4 No balls

- A no-ball is an extra.
- A no-ball awards one run to the batting innings.
- A no-ball is not a legal delivery.
- The batsman may score additional runs from the bat as part of the
  same event.
- Normal no-ball runs are not credited to the bowler's economy or
  conceded-runs field in the simplified MVP.
- Strike changes follow the runs scored, then the end-of-over rule.

### 2.5 Wickets

- The MVP supports a generic wicket outcome.
- A wicket reduces the batting team's wickets by one.
- A wicket is also recorded against the bowler for bowling statistics.
- An innings ends immediately if the team has ten wickets.
- Wicket types such as bowled, caught, LBW, run-out, and stumped are not
  implemented as advanced rule variants in the MVP.

### 2.6 Strike rotation

The MVP uses these rules:

- An odd number of batter runs changes the strike.
- An even number of batter runs, including zero, does not change strike.
- The strike rotates between batters at the end of every completed over.
- For a wicket, the next batter enters and the field may apply a batsman
  selection rule:
  - The team has a preconfigured batting order.
  - The striker is replaced by the next player who has not batted.
- Any batsman-specific rotation rule is only applied after a wicket or
  over completion in accordance with the persisted match state.

### 2.7 Innings completion

An innings ends when any of these conditions is met:

1. Twenty overs of legal deliveries have been completed.
2. Ten wickets have fallen.
3. During the chase, the batting team reaches or exceeds the target.

After the first innings, the match enters `innings_break`, with the
target calculated as the first innings score plus one.

After the second innings, or if the first innings cannot be completed,
the match enters `completed`.

### 2.8 Target and chase

For a first innings score `S`, the target is `S + 1`.

The second innings is successful when its score is greater than or equal
to the target.

- If the chase succeeds, the chasing team wins.
- If 20 overs are complete or 10 wickets fall without reaching the target,
  the team with the higher total wins.
- If both totals are equal, the match is a tie.
- A super over, reserve day, rain/DLS, and result-by-run-rate are not
  supported.

## 3. Unsupported Advanced Cricket Rules

The MVP does not implement:

- Super overs
- Duckworth-Lewis-Stern or other weather adjustments
- Free hits after no-balls
- Detailed dismissal types
- Run-outs as a complete fielding simulation
- Retired batters
- Substitute fielders
- Review/DRS
- Timed-out batters
- Concussion substitutions
- No-ball definitions beyond a generic extra
- Fielding restrictions and powerplay rules
- Captain or wicketkeeper role automation
- Bowling restrictions for individual bowlers
- Toss, weather, venue, or pitch effects
- Rain/abandoned match outcomes
- Complex innings-break resumption states beyond the lifecycle state

## 4. Match Lifecycle State Machine

### 4.1 States

| State | Meaning |
|---|---|
| `scheduled` | Match and teams are configured, but play has not started |
| `live` | A legal or extra event can be processed |
| `paused` | The match is temporarily stopped; events are rejected |
| `innings_break` | First innings is complete and second innings is about to start |
| `completed` | Match result is final |
| `cancelled` | Match is no longer active and cannot be resumed |

### 4.2 Valid transitions

```mermaid
stateDiagram-v2
    [*] --> scheduled
    scheduled --> live: start
    scheduled --> cancelled: cancel
    live --> paused: pause
    live --> innings_break: first innings completed
    live --> completed: second innings completed or all-out
    live --> cancelled: cancel
    paused --> live: resume
    paused --> cancelled: cancel
    innings_break --> live: start second innings
    innings_break --> cancelled: cancel
    completed --> [*]
    cancelled --> [*]
```

| Current state | Allowed actions |
|---|---|
| `scheduled` | `start`, `cancel` |
| `live` | `processEvent`, `pause`, `cancel` |
| `paused` | `resume`, `cancel` |
| `innings_break` | `startNextInnings`, `cancel` |
| `completed` | Read-only |
| `cancelled` | Read-only |

### 4.3 Invalid transitions

The service must reject:

- Starting an already live, paused, completed, or cancelled match.
- Pausing scheduled, innings-break, completed, or cancelled matches.
- Resuming scheduled, live, innings-break, completed, or cancelled matches.
- Starting the second innings twice.
- Processing a ball in paused, scheduled, innings-break, completed, or
  cancelled states.
- Changing a completed or cancelled match result.
- Cancelling a completed match.

## 5. Database and Type Design

### 5.1 Team

```ts
export interface Team {
  _id: Types.ObjectId
  name: string
  shortName: string
  createdAt: Date
  updatedAt: Date
}
```

Validation:

- `name`: required, trimmed, 2–100 characters
- `shortName`: required, trimmed, uppercase or normalized, 2–10 characters
- Team names should be unique

Indexes:

- Unique index on normalized `name`
- Unique index on normalized `shortName`

### 5.2 Player

```ts
export type PlayerRole =
  | 'batsman'
  | 'bowler'
  | 'all_rounder'
  | 'wicketkeeper'

export interface Player {
  _id: Types.ObjectId
  name: string
  teamId: Types.ObjectId
  role: PlayerRole
  battingStyle?: 'right_handed' | 'left_handed'
  bowlingStyle?: 'pace' | 'spin' | 'none'
  createdAt: Date
  updatedAt: Date
}
```

The implemented Match and BallEvent persistence models add a strict Mongoose
layer above these domain types. They additionally persist:

- Match-specific playing XI arrays
- Toss winner and toss decision
- `lastEventSequence`
- Optimistic concurrency through Mongoose's `__v` document version
- Embedded extras, batting statistics, bowling statistics, and innings state
- Unique `eventId`
- Compound `{ matchId, sequenceNumber }` ordering

Cross-document validation remains a future match service responsibility:

- Every team XI player must belong to that team's Player records.
- Batter and bowler IDs must belong to the active innings teams.
- Match team references, player references, and creating user references
  must exist.
- Toss winner must belong to the match teams.

Validation:

- `name`: required, trimmed, 2–100 characters
- `teamId`: required and must reference a Team
- `role`: required enum

Indexes:

- Compound index on `{ teamId: 1, name: 1 }`
- Index on `teamId`

### 5.3 Match

```ts
export type MatchStatus =
  | 'scheduled'
  | 'live'
  | 'paused'
  | 'innings_break'
  | 'completed'
  | 'cancelled'

export type InningsStatus = 'scheduled' | 'live' | 'completed'

export interface PlayerMatchStats {
  playerId: Types.ObjectId
  battingRuns: number
  ballsFaced: number
  boundaries: number
  sixes: number
  battingOut: boolean
  bowlingRunsConceded: number
  bowlingBalls: number
  wicketsTaken: number
  extrasConceded: number
}

export interface InningsState {
  inningsNumber: 1 | 2
  battingTeamId: Types.ObjectId
  bowlingTeamId: Types.ObjectId
  status: InningsStatus
  totalRuns: number
  wickets: number
  legalBalls: number
  extras: number
  target: number | null
  strikerPlayerId: Types.ObjectId | null
  nonStrikerPlayerId: Types.ObjectId | null
  currentBowlerPlayerId: Types.ObjectId | null
  battingOrder: Types.ObjectId[]
  nextBatterIndex: number
  playerStats: PlayerMatchStats[]
}

export interface MatchResult {
  winnerTeamId: Types.ObjectId | null
  resultType: 'win' | 'tie' | 'no_result' | null
  summary: string
}

export interface Match {
  _id: Types.ObjectId
  teamAId: Types.ObjectId
  teamBId: Types.ObjectId
  teamAPlayingXI: Types.ObjectId[]
  teamBPlayingXI: Types.ObjectId[]
  format: 'T20'
  oversLimit: 20
  status: MatchStatus
  currentInnings: 1 | 2
  innings: [InningsState] | [InningsState, InningsState]
  currentSequence: number
  result: MatchResult
  startedAt?: Date
  completedAt?: Date
  createdAt: Date
  updatedAt: Date
}
```

Validation:

- Exactly two distinct teams.
- Match-specific playing XI arrays contain exactly 11 unique players.
- Every player in a playing XI must belong to the associated team.
- `format` is `T20`.
- `oversLimit` is 20.
- `totalRuns`, `wickets`, `legalBalls`, and `extras` cannot be negative.
- `wickets` cannot exceed 10.
- `legalBalls` cannot exceed 120 in each innings.
- The second innings must not exist until the first innings is completed.
- `currentSequence` starts at zero and increases by exactly one for each
  valid persisted event.

Indexes:

- Compound unique index on `{ matchId: 1, sequence: 1 }` belongs to
  BallEvent, not Match.
- Index on `status`
- Index on `{ status: 1, startedAt: -1 }`
- Index on `teamAId` and `teamBId`

No two active simulators should write to the same match. Use a database
field or atomic match update for an active processing lock if a REST or
worker implementation requires it.

### 5.4 BallEvent

```ts
export type BallOutcome =
  | 'dot'
  | 'single'
  | 'double'
  | 'triple'
  | 'four'
  | 'six'
  | 'wicket'
  | 'wide'
  | 'no_ball'

export interface BallEventExtras {
  runs: number
  type: 'wide' | 'no_ball' | null
}

export interface BallEvent {
  _id: Types.ObjectId
  eventId: string
  matchId: Types.ObjectId
  inningsNumber: 1 | 2
  sequence: number
  outcome: BallOutcome
  batterRuns: number
  extraRuns: number
  extras: BallEventExtras
  isLegalDelivery: boolean
  isWicket: boolean
  strikerPlayerId: Types.ObjectId
  bowlerPlayerId: Types.ObjectId
  scoreSnapshot: {
    totalRuns: number
    wickets: number
    legalBalls: number
  }
  over: number
  ball: number
  commentary: string
  createdAt: Date
}
```

Validation:

- `eventId`: required UUID or other cryptographically unique identifier
- `matchId`: required
- `inningsNumber`: 1 or 2
- `sequence`: positive integer
- `batterRuns` and `extraRuns`: non-negative integers
- `isLegalDelivery` must match the outcome
- `isWicket` must match wicket outcome
- `over`: 0–19
- `ball`: 1–6 for legal deliveries
- `ball`: 0 or a defined extra suffix for non-legal deliveries
- Exact consistency rules are part of the scoring engine.

Indexes:

- Unique compound index: `{ matchId: 1, sequence: 1 }`
- Unique index: `eventId`
- Compound index: `{ matchId: 1, inningsNumber: 1, sequence: 1 }`

## 6. Entity Relationships

```mermaid
erDiagram
    TEAM ||--o{ PLAYER : has
    TEAM ||--o{ MATCH : participates_as_team_a
    TEAM ||--o{ MATCH : participates_as_team_b
    MATCH ||--|{ BALL_EVENT : contains
    MATCH }o--o{ PLAYER : has_playing_xi
    PLAYER }o--o{ BALL_EVENT : bats
    PLAYER }o--o{ BALL_EVENT : bowls

    TEAM {
        ObjectId _id PK
        string name
        string shortName
    }
    PLAYER {
        ObjectId _id PK
        ObjectId teamId FK
        string name
        string role
    }
    MATCH {
        ObjectId _id PK
        ObjectId teamAId FK
        ObjectId teamBId FK
        string status
        number currentSequence
        array innings
    }
    BALL_EVENT {
        ObjectId _id PK
        string eventId UK
        ObjectId matchId FK
        number inningsNumber
        number sequence UK
        string outcome
        number batterRuns
        number extraRuns
    }
```

## 7. Pure Scoring Engine

The scoring engine must be independent of Express, Mongoose, Socket.IO,
HTTP, timers, and random generation.

### 7.1 Interface

```ts
export interface ValidatedBallEvent {
  eventId: string
  matchId: string
  inningsNumber: 1 | 2
  sequence: number
  outcome: BallOutcome
  batterRuns: number
  extraRuns: number
  isLegalDelivery: boolean
  isWicket: boolean
  strikerPlayerId: string
  bowlerPlayerId: string
  over: number
  ball: number
  commentary: string
  occurredAt: Date
}

export interface ScoringResult {
  match: Match
  eventSnapshot: {
    totalRuns: number
    wickets: number
    legalBalls: number
  }
  inningsCompleted: boolean
  matchCompleted: boolean
  result: MatchResult
}

export function applyBallEvent(
  currentMatch: Match,
  validatedEvent: ValidatedBallEvent,
): ScoringResult
```

The function must receive and return immutable or explicitly cloned
domain objects. It must not mutate the caller's match state.

### 7.2 Required behavior

The scoring function must:

- Reject events if the match is not live.
- Reject events that do not belong to the current innings.
- Reject sequences that do not equal `currentSequence + 1`.
- Apply batter and bowler statistics exactly once.
- Increment `legalBalls` only for legal deliveries.
- Increment `totalRuns` by the sum of batter and extra runs.
- Increment extras only for extra outcomes.
- Increment wickets only for wicket outcomes.
- Rotate strike for odd batter runs.
- Rotate at over completion.
- Preserve batting order and next-batter state.
- Complete the innings on 120 legal balls or 10 wickets.
- Complete a chase when the target is reached.
- Complete the match after the second innings.
- Produce a tie when totals are equal after the second innings.

## 8. Simulation Engine

The simulator is a separate service. It is allowed to generate random or
seeded events, but must not own persistence rules or scoring rules.

```ts
export interface MatchSimulator {
  start(matchId: string): Promise<void>
  pause(matchId: string): Promise<void>
  resume(matchId: string): Promise<void>
  stop(matchId: string): Promise<void>
  generateNextEvent(matchId: string, rng?: SeededRandom): Promise<ValidatedBallEvent>
}
```

Required behavior:

- Read the persisted match before generating an event.
- Do not generate events for scheduled, paused, innings-break,
  completed, or cancelled matches.
- Use `SIMULATION_INTERVAL_MS` as the configurable interval.
- Store one timer per match.
- Prevent starting duplicate timers.
- Clear the timer when paused or stopped.
- Clear the timer when the match completes.
- Use an injected seeded random generator for deterministic tests.
- Generate only valid outcomes and player IDs from the match playing XI.
- Call the event-processing service rather than modifying MongoDB directly.

The normal random-generation seed must remain testable and should not
affect production match correctness.

## 9. Event Processing Flow

```mermaid
flowchart TD
    A[Simulator or API request creates event] --> B[Zod/domain validation]
    B --> C{Match live and sequence expected?}
    C -->|No| D[Reject without persistence]
    C -->|Yes| E[Start MongoDB transaction or atomic operation]
    E --> F[Load latest match]
    F --> G{eventId and sequence already exist?}
    G -->|Yes| H[Return existing event/result - idempotent]
    G -->|No| I[Apply pure scoring function]
    I --> J[Insert/update with match state]
    J --> K[Commit transaction]
    K --> L[Read persisted state]
    L --> M[Broadcast event after persistence]
```

The server must persist the event before broadcasting. Broadcasting must
not determine whether an event is accepted.

## 10. Concurrency and Consistency Strategy

The MVP should use one match-level event-processing lock implemented with
a MongoDB transaction or an atomic compare-and-set operation.

Recommended atomic update fields:

- `_id`
- `status`
- `currentSequence`
- `currentInnings`
- `innings`
- `updatedAt`

At the start of processing:

1. Validate event shape.
2. Load the match and verify status and expected sequence.
3. Apply the scoring function in memory.
4. Update the match state only if `currentSequence` still equals
   `sequence - 1`.
5. Insert the BallEvent through a unique compound index.
6. Return the existing result if the event ID or sequence already exists.

Use transactions when MongoDB deployment mode supports them. MongoDB Atlas
commonly supports transactions, but the implementation must handle
standalone/development configuration if transactions are unavailable.

An MVP fallback is:

- Use one serialized event queue per process.
- Use a unique `{ matchId, sequence }` BallEvent index.
- Use an atomic find-and-modify update guarded by the expected sequence.
- Persist the event only after the match update is successful.
- If process or database failure occurs after an update, use the unique
  event index and replay/recovery logic rather than generating a second
  event.

Idempotency keys:

- `eventId` is the external unique ID.
- `{ matchId, sequence }` is the database ordering constraint.
- Replay with an existing `eventId` must return the original result.
- Replay with a new `eventId` but an existing sequence must be rejected.

After server restart:

- Stop all timers.
- Load live matches from MongoDB.
- Replay or reconcile from the latest persisted match state.
- Restart only one simulator per live match using a database-level or
  process-level owner lock.
- Resume after `paused` or `scheduled` states only from explicit actions;
  do not auto-start a match solely because it was live before a restart.

## 11. Derived Statistics

All formulas use persisted or derived match values.

### 11.1 Overs

Overs are represented as:

```text
overs = floor(legalBalls / 6) + (legalBalls % 6) / 10
```

Example: 14 legal balls is `2.4`, not `2.40` in numeric cricket notation.

### 11.2 Current run rate

```text
currentRunRate = legalBalls === 0 ? 0 : (totalRuns / legalBalls) * 6
```

Wides and no-balls remain in total runs but do not add to `legalBalls`.
The formula therefore uses total runs divided by legal deliveries.

### 11.3 Required run rate

```text
remainingRuns = max(target - secondInningsRuns, 0)
remainingBalls = max(120 - secondInningsLegalBalls, 0)
requiredRunRate =
  remainingBalls === 0
    ? 0
    : (remainingRuns / remainingBalls) * 6
```

If the target is reached or remaining runs is zero, required run rate is
zero.

### 11.4 Batting strike rate

```text
strikeRate = ballsFaced === 0 ? 0 : (battingRuns / ballsFaced) * 100
```

### 11.5 Bowling economy

```text
economy =
  bowlingBalls === 0
    ? 0
    : (bowlingRunsConceded / bowlingBalls) * 6
```

This MVP does not separately subtract wides and no-balls unless the
event schema later explicitly defines the values.

### 11.6 Remaining balls

```text
remainingBalls = max(120 - inningsLegalBalls, 0)
```

### 11.7 Remaining runs

```text
remainingRuns =
  inningsNumber === 2 && target !== null
    ? max(target - totalRuns, 0)
    : 0
```

## 12. Ball Event Processing Rules

The event processor must validate:

- Match exists.
- Match status is `live`.
- Innings number matches `currentInnings`.
- Event sequence equals `currentSequence + 1`.
- Striker and bowler belong to the match playing XI.
- Striker belongs to the batting team.
- Bowler belongs to the bowling team.
- `isLegalDelivery`, extras, and wicket fields agree with the outcome.
- A ball is not processed after the chase or innings limit is reached.

Example consistency rules:

| Outcome | Batter runs | Extra runs | Legal | Wicket |
|---|---:|---:|---|---|
| dot | 0 | 0 | true | false |
| single/double/triple | 1/2/3 | 0 | true | false |
| four | 4 | 0 | true | false |
| six | 6 | 0 | true | false |
| wicket | 0 | 0 | true | true |
| wide | 0 | 1 or explicit | false | false |
| no_ball | batter hit runs plus 1? | 1 base extra plus batter runs | false | false |

For no-balls, MVP event fields should keep:

- `batterRuns`: runs scored off the bat
- `extraRuns`: the base no-ball extra plus any penalty runs
- `isLegalDelivery`: false

## 13. MVP Limitations

- No super over or tie-breaker.
- No rain, weather, or DLS calculations.
- Generic wicket only.
- Simplified batting order and no advanced dismissal replacement rules.
- No detailed field restrictions or bowling limits.
- Bowler and batter selection are preconfigured MVP state, not a full
  captain or player-selection engine.
- T20 only.
- Match simulation is server-controlled.
- No real cricket data is assumed.
- Socket.IO event names and payloads remain a later integration contract.
- REST API paths and challenge-specific response formats remain to be
  verified.

## 14. Proposed Implementation Sequence

The implementation should remain modular and follow the project's
six-day deadline:

1. Add strict domain types and pure scoring helpers.
2. Implement Team and Player models and seed scripts.
3. Implement Match and BallEvent models with compound indexes.
4. Implement the pure scoring function and deterministic unit tests.
5. Implement a match creation and initialization service.
6. Implement match state transitions and event processing service.
7. Implement configurable simulator timers with a seeded random option.
8. Prevent duplicate simulator timers and duplicate event sequences.
9. Add match and ball-history REST APIs.
10. Add start, pause, stop, and event-history endpoints.
11. Add integration tests for legal balls, extras, wickets, innings
    completion, chase, tie, and restart recovery.
12. Integrate persistence before Socket.IO broadcasting only after the
    REST engine is stable.

No step in this sequence implements Day 2 functionality inside this
architecture-only task.

## 15. Implemented Pure Scoring Engine

The deterministic implementation is under `backend/src/engine`:

- `cricket-calculations.ts`: overs, run rates, remaining values, strike
  rate, and economy
- `event-validator.ts`: live-state, sequence, XI, extras, wicket, and
  delivery validation
- `innings.engine.ts`: second-innings initialization
- `match-result.engine.ts`: win-by-runs, win-by-wickets, and tie results
- `scoring.engine.ts`: immutable `applyBallEvent` state transformation

The input and output state are plain TypeScript objects. The engine does
not import Express, Mongoose, Socket.IO, timers, or random generation.

### Ball event interface

```ts
interface ValidatedScoringEvent {
  sequenceNumber: number
  inningsNumber: 1 | 2
  overNumber: number
  ballNumber: number
  batterId: string
  bowlerId: string
  runsOffBat: number
  extras: {
    wides: number
    noBalls: number
    byes: number
    legByes: number
  }
  totalRuns: number
  isLegalDelivery: boolean
  wicket: {
    isWicket: boolean
    dismissalType?: DismissalType
    dismissedPlayerId?: string
  }
}
```

Example output:

```ts
{
  match: updatedMatchState,
  inningsCompleted: false,
  matchCompleted: false,
  replayed: false
}
```

The original input match is cloned and not mutated.

### MVP wicket and extra restrictions

- Wides and no-balls are illegal deliveries.
- Runs off bat are not supported on wides.
- Byes and leg-byes cannot include runs off bat.
- Wide, no-ball, and batting extras are not combined.
- Wickets cannot be combined with wide or no-ball extras.
- Bowler wickets are credited for bowled, caught, LBW, stumped, and hit
  wicket dismissals.
- Run-out does not credit the bowler.
- Retired and retired-hurt-style dismissals are rejected by the MVP engine.

### Unit testing

Vitest is used for deterministic engine tests:

```bash
cd backend
npm test
```

The suite covers dots, 1–6 runs, wides, no-balls, byes, leg-byes, strike
rotation, end-of-over crossing, wickets, replacement batters, run-outs,
innings limits, chase completion, win/tie results, invalid events,
sequence validation, and zero-denominator calculations.

## 16. Implemented Automatic Simulation

The automatic simulator is implemented under `backend/src/simulator` and
uses `MatchPersistenceService` for transactional MongoDB writes.

- `ball-generator.ts`: weighted outcomes and deterministic commentary
- `probability.config.ts`: validates a 100-percent weighted distribution
- `random-generator.ts`: normal and seeded random number sources
- `match-simulator.ts`: loads state, generates an event, applies the pure
  scoring engine, and publishes only committed results
- `simulation-manager.ts`: per-match timers, pause/resume/stop, innings
  breaks, completion cleanup, and restart recovery
- `match-persistence.service.ts`: transactionally updates Match and creates
  BallEvent

One scheduler is maintained per match in an in-memory Map. Repeated
starts are idempotent and stale callbacks are guarded by a generation
counter. In-flight work is awaited before pause or stop finalization.

The ordinary scheduler excludes demo cycles and only recovers Match documents that have
`simulationEnabled: true` and status `live` or `innings_break`. Paused,
completed, and cancelled matches are not restarted.

### Always-live demo

The highest indexed `Match.demoCycle` is the durable pointer for `demo`.
A unique partial index allows one Match per cycle. The system can create
that match without a user. Ordinary creation still requires an authenticated
admin and the request schema excludes internal demo fields. Startup creates
missing squad members without updating existing records. No score or player
statistics are copied into the next match.

The scheduler resumes scheduled, live and innings-break states. A completed
match supplies only team references, playing XIs and the next immutable offset.
The new offset equals the preceding offset plus the completed delivery count.
A restart during rollover can therefore finish starting a scheduled cycle.
The normal recovery query excludes all demo cycles.

The score transaction commits the local sequence and BallEvent together.
Each delivery, including a wide or no-ball, has `streamId = demo` and
`streamSequence = demoOffset + sequenceNumber`. A unique partial stream
index complements the unique local match/sequence index. The public stream
cursor can be derived from the latest match without a separate counter write.
After commit, the existing broadcaster sends the ball to both rooms using
Socket.IO room union. The settlement worker continues using internal match IDs.

Each tick schedules its successor after completion, subtracting processing
time from the target period. Innings transitions and creating the next cycle
run immediately within that work. Shutdown cancels pending timers and drains
in-flight work. The scheduler retries transient failures from persisted state.
A mismatched cursor, stray event or duplicate key requires operator review.
Do not delete or renumber deliveries. Startup fails on inconsistent demo data.
Run one backend process per database. The scheduler does not elect a leader
across multiple application processes.

#### Local verification on 26 December 2026

Follow the [isolated test setup](../README.md#isolated-test-setup). Run
`npm test` in backend and frontend. For only the demo integration tests,
run `npx --no-install vitest run src/simulator/demo-scheduler.test.ts` in
backend. This suite creates a uniquely named database on the test replica set
and removes only that database. It includes a wall-clock interval check.
Use a dedicated local replica set with permission to create test databases.

- Backend passed 220 tests and frontend passed 93, with zero failures or skips.
  Both typechecks and production builds passed. Frontend lint and a separate
  check of changed backend files using the frontend ESLint config passed.
- A fresh compiled server created the demo without manual seeding. For 11
  consecutive deliveries, 10 Socket.IO arrival gaps ranged from 2498 to
  2518 ms (mean 2507.3 ms). Each event was checked against MongoDB.
- A separate deterministic run at 2500 ms measured 12 post-commit gaps
  between 2447 and 2545 ms. The innings transition took 2484 ms between
  balls and the first ball in cycle two followed the final ball by 2502 ms.
- Restart preserved the same match at sequence 81. New deliveries reached
  82 and 83. No further writes occurred during a 3.2-second shutdown check.
- Headless Chrome at 375 CSS pixels followed Watch Live into the next cycle
  at an accelerated 550 ms interval with one socket and no page overflow.

These are local observations. They do not certify production latency.

### Transaction strategy

For each delivery:

1. Start a MongoDB session and transaction.
2. Reload the latest Match.
3. Verify status, sequence, and optimistic version.
4. Apply the pure scoring engine.
5. Update Match and insert BallEvent using the same session.
6. Commit, then publish a ball/event callback.

The stable event ID is based on match ID and sequence number. This makes
transaction retries idempotent. A deployment that cannot execute MongoDB
transactions reports a blocker rather than using unsafe independent writes.

The manager is for a single backend instance. Distributed multi-instance
scheduling requires a database lease or external scheduler and is not
implemented.
