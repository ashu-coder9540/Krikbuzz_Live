
# 🏏 Krikbuzz Live

### A Real-Time Cricket Match Centre with AI

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_AI-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)
![Status](https://img.shields.io/badge/Status-In_Development-orange?style=for-the-badge)

## 📌 Overview

Krikbuzz Live is a real-time cricket match centre with live scores,
ball-by-ball commentary, match statistics, virtual-point predictions
and leaderboards. Guests can follow matches and rankings. Signed-in
fans can submit predictions and track their results. Fans can also follow moderated chat, ask about the scorecard and see
verified Gemini commentary. See the [validation report](docs/final-validation-report.md)
for test evidence, remaining risks and the competition walkthrough.

## 🎯 Problem Statement

Traditional cricket score platforms primarily focus on
displaying match scores and commentary.

Krikbuzz Live aims to enhance the cricket viewing
experience by combining real-time match information
with interactive fan engagement and AI-powered insights.

The application is designed to maintain consistent
match state across multiple connected users while
providing reliable event processing and secure
prediction handling.

## 🚧 Project Status

Day 3 integration testing covers the public match centre. Express and
Socket.IO share an HTTP server. Admin REST requests control the simulator.
MongoDB commits the match and delivery together before the broadcaster
sends updates to a match room. React shares one socket across viewers
in a tab and recovers from persisted REST history after gaps.

Guests can watch live matches. Signed-in viewers use the same access
token for REST and Socket.IO. See [the roadmap](docs/roadmap.md) for
remaining work. Day 4 Step 1 documents the
[prediction system architecture](docs/prediction-system-design.md).
Day 4 Step 2 adds the [prediction database models](docs/prediction-system-design.md#6-implemented-database-schemas)
and versioned virtual rewards. The MVP prioritizes match winner and
next-ball picks. Day 4 Step 3 adds [prediction REST APIs](docs/api.md#prediction-apis)
for public windows, fan submissions, private history and ledger summaries.
Day 4 Step 4 adds [automatic settlement](docs/prediction-system-design.md#10-event-evaluation-workflow).
The backend reads committed results, grades pending picks and writes one virtual
points entry per pick. It checks unfinished work on startup and every five seconds.
[Private notifications](docs/socket-api.md#private-prediction-events) follow commit.
Day 4 Step 5 adds [public global and match leaderboards](docs/api.md#leaderboard-apis)
and authenticated personal ranks. Tied points share a rank. The API computes
totals from the points ledger and statistics from predictions. Listen for
[leaderboard updates](docs/socket-api.md#leaderboard-updates) and refetch the
visible page after settlement. This requires MongoDB 5.0+ on a replica set.

Run `npm test` in `backend` with the isolated seeded replica set. The leaderboard
suite uses a separate, generated test database on that test server to isolate
global totals. See [collection testing](docs/thunder-client/README.md#leaderboard-apis).
Day 4 Step 6 adds [prediction panels, history and leaderboards](#predictions-and-rankings).
Day 4 Step 8 verifies the [full prediction workflow](#day-4-verification). The [Gemini backend foundation](docs/ai-integration-design.md) is ready.
Open [Watch Live](http://localhost:5173/matches/demo) for predictions,
rankings, commentary, Fan chat and Ask the Match. Chat posts require a fan
account and working moderation. Guests can read chat and ask questions.
Scorecard offers three on-demand highlights for completed innings.

Use a replica set for match creation and simulation. Set `SIMULATION_INTERVAL_MS=10000`
for seven-second next-ball windows. Existing faster overrides skip these windows.
See [local prediction QA](docs/thunder-client/README.md#prediction-apis).

## ✨ Planned Features

### 🏏 Live Cricket Match Centre

- Real-time cricket scores.
- Ball-by-ball commentary.
- Cricket match simulation.
- Batting and bowling scorecards.
- Current and required run rates.
- Match history and statistics.
- Automatic match state updates.

### ⚡ Real-Time Communication

- Socket.IO-based communication.
- Match-specific rooms.
- Live event broadcasting.
- Automatic reconnection.
- Missed-event recovery.
- Duplicate event prevention.
- Multiple concurrent client support.

### 🎯 Prediction System

- Match-event predictions.
- Prediction countdown timers.
- Server-side prediction locking.
- Automatic prediction settlement.
- Points calculation.
- Duplicate prediction prevention.
- Prediction history.

### 🏆 Leaderboard

- Real-time user rankings.
- Total prediction points.
- Correct prediction statistics.
- Match-specific leaderboards.

### 💬 Live Fan Chat

- Match-specific chat rooms.
- Real-time messaging.
- Persistent chat history.
- Message validation.
- Rate limiting.
- Content moderation.

### 🤖 AI-Powered Insights

- AI-generated cricket commentary.
- Verified completed-innings highlights.
- Match-related question answering.
- Context-aware AI responses.
- Grounded match statistics.
- AI failure handling and fallback responses.

### 🔐 Authentication and Security

- User registration and login.
- JWT authentication.
- Password hashing using bcrypt.
- Role-based access control.
- Protected API routes.
- Server-side input validation.
- Secure environment variable management.

### 📱 User Experience

- Responsive desktop and mobile layouts.
- Professional cricket dashboard.
- Loading and error states.
- Live connection indicators.
- Accessible user interface.

## 🛠️ Technology Stack

| Layer | Technology |
|-------|------------|
| Frontend | React.js, TypeScript, Vite |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | MongoDB Atlas, Mongoose |
| Real-Time | Socket.IO |
| Authentication | JWT, bcrypt |
| Validation | Zod |
| Artificial Intelligence | Gemini API |
| Data Visualization | Recharts |
| Icons | Lucide React |
| Testing | Vitest/Jest, Supertest, Postman |
| Frontend Deployment | Vercel |
| Backend Deployment | Render/Railway |
| Version Control | Git, GitHub |
| Development Tools | VS Code, GitHub Copilot |

## 🏗️ Proposed System Architecture

```mermaid
flowchart TD
    A[React + TypeScript Frontend]
    B[Express REST API]
    C[Socket.IO Server]
    D[Authentication Service]
    E[Cricket Match Engine]
    F[Prediction Service]
    G[Moderated Chat Service]
    H[AI Service]
    I[(MongoDB Atlas)]
    J[Gemini API]

    A <-->|HTTP Requests| B
    A <-->|Real-Time Events| C
    B --> D
    B --> E
    B --> F
    B --> G
    B --> H
    C <--> E
    C <--> F
    C <--> G
    D --> I
    E --> I
    F --> I
    G --> I
    H --> I
    H <--> J
```

The backend acts as the central source of truth.

Match events are validated and persisted before being
broadcast to connected clients through Socket.IO.

AI-generated insights are based on actual match data
rather than independently generated cricket statistics.

## 📂 Planned Project Structure

```text
krikbuzz-live/
│
├── .github/
│   └── copilot-instructions.md
│
├── docs/
│   ├── requirements.md
│   └── roadmap.md
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── context/
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── services/
│   │   ├── sockets/
│   │   ├── simulator/
│   │   ├── validators/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/
│   ├── .env.example
│   └── package.json
│
├── .gitignore
└── README.md
```

## 🗄️ Proposed Database Collections

| Collection | Description |
|------------|-------------|
| Users | User accounts and authentication |
| Teams | Cricket team information |
| Players | Player profiles and roles |
| Matches | Match state and results |
| BallEvents | Ball-by-ball match events |
| PredictionOpportunity | Match windows, allowed selections and frozen rewards |
| Prediction | One selection per user and opportunity, with the final grade |
| PointsLedger | One entry per settled prediction, including zero-point outcomes |
| ChatMessage | Approved messages scoped to a physical match |
| AISummaries | AI-generated match summaries |

## 🚀 Getting Started

The following setup instructions are planned and will
be verified after project initialization.

### Prerequisites

- Node.js 22 or newer (verified with 22.15.0)
- npm
- Git
- MongoDB replica set, local or Atlas, with transaction support

### 1. Clone the Repository

```bash
git clone https://github.com/ashu-coder9540/Krikbuzz_Live.git
cd Krikbuzz_Live
```

### 2. Backend Setup

```bash
cd backend
npm ci
```

Copy `backend/.env.example` to `backend/.env` and replace placeholders.
Generate a private JWT secret of at least 32 characters. Leave optional
keys unset. Keep local credentials out of Git and browser settings.

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=your_mongodb_connection_string
MONGODB_TEST_URI=your_isolated_mongodb_test_database
JWT_SECRET=your_secure_jwt_secret
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
SIMULATION_INTERVAL_MS=10000
DEMO_SIMULATION_INTERVAL_MS=2500
INNINGS_BREAK_MS=10000
AI_ENABLED=false
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.1-flash-lite
AI_COMMENTARY_BATCH_MS=6000
AI_TIMEOUT_MS=5000
AI_MAX_CONCURRENT_REQUESTS=3
```

Gemini is optional at startup. For a developer check, set the key and
`AI_ENABLED=true` in backend/.env only, then run `npm run ai:smoke` from
backend. Expect READY. This uses one real provider request and may
consume quota. Keep credentials out of frontend variables and Git.
See [setup, limits and isolated tests](docs/ai-integration-design.md).

For local development set `MONGODB_URI` to your development database.
Set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` locally if you
need to run `npm run seed:admin`. Start the backend with the following command.

```bash
npm run dev
```

Expected backend URL:

http://localhost:5000

### Always-live simulated cricket

Start one backend process against a writable MongoDB replica set, then run
`npm run dev` in `frontend`. Select **Watch Live** on the dashboard or visit
[/matches/demo](http://localhost:5173/matches/demo). No admin login, manual
match creation or seed command is needed. Server startup creates missing India
and Australia squad records and the first T20 if required. Starting the server
writes simulated history continuously. Use an isolated database for QA.

- GET /api/matches pins the current demo on the first matching page. Look for
  `id: "demo"` and `publicId: "demo"`. The underlying `_id` identifies one cycle.
- GET /api/matches/demo resolves the current Match. Use its ObjectId for
  consistent cycle-specific scorecards, commentary, recovery and rankings.
- Each new cycle starts at zero. The public alias stays fixed. The global
  `streamSequence` continues across cycles and restarts. Completed matches
  and their deliveries remain available by ObjectId.
- The demo uses a dedicated 2500 ms interval (500-2500 ms configurable).
  It skips regular innings delays and seven-second prediction windows.
  Timing settings for ordinary matches remain independent.
### M4 next-over predictions

Open /matches/demo, sign in as a fan and pick **0-5**, **6-10** or **11+**
for the displayed over. One pick per fan locks before the first attempt,
even a wide. Six legal deliveries settle the total including extras.
Exact picks earn 10 points, adjacent picks earn 3 and others earn 0.
Check My Predictions for the actual runs and grade. Demo match standings
cover the current cycle only. Global totals include bonus games.

See the [competition API](docs/api.md#competition-over-buckets),
[scoring matrix](docs/prediction-system-design.md#competition-over-buckets)
and [manual checks](docs/thunder-client/README.md#m4---over-buckets).

- Deploy a single simulator process. Database stalls, downtime and sustained
  CPU pressure can exceed the three-second target. Allow for ongoing storage
  growth. See [engine behavior and verification](docs/cricket-engine-design.md#always-live-demo).

### Cricket Team and Player Seed Data

The backend includes four illustrative T20 simulation squads:
India, Australia, England, and South Africa. They are demo data,
not official or current international squads.

Seed or update the Team and Player records:

```bash
npm run seed:cricket
```

The seed command is idempotent. Running it again updates seed fields
when needed but does not delete existing matches or user accounts.
Each demonstration team has exactly 11 demonstration players.

Team and Player relationships use Mongoose `ObjectId` references:

- `Team` stores team and country metadata.
- `Player.teamId` references the associated `Team`.
- Seed and application services must verify that a referenced team exists;
  Mongoose references do not enforce foreign-key existence by themselves.

## Match and Ball Event Persistence

The backend now defines Mongoose models for scheduled and live match state
and append-only ball events. Match documents contain two-team metadata,
match-specific playing XIs, innings state, result state, and optimistic
concurrency support. Ball events contain unique event IDs and match-specific
sequence numbers.

Match services verify that every playing-XI member belongs to the selected
team, validate references across collections, validate active batter/bowler
membership and innings transitions, and persist match state with ball events
in one transaction before publishing. The simulator prevents duplicate active
timers per match in its single backend process.

### Cricket Scoring Engine

The backend includes a pure, deterministic cricket scoring engine under
`backend/src/engine`. It accepts a plain match state and validated ball
event, and returns a cloned updated state without mutating the input.

Run the backend suite using the [isolated test setup](#isolated-test-setup).

```bash
cd backend
npm test
npm run test:integration
npm run typecheck
npm run build
```

The engine currently covers MVP T20 innings, legal and illegal deliveries,
extras, wickets, strike rotation, innings completion, and win/tie
calculation. Database persistence, seeded match simulation, and match/team
REST APIs (including scorecard, summary, statistics, and commentary reads) are
implemented in separate services. Socket.IO broadcasts committed updates.

### Automatic Match Simulation

The backend can run isolated, seeded or normal match simulators. It uses
recursive timers, MongoDB transactions, expected-match versions, stable
event IDs, and match/sequence uniqueness constraints.

The following optional development script plays one separate match and exits.
The always-live demo starts through the server entry point above.

```bash
cd backend
npm run seed:cricket
npm run simulate:demo
```

The optional script creates an isolated demonstration Match and leaves existing
Team, Player, and User records unchanged. It prints ball-by-ball
progress and verifies persisted delivery sequences and totals.

Scheduler configuration:

- `SIMULATION_INTERVAL_MS`: delay between committed deliveries
- `INNINGS_BREAK_MS`: delay between innings

The in-memory scheduler is designed for a single backend process. It is
not a distributed scheduler and does not claim multi-instance safety.

### Native WebSocket and ordered replay

With the backend running, open a raw WebSocket at
`ws://localhost:5000/ws?matchId=demo&since=0`. Public score viewing needs
no token. Save the last applied integer `seq` and use it as `since` on
reconnect. The demo cursor continues across cycles. Fetch the same history
over HTTP with `GET /api/matches/demo/balls?since=105` returning `{"balls":[...]}`.
The dashboard continues to use Socket.IO on the same port.

Run `npm run test:ws-load` in backend with the isolated test configuration.
The local 50-client run delivered 1150/1150 frames including 30 replays.
See [protocol, measurements and limitations](docs/socket-api.md#native-websocket).

### Socket.IO Server Setup

Express, native WebSocket and Socket.IO share one Node.js HTTP server.
Use this backend origin with a Socket.IO client:

```text
http://localhost:5000
```

For production, set `CLIENT_URL` to the Vercel frontend HTTPS origin without
a trailing slash. Both socket servers use it unless `SOCKET_ALLOWED_ORIGINS`
overrides it with a comma-separated list of browser origins.
### Socket authentication and authorization (Day 3 Step 9)

Omit `auth.token` to watch public matches anonymously. Signed-in clients
send their current access JWT in `socket.handshake.auth.token`. An invalid
credential rejects the handshake. The server loads the account role from
MongoDB and joins only the verified user's private room. Match controls
remain admin-only REST requests.

The shared React client reconnects and recovers public updates on login,
account changes and logout. On expiry it clears the session and reconnects
as a guest. There is no refresh endpoint. Sign in again for authenticated
access. Use HTTPS/WSS in production and never put tokens in URLs or logs.
See [the socket guide](docs/socket-api.md) for event guards, expiry,
security limitations and test instructions.

Socket environment variables:

```env
SOCKET_ALLOWED_ORIGINS=http://localhost:5173
SOCKET_MAX_CONNECTIONS=1000
SOCKET_PING_INTERVAL_MS=25000
SOCKET_PING_TIMEOUT_MS=20000
SOCKET_MATCH_SUBSCRIPTION_LIMIT=10
SOCKET_MATCH_EVENT_WINDOW_MS=10000
SOCKET_MATCH_EVENT_MAX=30
```

The initial typed test event is:

- Client emits `connection:ping`
- Server acknowledges with `{ ok: true, serverTimestamp }`

Run the official Socket.IO client integration test:

```bash
cd backend
npm run test:sockets
```

A compatible client can connect with polling and WebSocket transports and
send `connection:ping` using an acknowledgement callback. The public viewer
uses the room, broadcast and recovery features described below.

### Match Rooms and Subscriptions

Public matches use the centralized room name:

```text
match:<matchId>
```

`matchId` must be a valid MongoDB ObjectId. Clients must join through the
typed events rather than supplying arbitrary room names.

Client join request:

```json
{ "matchId": "507f1f77bcf86cd799439011" }
```

Successful acknowledgement:

```json
{
  "success": true,
  "data": {
    "matchId": "507f1f77bcf86cd799439011",
    "room": "match:507f1f77bcf86cd799439011"
  }
}
```

Error acknowledgement:

```json
{
  "success": false,
  "error": {
    "code": "MATCH_NOT_FOUND",
    "message": "Match not found"
  }
}
```

Supported codes include `INVALID_PAYLOAD`, `INVALID_MATCH_ID`,
`MATCH_NOT_FOUND`, `SUBSCRIPTION_LIMIT`, `RATE_LIMITED`, `SOCKET_DISCONNECTED`,
and `INTERNAL_ERROR`. The backend does not expose stack traces to clients.

Events:

- `match:join` — validates and joins `match:<matchId>`.
- `match:leave` — leaves `match:<matchId>` without disconnecting the socket.
- `connection:ping` — connection verification.

Each socket may subscribe to a maximum of 10 public match rooms by default.
The configurable limit is `SOCKET_MATCH_SUBSCRIPTION_LIMIT`. Join and leave
events are rate limited by `SOCKET_MATCH_EVENT_WINDOW_MS` and
`SOCKET_MATCH_EVENT_MAX`.

Socket.IO automatically removes room membership on disconnect. Duplicate
joins and leaves are idempotent, and concurrent joins are counted before
database validation completes so a socket cannot bypass the limit.

Test room isolation with the official client suite:

```bash
cd backend
npm run test:sockets
```

In `NODE_ENV=test`, the suite uses `test:room-broadcast` to verify that
clients in different match rooms receive isolated test messages. This event
is available only in tests.

HTTP tools such as Thunder Client and Postman can test REST compatibility,
but they cannot exercise Socket.IO room membership or acknowledgements.

### Real-time Score Broadcasting

After a delivery transaction commits, the backend emits:

- `match:ball`
- `match:score:update`
- `match:wicket` when applicable
- `match:over:complete` for completed overs
- `match:innings:complete` for innings completion
- `match:status:update` for lifecycle/completion status
- `match:complete` for the final match result

Payload schemas and delivery guarantees are documented in
[docs/socket-api.md](docs/socket-api.md).

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm ci
```

Create a `.env` file:

```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

Start the frontend:

```bash
npm run dev
```

Expected frontend URL:

http://localhost:5173

## 🔌 API Documentation

Implemented REST API documentation:

- [Match and Team API Guide](docs/api.md)
- [Postman Collection](docs/postman/Krikbuzz-Live.postman_collection.json)
- [Thunder Client Collection](docs/thunder-client/Krikbuzz-Live.thunder-collection.json)
- [Thunder Client Local Environment](docs/thunder-client/Krikbuzz-Live.local-environment.json)

The implemented match read APIs include scorecard, summary, statistics, and
commentary. See the API guide for request parameters, response details,
calculation formulas, and unsupported MVP statistics.

## ⚡ WebSocket Communication

Start the backend and frontend with `npm run dev` in each directory.
Open [the match centre](http://localhost:5173/matches) to browse simulated
T20 matches. The home route shows the same dashboard. Select any match
to open its public scoreboard at `/matches/:matchId`. No login is needed.
The [development viewer](http://localhost:5173/dev/live-match) still accepts
a match ID for debugging. Use a running simulation to see live updates.
Set `VITE_SOCKET_URL` to the backend origin without `/api`.

`SocketProvider` manages a shared Socket.IO connection. `useSocket()`
reports connection state. `useLiveMatch(matchId)` subscribes to a room,
loads the REST summary and applies committed updates. Active rooms recover
missed deliveries after reconnection or a detected gap.
See the [Socket.IO guide](docs/socket-api.md) for examples and manual checks.

### Reconnection and missed events (Day 3 Step 7)

The dashboard keeps the last known score visible during an outage. After a
room acknowledges rejoining, the client reads the MongoDB-backed summary,
pages through missing deliveries and reconciles newer buffered updates.
Match details also refresh the scorecard. Historical balls fill commentary
without adding runs again. A failed recovery shows a warning and Retry.
Recovery is bounded and cannot guarantee exactly-once delivery.

Run `npm test`, `npm run lint` and `npm run build` in `frontend`.
In `backend`, use an isolated test replica set for `npm test`, then run
`npm run typecheck` and `npm run build`. For a manual check, open a live
match's Commentary tab, disconnect through several deliveries, reconnect
and compare sequence numbers, scorecard and status with the REST endpoints.

### Predictions and rankings

| Page | Access | Features |
| --- | --- | --- |
| `/matches/:matchId` | Public | Live tab with winner or next-ball choices. Sign in with a fan account to submit. |
| `/matches/:matchId?tab=leaderboard` | Public | Match rankings and your scoped performance when signed in |
| `/my-predictions` | Signed in | Points, global rank, accuracy, status filters and cursor history |
| `/leaderboard` | Public | Top three participants and paginated global standings |

The **Rankings** tab uses points from that match only. Equal points share a rank.
The navigation balance, personal results and ranks come from authenticated REST
reads. The shared socket prompts refreshes after settlement and reconnection.
The backend controls the countdown and accepts at most one pick per opportunity.

**Manual check**

1. Run both apps with the development setup above and an isolated seeded replica
   set. Set `SIMULATION_INTERVAL_MS=10000` or higher on the backend. In the API
   collection create a simulation-enabled match scheduled several minutes ahead.
2. Open the match as a guest, check the sign-in prompt and public Rankings tab.
   Sign in as a fan, choose one of the two teams and submit once. Reload and
   verify that the stored selection replaces the submit button.
3. Start play using the admin collection. During an open window choose an outcome
   on the Live tab. Check the delivery sequence, reward and countdown. Pause,
   resume and check that an already locked delivery stays closed.
4. Wait for the committed delivery. Compare the result notice, **My predictions**
   and the navigation balance. Filter by status and check the next page when
   available. Compare the match board with the global leaderboard.
5. Disconnect and reconnect during play, then switch accounts. Verify that
   private history clears and that totals refresh without duplicate credits.
   Check keyboard navigation and layouts at 375, 768, 1024 and 1440 px.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` from
`frontend`. See [frontend synchronization](docs/prediction-system-design.md#frontend-synchronization)
and the [socket contracts](docs/socket-api.md#private-prediction-events).

### Match dashboard (Day 3 Step 5)

The dashboard loads nine matches per REST page. All includes paused,
cancelled and innings-break matches. Live, Upcoming and Completed request
`live`, `scheduled` and `completed` respectively. Filters and page numbers
are in the URL. Times use the browser's time zone.

`HomePage` and `useMatches` coordinate pagination, visibility and refreshing.
`MatchCard` renders both featured and grid matches. `MatchDetailsPage`
combines team and playing XI metadata with live snapshots. `LiveScoreboard`,
`TeamBadge`, `RecentDeliveries` and `MatchStatusBadge` display server data.
The responsive grid uses one column on phones, two on tablets and three
on wide screens.

### Live scorecards and commentary (Day 3 Step 6)

Open a simulated match at `/matches/:matchId`. Each section has a shareable URL.

| Section | Query | What it shows |
|---|---|---|
| Live | Default | Current score, chase, players and recent balls |
| Scorecard | `?tab=scorecard` | Batting, dismissals, extras, totals and bowling figures |
| Commentary | `?tab=commentary` | Newest deliveries first, with boundary, wicket and extras filters |
| Statistics | `?tab=statistics` | Boundaries, dot balls, partnerships, fall of wickets and over totals |
| Match Info | `?tab=info` | Toss, schedule, result and both playing XIs |

Use arrow keys, Home or End on the tabs. The innings selector follows play
until you choose an innings. That choice stays in effect across tabs for
the current match. On narrow screens, scroll wide tables inside their panels.

The commentary filters apply to the displayed 20-ball page. Use Older
deliveries to browse history and Latest to resume the live view. Player
names replace simulator IDs in displayed text when available. The
[client integration guide](docs/socket-api.md#match-detail-tabs-day-3-step-6)
describes data refresh and ordering.

### Frontend verification

Check both routes at 375, 768, 1024 and 1440 CSS pixels. Verify filters,
keyboard navigation, a running chase, pause and resume, and offline warnings.
For Step 6, open a live scorecard, watch a delivery update the figures,
and check both innings of a completed match. Compare the numerical columns
with the scorecard API and browse older commentary with each filter.
Run `npm test`, `npm run lint`, `npm run typecheck` and `npm run build`
in `frontend`. For the backend suite, configure a separate seeded
`MONGODB_TEST_URI` with replica set support before running `npm test`.

## 🔒 Security

The project is designed to implement:

- Secure password hashing.
- JWT-based authentication.
- Role-based authorization.
- Server-side request validation.
- Public read-only match rooms with origin and subscription checks.
- Rate limiting.
- Prediction deadline validation.
- Duplicate event prevention.
- Environment-based secret management.

Sensitive credentials must never be committed
to the GitHub repository.

For the MVP, the frontend stores access tokens in
`sessionStorage` so sessions end when the tab closes.
Because browser JavaScript can read this storage, an
XSS vulnerability could expose a token. Keep dependencies
updated, render user content safely, and prioritize
HttpOnly, Secure, SameSite cookies for production auth.

## 🧪 Testing

### Day 4 verification

On 26 December 2026 the isolated backend run passed 216 tests. The separate
integration (9) and Socket.IO (29) runs repeat subsets of that total. Frontend
passed 92 tests. Both full suites had zero failures and zero skips. Both
typechecks, both production builds and frontend lint passed. Backend has no
lint script. Running the frontend ESLint configuration against backend/src
reported 15 existing findings in ball-event.model, scorecard.service,
ball-generator and socket-server.test (unused symbols, prefer-const and explicit any).

For a browser check, use the [collection workflow](docs/thunder-client/README.md#prediction-apis)
on a disposable server. Sign in as a fan, open a scheduled match, submit a winner,
then start as admin in another session. Select a next-ball option. Disconnect
and reconnect before the delivery. Check that the timer locks, commentary
advances, the owner receives the result and the Rankings tab agrees with the
match board. Compare /my-predictions and /leaderboard with personal REST totals.
Test a hard navigation after login and browser Back with a single active socket.

The local Chrome run used a deterministic T20 with ten wickets followed by a
successful chase. Two correct picks earned 10 and 100 points. History, global
and match boards showed 110 points and rank 1. Scheduled and live panels,
match rankings, history and global rankings passed horizontal overflow checks
at 375, 768, 1024 and 1440 CSS pixels. This was a local accelerated run,
not a production load test or a visual review on physical devices.

### Isolated test setup

Use a fresh PowerShell terminal in `backend`. Configure a disposable
replica set database with its own name in `MONGODB_TEST_URI`. Verify
the destination before seeding. The test guard rejects missing, unnamed
and same-name databases even across host aliases. Use a dedicated disposable
server and test-only credentials. The guard cannot identify an unrelated database
containing valuable data. Never point either test seeding or Vitest at a demo server.
Vitest and test mode never fall back to `MONGODB_URI`.

```powershell
$env:NODE_ENV = 'test'
npm run seed:cricket
npm run test:integration
npm run test:sockets
npm test
npm run typecheck
npm run build
```

Close that terminal before starting the development server. The integration
suite needs IND and AUS with 11 players each. It signs in a temporary admin,
starts a seeded T20 through REST, pauses and resumes, checks guest, fan
and admin clients against persisted events through both innings and compares the
result, batting runs, bowling balls and commentary. A separate failed
insert verifies rollback and silence from the publisher. The focused
suites are included in `npm test`. There is no backend lint script.

For either API collection, fill the local team, player and token variables
using [the collection guide](docs/thunder-client/README.md). Each playing
XI requires eleven distinct IDs belonging to that team. Never export live
tokens. See [Socket.IO testing](docs/socket-api.md#testing) for live checks.

### Current coverage

- Authentication and authorization.
- Cricket scoring logic.
- Match simulation.
- REST API integration.
- WebSocket communication.
- Multiple concurrent clients.
- StrictMode listener cleanup, recovery retries, match switches and late responses.

## 📅 Six-Day Development Roadmap

| Day | Development Module | Status |
|-----|--------------------|--------|
| Day 1 | Project Setup and Authentication | Completed |
| Day 2 | Cricket Match Engine and REST APIs | Completed |
| Day 3 | Real-Time Match Centre | Completed |
| Day 4 | Predictions and Leaderboards | Verified, including moderated chat |
| Day 5 | AI Integration and UI Improvements | Integrated, see local validation report |
| Day 6 | Testing, Deployment and Submission | Local QA complete. Deployment and submission pending |

Detailed roadmap:

[View Development Roadmap](docs/roadmap.md)

Project requirements:

[View Project Requirements](docs/requirements.md)

## 🌐 Deployment

| Service | URL |
|---------|-----|
| Frontend | Coming Soon |
| Backend | Coming Soon |
| Local simulated demo | [Watch Live](http://localhost:5173/matches/demo) |

Follow the [Railway, Vercel and Atlas deployment guide](docs/deployment.md).
Keep one simulator and use a dedicated production database. Hosted validation is pending.

## 📸 Screenshots

Application screenshots will be added after
the frontend implementation is complete.

## 🎥 Project Demonstration

Demo video will be added after project completion,
if required by the challenge.

## 🧠 Engineering Concepts

This project focuses on practical implementation of:

- Full-stack development.
- REST API architecture.
- Event-driven architecture.
- Real-time WebSocket communication.
- Database schema design.
- Authentication and authorization.
- Concurrency and race-condition handling.
- Idempotent event processing.
- Generative AI integration.
- Responsive frontend development.
- Production deployment.

## 🤖 AI-Assisted Development

GitHub Copilot is used as a development assistant for
planning, code generation, debugging, documentation
and test creation, subject to the challenge rules.

Generated code is reviewed, tested and understood
before being committed.

## 👨‍💻 Developer

**Ashutosh Kumar**

- B.Tech - Computer and Data Science
- Full Stack Developer
- Software Developer Intern
- MERN Stack and Java Developer
- Interested in AI-powered applications and system design

GitHub: https://github.com/ashu-coder9540

LinkedIn: https://www.linkedin.com/in/ashutosh-datascience/

---

Built with React, TypeScript, Node.js, MongoDB,
Socket.IO and Generative AI.
