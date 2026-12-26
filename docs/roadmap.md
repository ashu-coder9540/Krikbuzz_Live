
# Krikbuzz Live - Six-Day Development Roadmap

## 1. Project Information

Project: Krikbuzz Live
Developer: Ashutosh Kumar
Project Type: AI Full Stack Development
Development Duration: 6 Days
Start Date: 21 December 2026
Target Completion: 26 December 2026
Development Tool: VS Code + GitHub Copilot

## 2. Development Strategy

Follow an AI-assisted, module-by-module development approach.

- 70% practical implementation.
- 20% concept learning and code understanding.
- 10% testing and revision.

Use GitHub Copilot Agent mode for implementation.

Use Ask mode for understanding generated code.

Use Plan mode, when available, for complex architecture.

Do not generate the entire application in one request.

Complete, test and commit each module before proceeding.

Verify the original challenge requirements before coding.

## 3. Progress Overview

| Day | Module | Target Progress | Status |
|-----|--------|-----------------|--------|
| 1 | Setup and Authentication | 15% | Completed |
| 2 | Cricket Match Engine | 35% | Completed |
| 3 | Real-Time Match Centre | 55% | Completed |
| 4 | Predictions and Leaderboards | 75% | MVP and chat verified locally |
| 5 | AI Integration and UI | 90% | Verified locally |
| 6 | Testing and Deployment | 100% | Local validation complete, deployment pending |

Progress percentages are planning targets, not measured
completion.

---

# Day 1 - Project Setup and Authentication

Date: 21 December 2026
Estimated Time: 6-7 Hours

## Session 1 - Planning and Setup

- [ ] Read original problem statement.
- [ ] Verify mandatory requirements and API contracts.
- [ ] Create GitHub repository.
- [ ] Initialize local Git repository.
- [ ] Create project documentation.
- [ ] Configure GitHub Copilot instructions.
- [ ] Initialize React + TypeScript + Vite.
- [ ] Configure Tailwind CSS.
- [ ] Install frontend dependencies.

## Session 2 - Backend Setup

- [ ] Initialize Node.js backend.
- [ ] Configure Express and TypeScript.
- [ ] Install backend dependencies.
- [ ] Create MVC and service-layer folder structure.
- [ ] Configure environment variables.
- [ ] Configure MongoDB Atlas.
- [ ] Implement database connection.
- [ ] Configure CORS.
- [ ] Implement centralized error handling.
- [ ] Create health-check endpoint.

## Session 3 - Authentication

- [ ] Create User model.
- [ ] Implement registration API.
- [ ] Implement login API.
- [ ] Implement bcrypt password hashing.
- [ ] Implement JWT authentication.
- [ ] Implement authentication middleware.
- [ ] Implement role-based authorization.
- [ ] Create login page.
- [ ] Create registration page.
- [ ] Create authentication context.
- [ ] Implement protected frontend routes.

## Testing

- [ ] Test backend health endpoint.
- [ ] Verify MongoDB connection.
- [ ] Test registration.
- [ ] Test duplicate email rejection.
- [ ] Test login.
- [ ] Test invalid credentials.
- [ ] Test protected routes.
- [ ] Test admin authorization.
- [ ] Run TypeScript checks.

## Copilot Prompt

Read requirements.md, roadmap.md and copilot-instructions.md.

Implement Day 1 only.

First inspect the repository and present an implementation
plan. Build the frontend and backend setup, database
connection, authentication and authorization.

Implement one session at a time.

Run relevant tests and explain changed files.

Do not implement the cricket simulator yet.

## Expected Deliverable

Working frontend, backend, database connection and
authentication system.

## Git Commit

feat: initialize project and authentication

---

# Day 2 - Cricket Match Engine and REST APIs

Date: 22 December 2026
Estimated Time: 7-8 Hours

## Session 1 - Database Models

- [x] Create Team model.
- [x] Create Player model.
- [x] Create Match model.
- [x] Create BallEvent model.
- [x] Define TypeScript interfaces.
- [x] Add database indexes.
- [x] Create sample cricket teams.
- [x] Create seed script.

## Session 2 - Cricket Simulation

- [x] Implement match creation.
- [x] Implement match initialization.
- [x] Implement configurable ball generation.
- [x] Implement runs and wickets.
- [x] Implement wides and no-balls.
- [x] Implement legal delivery counting.
- [x] Implement strike rotation.
- [x] Implement over completion.
- [x] Implement innings completion.
- [x] Implement target chasing.
- [x] Implement match result calculation.
- [x] Implement start, pause and stop controls.
- [x] Prevent duplicate active simulators.

