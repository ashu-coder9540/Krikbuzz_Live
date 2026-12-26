# Krikbuzz Live architecture

The [Vercel app](https://krikbuzz-live-kappa-snowy.vercel.app/) talks directly to
the [Railway service](https://krikbuzzlive-production-1e9cdee5.up.railway.app/api/health).
One Node process hosts the HTTP API, both real-time protocols and the simulator.
MongoDB transactions require a replica set. See [deployment](docs/deployment.md)
and the [hosted audit](docs/final-validation-report.md) for operating constraints.

```mermaid
flowchart LR
  UI[React / Vite on Vercel] -->|HTTPS| REST
  UI <-->|Socket.IO| IO
  Viewer[Native client] <-->|WSS /ws| WS
  subgraph Railway
    REST[Express /api] --> Auth[JWT and roles]
    REST --> Fan[Predictions, rankings and chat]
    REST --> Ask[Ask the Match]
    REST -->|Admin controls| Sim[T20 simulator]
    Sim --> Persist[Match persistence]
    Persist -->|After commit| Pub[Simulation publisher]
    Pub --> IO[Socket.IO rooms]
    Pub --> WS[Native stream]
    Pub --> Settle[Settlement worker]
    Pub --> Lines[Commentary worker]
    Settle --> IO
    Lines --> IO
    Fan --> IO
    Ask --> AI[Shared AI service]
    Lines --> AI
    Fan -->|Moderation| AI
  end
  AI --> Gemini[Gemini API]
  Persist --> DB[(MongoDB Atlas)]
  Auth --> DB
  Fan <--> DB
  DB --> Ask
  DB -->|Replay| WS
  Settle <--> DB
  Lines <--> DB
```

## Data ownership

```mermaid
erDiagram
  Team ||--o{ Player : roster
  Team }|--o{ Match : participates
  Match ||--o{ BallEvent : records
  Player ||--o{ BallEvent : bats_or_bowls
  Match ||--o{ PredictionOpportunity : offers
  PredictionOpportunity ||--o{ Prediction : receives
  User ||--o{ Prediction : submits
  Prediction ||--o| PointsLedger : settles
  User ||--o{ PointsLedger : earns
  Match ||--o{ PointsLedger : scopes
  User ||--o{ ChatMessage : authors
  Match ||--o{ ChatMessage : contains
```

Each physical Match owns its playing XIs, innings, score and last event sequence.
The latest demo cycle resolves the public alias `demo`. A new cycle gets a new
ObjectId and carries forward a stream offset. Local sequences restart per match.
The demo stream sequence continues across cycles. Chat and over picks stay with
their physical match. BallEvent contains the scoring facts and commentary state.
An over corresponds to multiple events. A wide or no-ball advances the event
sequence without advancing the legal delivery count.

## Identity and boundaries

Signup creates a fan (stored role `user`). Login verifies bcrypt credentials.
The browser keeps the JWT in sessionStorage and sends it as a bearer token or
Socket.IO handshake auth. The server verifies credentials and resolves roles
from the database. Missing socket credentials allow public viewing. Invalid
credentials fail the handshake. Only the server assigns private user rooms.
Admin simulation controls stay on REST. Native WebSocket is public and read-only.
Origin checks, input validation, payload limits and rate limits complement role
checks. Session storage remains exposed to XSS. Keep secrets server-side and
restrict Atlas access and trusted proxy paths.

## Commit and recovery

1. Startup initializes indexes and starts or recovers the demo. The scheduler
   targets 2,500 ms between ticks and waits for each tick to finish. A slow
   transaction can exceed the three-second goal.
2. The engine applies cricket rules. Match persistence writes score, sequenced
   delivery and opportunity changes in one transaction. The [publisher](backend/src/simulator/simulation-runtime.ts)
   signals workers and streams committed updates. AI calls stay outside scoring.
3. React shares Socket.IO per tab. Match rooms carry scores and later commentary
   patches. On reconnect the client rejoins, reconciles a REST snapshot and
   detects gaps and duplicates. Private history and rankings refresh from REST.
4. [Native replay](backend/src/sockets/native-stream.ts) registers the viewer,
   reads the committed high-water mark and replays events strictly after
   `since` through that mark. [History](backend/src/services/ball-stream.ts)
   uses ordered pages of 128. Racing events wait in a bounded buffer. The server
   drains them in sequence, ignores old sequences and closes slow or gapped
   streams for recovery. Clients reconnect with their last applied sequence.
   Replay delivers the stored commentary at read time, which can differ from
   the initial live line. The native stream carries ball frames.

## Predictions and rankings

Admission pins the cycle, checks the target and deadlines against server time
and conditionally increments the opportunity admission count in the insertion
transaction. Closure writes that same opportunity. A unique user/opportunity
index rejects duplicates. The first attempt locks the over, including illegal
deliveries. Six legal balls settle the sum including extras. Incomplete overs
are void. Exact, adjacent and distant buckets earn 10, 3 and 0 virtual points.

The worker reconciles pending predictions with committed outcomes. Conditional
grading and a unique ledger entry per prediction commit together. Retries cannot
award a second reward. Private results and ranking invalidations follow commit.
MongoDB groups prediction stats and ledger points separately, unions the totals
and computes shared ranks before paging. The competition board filters to over
picks for one match. Global standings also include optional prediction types.

## AI and moderation

The [AI service](docs/ai-integration-design.md) bounds concurrency and timeouts.
The commentary worker leases pending rows, batches ball facts and validates
structured output. Failed validation or provider failure retains factual text.
Ask maps supported intents to stored facts, limits Gemini to verified answer
choices and refuses unsupported questions. It can answer without Gemini.
Chat limits each fan to five submissions per ten seconds in process. Local
checks reject markup. Gemini must approve remaining text before persistence
and room broadcast. Unsafe messages return 422 and unavailable moderation
returns 503. Keep untrusted text and generated output out of executable queries.

## Scaling plan for 100,000 simultaneous fans

This is a proposal. Current socket rooms, worker timers and rate counters are
process-local. One simulator avoids competing writers but limits availability.

1. Measure transaction latency, connection memory, outbound bytes, queue lag,
   replay pressure and per-region delivery percentiles with staged load.
2. Give each match one fenced simulator owner with lease renewal. Persist an
   outbox in the scoring transaction and publish ordered, partitioned events.
   Consumers deduplicate by stream and sequence.
3. Scale WebSocket gateways horizontally with shared room distribution and
   polling affinity. Fan out serialized frames locally. Bound slow clients,
   stagger reconnects and cache recent immutable score events by cursor.
4. Separate quota-limited AI and settlement workers. Retain ledger uniqueness,
   use shared throttles and fail closed on moderation outages. Materialize
   ranking views from the ledger and reconcile them periodically.
5. Benchmark hot opportunity writes and replay reads before partitioning. Keep
   cursor-consistent storage for recovery and test node loss during rollover.
   The 50-client checks do not establish capacity at this scale.