## Session 3 - REST APIs

- [x] Implement match listing API.
- [x] Implement match details API.
- [x] Implement match creation API.
- [x] Implement simulator control APIs.
- [x] Implement ball history API.
- [x] Implement scorecard, summary, statistics, and commentary APIs.
- [x] Implement event sequence numbers.
- [x] Persist events before publishing.
- [x] Validate API request payloads.

## Testing

- [x] Test match creation.
- [x] Test scoring logic.
- [x] Test legal and illegal deliveries.
- [x] Test innings transitions.
- [x] Test target chasing.
- [x] Test match completion.
- [x] Test duplicate simulator prevention.
- [x] Test event persistence.
- [x] Write deterministic scoring unit tests.

## Copilot Prompt

Inspect the existing codebase and verified requirements.

Implement Day 2 only.

Create cricket database models, a configurable match
simulation engine and required REST APIs.

Keep cricket business logic independent of HTTP controllers.

Handle cricket scoring rules, unique event sequences,
persistent events and match completion correctly.

Write deterministic tests for cricket scoring.

Explain the match engine in simple Hinglish.

## Expected Deliverable

A backend capable of simulating a complete cricket match
with correct scoring and persistent ball events.

## Git Commit

feat: implement cricket match engine and REST APIs

## Step 8 - Final Integration Testing and Documentation

- [x] Audit backend routes, services, middleware, models and validators.
- [x] Verify unit and integration test coverage.
- [x] Verify deterministic full-match simulation and persisted records.
- [x] Verify match/ball-event sequence and database consistency.
- [x] Verify JWT, role authorization and invalid lifecycle handling.
- [x] Organize Thunder Client and Postman requests.
- [x] Update API, setup and cricket-engine documentation.
- [x] Run tests, TypeScript typecheck and production build.

This step does not add Socket.IO, Gemini, prediction, chat or frontend features.

---

# Day 3 - Real-Time Match Centre

Date: 23 December 2026
Estimated Time: 7-8 Hours

## Session 1 - Socket.IO Backend

- [x] Configure Socket.IO server on the shared HTTP server.
- [x] Add typed ping/pong connection verification.
- [x] Add origin, transport, heartbeat and connection limits.
- [x] Integrate Socket.IO into graceful shutdown.
- [x] Authenticate signed-in sockets and preserve guest viewing.
- [x] Implement match-specific rooms.
- [x] Implement room join and leave.
- [x] Broadcast match state.
- [x] Broadcast persisted ball events.
- [x] Broadcast score updates.
- [x] Implement sequence-based event recovery.
- [x] Handle socket disconnections.
- [x] Validate socket payloads and guard missing acknowledgement callbacks.

## Session 2 - Frontend Dashboard

- [x] Configure Socket.IO client.
- [x] Create reusable socket hooks.
- [x] Create homepage.
- [x] Create match listing page.
- [x] Create match cards.
- [x] Create live match page.
- [x] Create batting and bowling scorecards with innings selection.
- [x] Create recent deliveries component.
- [x] Create latest-first commentary with structured filters and history pages.
- [x] Display batting and bowling statistics.
- [x] Display current and required run rates.

## Session 3 - Real-Time Integration

- [x] Connect frontend with match summary API.
- [x] Subscribe to live match events.
- [x] Update scores without refreshing.
- [x] Implement automatic reconnection and room resubscription.
- [x] Recover missed events.
- [x] Prevent duplicate event application.
- [x] Clean up socket listeners.
- [x] Display connection status.
- [x] Add loading and error states to the development viewer.

Step 4 provides a public development viewer at `/dev/live-match`.
Step 5 adds the public simulated match dashboard, filters, paginated cards
and scoreboard at `/matches/:matchId`. Step 6 adds keyboard-accessible Live,
Scorecard, Commentary, Statistics and Match Info tabs. These share the
match subscription. Scorecards and statistics use controlled REST refreshes.
Step 7 recovers active rooms from the last contiguous delivery, reconciles
versioned snapshots and merges paginated history with buffered live traffic.
The viewer marks stale scores and offers Retry when recovery fails.

## Testing

- [x] Open two independent browser viewers (headless Chrome at 375 and 1280 CSS pixels).
- [x] Verify consistent live scores.
- [x] Test separate match rooms.
- [x] Disconnect and reconnect a client.
- [x] Verify missed-event recovery.
- [x] Verify duplicate event prevention in hook tests.
- [x] Test frontend production build.

## Step 8 - Final Integration Testing and Documentation

Verified on 25 December 2026 using an isolated local MongoDB replica set.

- [x] Verify admin login, authorization, scheduled start, pause, resume,
  innings transition, completion and persisted T20 history.
- [x] Compare two clients' delivery order, totals, commentary and result
  against MongoDB. Verify rollback when delivery insertion fails.
- [x] Check automatic reconnect, snapshot reconciliation, manual retry,
  stale requests, duplicate delivery handling and listener cleanup.
- [x] Check API collection routes, JSON bodies and variable references.
- [x] Run 73 backend tests and 61 frontend tests, both TypeScript checks,
  frontend ESLint and both production builds.

## Step 9 - Socket.IO Authentication and Authorization

- [x] Preserve public match viewing without credentials. Reject invalid
  credentials before accepting the socket.
- [x] Verify access JWTs with the existing REST utility. Load the account
  role from MongoDB and attach a minimal typed identity.
- [x] Add event authorization guards and server-managed private user rooms.
- [x] Reconnect on login, account switch, logout and expiry. Recover
  missed public deliveries and prevent duplicate subscriptions.
- [x] Verify guest, fan and admin clients in the same deterministic T20.
- [x] Verify tampering, expired credentials, spoofed roles, insufficient
  permissions, private room isolation and session cleanup.
- [x] Run 85 backend and 66 frontend tests, TypeScript checks, frontend
  ESLint and both production builds. The backend suite includes 28 socket
  tests and 9 REST integration tests.

Day 3 is complete. Match control remains admin-only through REST.
There is no refresh endpoint. Expired sessions return to guest viewing
until the next login. See the [socket contract](socket-api.md) and
[test setup](../README.md#isolated-test-setup).

## Copilot Prompt

Inspect the existing match engine and frontend.

Implement Day 3 only.

Keep match rooms public and authenticate signed-in Socket.IO viewers.

Create a responsive live match dashboard with scorecards,
recent deliveries and ball-by-ball commentary.

Implement reconnect recovery using event sequence numbers.

Prevent duplicate listeners and duplicate event processing.

Test multiple simultaneous browser clients.

## Expected Deliverable

A working live cricket match centre that updates
automatically across multiple connected clients.

## Git Commit

feat: implement real-time cricket match centre

---

## Competition milestone - Always-live demo

- [x] Resolve public `demo`, initialize squads and start automatically.
- [x] Commit sequenced deliveries and roll over to fresh T20 cycles.
- [x] Recover the latest cycle and exclude it from ordinary simulator timers.
- [x] Display Watch Live, simulated match status and score updates on Socket.IO.
- [x] Verify the [cadence, rollover and restart](cricket-engine-design.md#always-live-demo).

## Revised Step 3 - M4 over predictions

- [x] Offer one authenticated pick per over and lock before any attempt.
- [x] Grade six legal balls including extras, settle 10/3/0 atomically and void incomplete overs.
- [x] Show demo results and cycle-specific standings. Keep bonus rewards separate.
- [x] Verify REST requests, socket updates and demo cadence. See [M4 checks](prediction-system-design.md#competition-over-buckets).

## Revised Step 4 - Native WebSocket and ordered replay

- [x] Serve public /ws on the REST and Socket.IO port with committed ball frames.
- [x] Replay indexed history through a fixed cursor and drain queued commits in order.
- [x] Verify HTTP and WebSocket parity over 135 deliveries, including a batch boundary.
- [x] Run [local 50-client test](socket-api.md#native-websocket) with ten reconnects.
- [ ] Verify latency through the deployed proxy and production network.

## Revised Steps 6-10 - Local completion checklist

- [x] Step 6. Bound commentary batches, persist provenance and publish patches.
- [x] Step 7. Serve public Ask with factual answers, refusal and version checks.
- [x] Step 8. Moderate and store approved fan messages with a rolling limit.
- [x] Step 9. Integrate match tabs, status, chat, commentary, Ask and G2 highlights.
- [x] Step 10. Run isolated contracts, regression, local load, responsive browser and live Gemini checks.
- [ ] Verify the hosted proxy, real network latency, day-long quota and screen-reader behavior before release.

See [final validation](final-validation-report.md) for results and handoff.

# Day 4 - Predictions and Leaderboards

Date: 24 December 2026
Estimated Time: 7-8 Hours

## Step 1 - Prediction System Architecture

- [x] Document the [prediction system design](prediction-system-design.md).
- [x] Prioritize match winner and next-ball picks. Separate optional toss and over predictions.
- [x] Specify admission deadlines, race handling, settlement retries, virtual points and leaderboard contracts.

Section 15 tracks optional prediction and scaling decisions.

## Step 2 - Prediction Database Models

- [x] Add shared selection and status types and versioned reward defaults.
- [x] Implement PredictionOpportunity, Prediction and PointsLedger with strict validation.
- [x] Verify indexes, duplicate rejection, immutable rewards and ledger references on an isolated replica set.
- [x] Document [stored fields and service responsibilities](prediction-system-design.md#6-implemented-database-schemas).

Verification covered 77 model tests within 162 passing backend tests.

## Step 3 - Prediction REST APIs and Submission Validation

- [x] Open winner and delivery opportunities inside match lifecycle transactions.
- [x] Enforce fan access, database deadlines, pre-draw locks and unique submissions.
- [x] Add owner history, individual reads and a read-only ledger summary.
- [x] Cover conflicts and lifecycle transitions in isolated integration tests.
- [x] Extend both collections and document [prediction requests](api.md#prediction-apis).

Step 3 verification passed all 173 backend tests on an isolated replica set.
Both collections passed 13 request scenarios each through programmatic replay.

## Step 4 - Automatic Prediction Evaluation and Points Engine

- [x] Resolve persisted delivery sequences and final match results.
- [x] Atomically grade pending picks and append one ledger entry per terminal grade.
- [x] Recover incomplete batches at startup and periodically.
- [x] Notify verified owners after commit and verify REST history and summary.
- [x] Document [settlement](prediction-system-design.md#10-event-evaluation-workflow) and [manual QA](thunder-client/README.md#prediction-apis).

## Session 1 - Prediction Backend

- [x] Create Prediction model.
- [x] Define verified prediction options.
- [x] Configure versioned prediction reward defaults.
- [x] Apply scoring rules during settlement.
- [x] Implement prediction windows.
- [x] Implement server-side lock deadlines.
- [x] Implement prediction submission.
- [x] Prevent duplicate predictions.
- [x] Reject late predictions.
- [x] Implement prediction settlement.
- [x] Implement atomic points calculation.
- [x] Prevent double settlement.
- [x] Implement prediction history API.

## Step 5 - Leaderboard System

- [x] Derive points and statistics in MongoDB for global and match standings.
- [x] Rank before filtering or paging. Equal points share a competition rank.
- [x] Return authenticated personal ranks and public pages with strict field projection.
- [x] Coalesce committed settlement notifications and verify rollback isolation.
- [x] Cover accuracy, pagination and ties in isolated tests and update both collections.

See the [REST contracts](api.md#leaderboard-apis) and [socket contract](socket-api.md#leaderboard-updates).

## Step 6 - Prediction and Leaderboard UI

- [x] Add fan-only submissions to the public match page with a server-timed countdown.
- [x] Display authenticated history, filters, points and global rank on `/my-predictions`.
- [x] Show shared ranks on `/leaderboard` and in the match Rankings tab.
- [x] Refresh after settlement and reconnect using the shared Socket.IO provider.
- [x] Verify mobile and desktop layouts and document [manual QA](../README.md#predictions-and-rankings).

Chat and AI remain outside this step.

## Session 2 - Prediction UI and Leaderboard

- [x] Create prediction card.
- [x] Create countdown timer.
- [x] Display prediction options.
- [x] Display locked prediction state.
- [x] Display prediction result.
- [x] Implement leaderboard calculation.
- [x] Create leaderboard API.
- [x] Create leaderboard UI.
- [x] Implement real-time leaderboard updates.

## Step 7 - Real-time chat (completed in Revised Step 8)

M5 is mandatory. See the implemented chat contract in [API documentation](api.md).

## Step 8 - Final integration testing and documentation

- [x] Verify authenticated picks through settlement, ledger totals and both rankings.
- [x] Check sequence 5 uniqueness, recovery, socket isolation and reconnect.
- [x] Run [quality checks and browser verification](../README.md#day-4-verification).
- [x] Review collection contracts and document Day 5 inputs.

The predictions and leaderboards MVP is complete. Backend lint findings are recorded
in the verification notes. See Revised Step 8 for the later chat work.

### Day 5 inputs

Use committed BallEvent records through the match's lastEventSequence. Read
GET /api/matches/:id/events for gap recovery and deduplicate by match and sequence.
The summary gives match status and result, scorecard gives batting and bowling,
commentary provides delivery text and statistics provides aggregates. Use the
corresponding /summary, /scorecard, /commentary and /statistics endpoints on
the same match. Align reads with the committed sequence before generating text.
Keep private picks, user records and credentials out of these inputs. No AI integration yet.

---

## Revised Step 5 - Shared Gemini foundation

- [x] Validate backend-only configuration independently of cricket startup.
- [x] Use a single official Gemini client, bounded queue and request deadline.
- [x] Validate structured output, categorize failures and log safe metadata.
- [x] Add mocked tests and a developer-only READY check.
- [x] Implement M6(a) grounded per-ball commentary and M6(b) stored-data Q&A.
- [x] Implement M5 moderated chat. G2 innings summaries are optional.

See [AI setup and verification](ai-integration-design.md).

# Day 5 - AI Integration and UI Improvements

Date: 25 December 2026
Estimated Time: 7-8 Hours

## Session 1 - AI Backend

- [x] Configure Gemini API credentials.
- [x] Install appropriate Gemini SDK.
- [x] Create reusable AI service.
- [x] Create structured match context builder.
- [x] Implement AI commentary.
- [x] Implement optional G2 innings summaries.
- [x] Implement Ask Match AI.
- [x] Implement AI request validation.
- [x] Implement grounding instructions.
- [x] Implement request timeouts.
- [x] Implement caching.
- [x] Implement fallback responses.
- [x] Keep shared AI operations outside live scoring.

## Session 2 - AI Frontend

- [x] Create AI commentary component.
- [x] Create AI summary card.
- [x] Create Ask Match AI interface.
- [x] Display AI loading states.
- [x] Display AI error states.
- [x] Connect AI endpoints.
- [x] Add example questions.
- [x] Clearly distinguish AI-generated content.

## Session 3 - UI and Analytics

- [ ] Improve navigation.
- [ ] Improve scorecard design.
- [ ] Add responsive dashboard layout.
- [ ] Add mobile-friendly tabs.
- [ ] Improve prediction interface.
- [x] Add chat interface.
- [ ] Add required analytics.
- [ ] Add run rate charts if time permits.
- [ ] Improve accessibility.
- [ ] Add consistent empty and error states.
- [ ] Review all mandatory requirements.

## Testing

- [x] Test AI commentary accuracy.
- [x] Test AI match summaries.
- [x] Test match-related AI questions.
- [x] Test missing match data.
- [x] Test AI service timeout.
- [x] Test AI service failure.
- [x] Verify API keys are backend-only.
- [x] Test responsive layouts.
- [x] Run production builds.

## Copilot Prompt

Read the verified AI requirements and inspect existing
match data models.

Implement Day 5 only.

Integrate Gemini through a backend AI service.

Ground AI commentary, summaries and answers in persisted
match events and deterministic match statistics.

Implement timeouts, caching, guardrails and fallback
responses.

Improve responsive UI without breaking existing features.

Prioritize mandatory requirements over optional analytics.

## Expected Deliverable

A feature-complete AI-powered cricket match centre
with a professional responsive user interface.

## Git Commit

feat: integrate AI match insights and responsive UI

---

# Day 6 - Testing, Deployment and Submission

Date: 26 December 2026
Estimated Time: 7-8 Hours

## Session 1 - Final Testing

- [ ] Audit all original challenge requirements.
- [ ] Identify missing mandatory features.
- [ ] Fix critical bugs.
- [ ] Run backend unit tests.
- [ ] Run integration tests.
- [ ] Run frontend tests.
- [ ] Run TypeScript checks.
- [ ] Run lint checks.
- [ ] Test authentication and authorization.
- [ ] Test complete match simulation.
- [ ] Test concurrent clients.
- [ ] Test reconnect and missed-event recovery.
- [ ] Test concurrent predictions.
- [x] Test chat moderation.
- [ ] Test AI failure handling.
- [ ] Review security vulnerabilities.

## Session 2 - Deployment

- [ ] Verify production environment configuration.
- [ ] Configure MongoDB Atlas access.
- [ ] Configure backend production CORS.
- [ ] Deploy backend to a WebSocket-compatible host.
- [ ] Configure backend environment variables.
- [ ] Deploy frontend to Vercel.
- [ ] Configure frontend environment variables.
- [ ] Verify deployed REST APIs.
- [ ] Verify deployed Socket.IO connection.
- [ ] Verify deployed AI integration.
- [ ] Test complete application in production.

## Session 3 - Documentation and Submission

- [ ] Write professional README.
- [ ] Add project overview.
- [ ] Add technology stack.
- [ ] Add architecture explanation.
- [ ] Add database design.
- [ ] Add API documentation.
- [ ] Add Socket.IO event documentation.
- [ ] Add installation instructions.
- [ ] Add environment variable examples.
- [ ] Add test instructions and results.
- [ ] Add deployment links.
- [ ] Add project screenshots.
- [ ] Document known limitations.
- [ ] Prepare demonstration video if required.
- [ ] Verify GitHub repository accessibility.
- [ ] Verify final submission links.
- [ ] Submit the project.

## Copilot Prompt

Act as a senior QA engineer, security reviewer and
DevOps engineer.

Audit the entire project against the original challenge
requirements.

Create a requirement-by-requirement completion report.

Identify and fix missing mandatory functionality and
critical bugs.

Run all available tests, lint checks, TypeScript checks
and production builds.

Prepare deployment configurations and documentation.

Do not claim that tests passed unless they were executed.

Do not expose credentials or deploy without my approval.

Report remaining limitations clearly.

## Expected Deliverable

A fully tested, deployed and documented application
ready for recruitment challenge submission.

## Git Commit

chore: finalize testing deployment and documentation

---

# 4. Daily Development Workflow

For every development task:

1. Read the relevant requirements.
2. Ask Copilot to inspect existing files.
3. Generate an implementation plan.
4. Review the plan.
5. Implement one feature.
6. Review generated code.
7. Run the application.
8. Test the feature.
9. Fix identified bugs.
10. Update roadmap progress.
11. Commit working code to GitHub.

# 5. Git Workflow

Main branch:

main

Development branch:

develop

Suggested feature branches:

feature/project-setup
feature/authentication
feature/match-engine
feature/realtime-dashboard
feature/predictions
feature/leaderboard
feature/fan-chat
feature/ai-integration
feature/deployment

Keep the workflow simple.

Do not merge broken code into the main branch.

# 6. Priority Management

## P0 - Mandatory

- Verified challenge requirements.
- Authentication and authorization.
- Cricket match engine.
- Live match updates.
- Event persistence.
- Reconnection and recovery.
- Predictions and leaderboard.
- M5 fan chat with AI moderation.
- Required AI features.

## P1 - High Priority

- Responsive design.
- Error handling.
- Security.
- Automated tests.
- Deployment.
- Documentation.

## P2 - Optional

- Advanced analytics.
- Redis.
- Docker.
- Push notifications.
- PWA.
- Voice interaction.
- Advanced animations.

Do not start P2 features until P0 requirements are complete.

# 7. Deadline Management

- Test each feature on the day it is implemented.
- Check deployment compatibility by Day 3.
- Aim for feature completion by the end of Day 5.
- Reserve Day 6 for critical fixes and submission.
- Reduce optional scope if development falls behind.
- Do not remove mandatory functionality to save time.
- Verify submission links before the actual deadline.

# 8. Daily Progress Report Template

Date:

Day:

## Completed Tasks

- Task 1
- Task 2

## Pending Tasks

- Task 1
- Task 2

## Concepts Learned

- Concept 1
- Concept 2

## Bugs and Solutions

- Bug:
- Root cause:
- Solution:

## Tests Executed

- Test:
- Result:

## Git Commit

Commit message:

## Blockers

- Blocker:

## Next Steps

- Next task:

# 9. Final Submission Checklist

- [ ] All mandatory requirements verified.
- [ ] All mandatory features implemented.
- [ ] Frontend production build successful.
- [ ] Backend production build successful.
- [ ] Relevant automated tests passing.
- [ ] Live match simulation working.
- [ ] Real-time updates working.
- [ ] Reconnection working.
- [ ] Predictions working.
- [ ] Leaderboard working.
- [x] M5 persistent, rate-limited and moderated fan chat.
- [ ] AI features working.
- [ ] Responsive design verified.
- [ ] Security reviewed.
- [ ] No secrets committed.
- [ ] README completed.
- [ ] GitHub repository accessible.
- [ ] Frontend deployed.
- [ ] Backend deployed.
- [ ] Production application tested.
- [ ] Demo video prepared if required.
- [ ] Submission completed.

# 10. Final Goal

Deliver a reliable, secure and professional AI-powered
real-time cricket match centre within six days.

Focus on correctness, real-time synchronization,
engineering quality and understanding the implementation.
