# Krikbuzz Live | India AI Open validation

## Submission audit · 26 December 2026

**Verdict — HOLD for mandatory production checks.** The deployed app is
demonstrable and the isolated suites passed. Production delivery cadence
missed the stated target. Hosted AI coverage, the latency bound and formal
eligibility remain unverified. No submission was made.

Targets were the [Vercel frontend](https://krikbuzz-live-kappa-snowy.vercel.app/),
[Railway API](https://krikbuzzlive-production-1e9cdee5.up.railway.app/api/health)
and [GitHub repository](https://github.com/ashu-coder9540/Krikbuzz_Live).
Public main and the local checkout both reported `99ffb0c` before documentation
edits. The deployed commit was not independently identified.

| Requirement | Status | Evidence | Remaining issue and next check |
| --- | --- | --- | --- |
| Repository visibility | PASS | Unauthenticated GitHub API returned public, created 2026-12-21 08:00:57 UTC (13:30:57 IST). | Retain organizer evidence for eligibility. |
| Unlock date, tool names and bonus eligibility | NOT TESTED | The supplied contract list and repository requirements were available. The original organizer brief and release timestamp were absent. | Obtain the original brief. Compare its unlock time, exact payload requirements and named tools. Ask uses internal intent matching and verified facts, with no named Gemini function tools. |
| Credential hygiene | PASS | Pattern scan of tracked files and all reachable blobs and commits across 39 commits in a non-shallow checkout. Matches were test values or documentation placeholders. Both .env files ignored, example secrets blank. Frontend uses two public URL variables. Deployed main bundle referenced Railway and showed no tested secret patterns. | Heuristic scan excludes unreachable objects and external logs. Rotate and revoke immediately if a real secret is later found. No history rewrite performed. |
| M1 Auth and RBAC | PASS | One new production fan signed up and logged in. Simulation denied with 403. Admin success and guest denial covered locally. | Keep production admin credentials private. |
| M2 Persistence and rollover | PASS | Live match and advancing cursors, ordered REST replay, two cycle IDs observed. Local restart and rollover tests passed. | Monitor storage and single scheduler ownership. |
| M2 Three-second cadence | FAIL | Stored creation timestamps for 7258–7373 included multiple gaps over 3 s within one cycle. The gap ending at 7268 was 9,499 ms. | Correlate tick duration, CPU, deployment restarts, Atlas region, transaction latency and retries. Repeat under stable load. Creation times approximate delivery timing. |
| M3 Replay and fan-out | PASS | 50 native clients, 400 frames, one reconnect, zero observed gaps, duplicates or socket errors. Guest Socket.IO room join succeeded and 13 match events arrived. | Repeat across a reconnect storm in staging. |
| M3 Every live ball within 1 s | PARTIAL | Local maximum 6.89 ms from commit. Hosted frame timestamps use event creation time. Client clock offset estimates were roughly 6–7 s against database time. | Measure immediately after commit and at receipt with synchronized clocks. Do not infer one-way latency from viewer arrival spread. |
| M4 Over picks | PASS | One accepted pick, duplicate 409, correct grade, 10 points, rank 1 for that physical match and rank 2 globally when checked. | Ranks change. Local tests cover all nine combinations, illegal first delivery and concurrency. |
| M5 Chat | PARTIAL | Hosted history 200 and markup rejected with 422 before Gemini. Local mocked tests exercise approval, abuse rejection, outage and 429. | Verify one consenting public post and AI rejection with a test fan. No public chat was published by this audit. |
| M6(a) Commentary | PARTIAL | All 116 hosted records 7258–7373 had source fallback, including older records rechecked after the batch interval. | Check Railway AI enable flag, model access, quota, safe error categories, pending age and validation rejects. Verify fresh AI lines after processing. Cause undetermined. |
| M6(b) Ask | PASS | Hosted score question returned a numeric answer. Weather question returned the exact stored-data refusal. Local tests verify facts and cache freshness. | The response alone cannot establish Gemini use or independently reconcile the exact live score. |
| M7 UI and availability | PARTIAL | Guest HTML and bundle fetched. Hosted HTTPS CORS origin matched and prediction preflight returned 204. Local UI tests cover loading, retries, empty states, mobile menu and login. | No browser available for this audit. Repeat hosted mobile rendering, live scoreboard, keyboard and screen reader checks. Prior local widths below. |
| G2 optional highlights | PARTIAL | Completed-innings route, scorecard facts and fallback tests exist. | Verify live provider result on a completed innings. |

### Contract checks

Paths below are relative to the Railway origin. For match routes, `:id` was
`demo` unless otherwise noted. Status codes combine hosted checks above and
local route tests. Where no official response was supplied, these are observed
implementation shapes. The [API guide](api.md) describes additional fields.

| Method and path | Access and input | Success and notable errors |
| --- | --- | --- |
| GET /api/health | Public | 200 `{"status":"ok"}` |
| POST /api/auth/signup | Public, `{email,password,name}` | 201 `{token,user}`, role user |
| POST /api/auth/login | Public, `{email,password}` | 200 `{token,user}`. User has id, name, email, role, createdAt, updatedAt |
| GET /api/matches | Public | 200 `{success,message,data:{items,pagination}}` |
| GET /api/matches/:id/balls?since=seq | Public, nonnegative integer exclusive cursor | 200 `{balls:[...]}`, invalid cursor 400. First probe returned 20 ordered balls through 7330 |
| WS /ws?matchId=id&since=seq | Public WSS, approved browser origin | Upgrade, then `{type:"ball",seq,...}` with increasing integer sequence. Resume after last applied seq |
| POST /api/matches/:id/predictions | Fan bearer, `{innings,over,bucket}`, 1-based, 0-5 / 6-10 / 11+ | 201 `{success,message,data:{prediction}}`. Invalid 400, duplicate or locked 409. Exact/adjacent/other awards 10/3/0 |
| GET /api/matches/:id/leaderboard | Public, page and limit | 200 `{success,message,data:{items,totalParticipants,pagination}}`. Competition scope |
| POST /api/matches/:id/chat | Fan bearer, `{text}` | 201 `{message}`, blocked 422, rate limit 429, moderation unavailable 503 |
| POST /api/matches/:id/ask | Public, `{question}` | 200 `{answer}`, including unsupported question refusal |
| POST /api/matches/:id/simulate | Admin bearer, no body required for demo | Demo 200 `{matchId,cycleId,status,automatic}` locally. Guest 401, fan 403. No production admin action |

### Test scope and side effects

- Backend `npm test` passed 266 tests in 14 files on a new loopback replica
  set. Frontend `npm test` passed 109 in four files. Both typechecks and
  production builds completed. Frontend lint completed without diagnostics.
  Backend has no lint script. No failures or skips in 376 tests including load.
- Backend `npm run test:ws-load` passed locally. It starts its own server,
  simulates deliveries, mocks AI and drops its own temporary database.
  It must never target the deployed database. All 1,150 frames arrived with
  30 replays, zero duplicates or misses, max simulator-to-viewer 50.74 ms
  and max gap 2,520.14 ms.
- A separate read-only WSS probe staggered 50 connections over 2.5 seconds,
  starting after 7328 with head 7330. Each saw 7329–7336. One viewer
  disconnected for about 3.2 seconds and resumed from its own cursor.
  The probe ran about 16 seconds. It did not drive the production simulator.
- The production signup created one ordinary test account, Submission QA,
  and one over prediction with its resulting ledger entry. Credentials were
  ephemeral. No cleanup, deletion, credential edits or deployment performed.

## Earlier local validation record

The following sections preserve the previous local baseline and its manual
checks. The hosted findings above take precedence for submission decisions.

## Architecture and setup

React, Vite and Tailwind use REST and a shared authenticated Socket.IO
connection. Express serves the native /ws stream on the same HTTP server.
The custom T20 engine commits Match, BallEvent and opportunity changes in
MongoDB transactions. A post-commit publisher signals settlement and
commentary workers and broadcasts deliveries. Gemini has no scoring,
ranking, query execution or database write privileges.

1. Install Node 22+ and provide a transaction-capable MongoDB replica set.
   Run `npm ci` separately in backend and frontend. Use existing .env files
   or copy the examples only when missing. Supply MONGODB_URI and a strong
   JWT_SECRET (at least 32 characters). Set CLIENT_URL to the frontend
   origin. Use the [AI setup](ai-integration-design.md) for the backend
   key, model, enable flag, timeout, concurrency and batch interval.
   Configure VITE_API_URL and optional VITE_SOCKET_URL in the frontend.
2. Run `npm run dev` in backend and frontend in separate terminals.
   The simulator bootstraps or recovers demo. Open
   [Watch Live](http://localhost:5173/matches/demo). No manual match
   creation is required. Keep only one simulator process.
3. For QA only, use a separate named MONGODB_TEST_URI on an isolated
   replica set. Set NODE_ENV=test before `npm run seed:cricket` in that
   test shell. Never seed an existing development or production database.

## Local evidence

| Check | Outcome |
| --- | --- |
| backend npm test | 266 passed across 14 files, 0 failed, 0 skipped |
| backend npm run test:ws-load | 1 passed separately, 0 failed, 0 skipped |
| frontend npm test | 103 passed across 4 files, 0 failed, 0 skipped |
| Both packages | npm run typecheck and npm run build passed |
| ESLint | frontend npm run lint passed. Backend has no lint script. Changed TS files passed using the frontend ESLint configuration |
| Browser | Headless Chrome verified Watch Live, keyboard chat-to-Ask tab change, stored-data answer with AI disabled, zero uncaught runtime exceptions |
| Widths | 375, 390, 768, 1024 and 1440 px. No document overflow on Live, Chat, Ask, Commentary, Scorecard and Rankings |
| API clients | Both new nine-request folders returned 201, 201, 422, 200, 200, 200, 401, 403, 200 through Supertest with mocked provider HTTP responses. Desktop import was not exercised |

The load test lives outside the main TypeScript include. Its separate check
used `npx --no-install tsc --ignoreConfig --noEmit --module NodeNext --target ES2022 --strict --noUncheckedIndexedAccess --skipLibCheck --types node load/native.load.test.ts`.
Changed-file lint from backend used `../frontend/node_modules/.bin/eslint --config ../frontend/eslint.config.js`
with changed and newly created TypeScript paths under src and load.

### Earlier local native load test

[Harness](../backend/load/native.load.test.ts) ran separately with 50
loopback clients, a 2500 ms scheduler, commentary processing and simulated
timeout and rate-limit responses. Ten viewers disconnected after ball 3
and resumed from their individual cursors after ball 6. Every viewer
received sequences 1-23 in order. Twenty live deliveries reached all 50
viewers. The other three reached 40 live viewers and were replayed to ten.

- Expected 1150, received 1150, including 1120 live frames and 30 replayed.
- No missing, duplicate or out-of-order frames. Zero failed assertions.
- Maximum observed commit gap 2525.33 ms. 20 mocked AI deliveries and
  3 factual fallbacks. This does not estimate real provider coverage.

| Live frames only, milliseconds | Mean | Median | P95 | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Post-commit publisher to receipt | 5.06 | 4.92 | 9.32 | 11.20 |
| Simulator entry to receipt | 48.14 | 51.96 | 57.46 | 76.91 |

Replay correctness was verified separately from live latency. The same
process measured receipt on a monotonic clock. Replay latency, long-term
memory stability and hosted latency were not measured.

### Gemini evidence

Unit tests mock the SDK and engagement tests stub generation. They cover
timeouts, quota failure, malformed data, injection refusal, fabricated
scores, single-line validation, pending work, moderation failure and
cross-cycle isolation. Two live three-ball samples used synthetic persisted
deliveries. Both produced 3/3 accepted lines, including the final validation
schema. The live score path returned India 2/0 in 0.2 overs. One safe
Hinglish example was allowed. One threat raised 422. This exercised the
service directly. Automated REST tests separately verified HTTP responses.
The optional summary used mocked model selection and factual fallback tests.
Actual account limits, 24-hour AI coverage and moderation accuracy across
languages remain unverified. Gemini availability can change.

## Earlier local contract matrix

[REST payloads](api.md), [WebSocket contracts](socket-api.md),
[prediction rules](prediction-system-design.md) and
[manual client requests](thunder-client/README.md) are the integration references.
Paths below are relative to backend/src unless stated otherwise.

| Requirement | Local status | Supporting tests and behavior |
| --- | --- | --- |
| M1 Auth and roles | PASS | routes/engagement.test.ts, serves exact health, signup and login contracts and enforces demo simulation RBAC. GET /api/health returns status ok. POST /api/auth/signup and login return token and user. Bearer fan and admin controls tested |
| M2 Live feed | PASS | simulator/demo-scheduler.test.ts, streams committed legal and illegal deliveries through rollover, stop and restart. GET /api/matches exposes demo. routes/match-api.test.ts completes deterministic two-innings scoring |
| M3 Realtime | PASS | simulator/demo-scheduler.test.ts, replays through a fixed cursor, buffers racing commits, deduplicates and resumes live. GET /api/matches/demo/balls?since=1 matches native /ws frames. Load evidence above |
| M4 Predictions | PASS | routes/prediction-api.test.ts, enforces strict M4 fields, roles, one-based targets and concurrent uniqueness. utils/over-bucket.test.ts covers all nine combinations. POST /api/matches/demo/predictions locks before first attempt, GET /api/matches/demo/leaderboard sums cycle-specific bucket awards |
| M5 Fan chat | PASS | routes/engagement.test.ts, persists safe chat and broadcasts only approved messages to subscribers, fails closed on outage, isolates archived chat. GET and POST /api/matches/demo/chat use bounded pages, 422 and concurrent 429 checks |
| M6(a) Commentary | PASS | routes/engagement.test.ts, patches each verified line once, rejects invented details and recovers pending rows. Real provider samples above. frontend/src/pages/fan.test.tsx patches an existing row |
| M6(b) Ask | PASS | routes/engagement.test.ts, grounds answers in one scorecard, refuses injection, answers chase and bowling questions, checks freshness. POST /api/matches/demo/ask returns only answer |
| M7 Product quality | PARTIAL | frontend/src/pages/fan.test.tsx, reports.test.tsx and hooks/useLiveMatch.test.tsx plus Chrome widths and keyboard checks passed. Full screen-reader, physical-device and contrast audits remain open |

## Security and reliability review

User passwords are hashed and excluded from normal reads. JWT verification,
expiry and database-backed roles protect administration. Signup cannot
select an admin role. Chat identity comes from the verified user. Strict
request schemas reject operator objects, extra identity and award fields.
The rolling chat limit is global per fan within one process. Moderation
approval precedes persistence and broadcast. React renders messages as
text. Ask uses allowlisted intents and verified facts. No general-purpose
AI route exists. Origin checks remain enabled and native subscriptions
are read-only. Neither environment file is tracked. A repository-history
secret audit and external penetration test were not performed.

Score settlement uses conditional updates and unique ledger keys. Prediction
buckets 0-5, 6-10 and 11+ earn 10 for exact, 3 for adjacent and 0 otherwise.
Six legal balls finish an over including extras. Incomplete overs are void.
The match leaderboard excludes optional prediction points. AI processing
does not run inside scoring transactions. A terminated worker may repeat a
provider request after lease expiry, but the conditional write prevents a
second final update. Slow clients retry using their last applied cursor.

## Walkthrough and release checklist

**How does reconnect work?** Register before reading the durable high-water
sequence, queue new commits, read indexed batches of 128 through that
cursor, then drain the sorted queue with deduplication. A gap closes the
connection for recovery. The demo offset carries seq across physical matches.

**How are invented statistics prevented?** The engine owns the numbers.
The assistant accepts only supported intents, computes facts on a versioned
scorecard and discards unverified output. Commentary checks the ball ID,
outcome label and runs against a restricted grammar. Unsupported questions
are refused. Public answers can fall back to stored facts without Gemini.

**What breaks first at 100000 fans?** A single node reaches connection,
bandwidth and fan-out limits. Reconnect spikes pressure MongoDB and chat
can exhaust moderation quota. Before scaling, plan distributed simulator
ownership, Redis pub/sub and shared throttles, horizontal WebSocket nodes,
load balancer upgrade routing and Socket.IO polling affinity, indexed read
replicas with cursor consistency, and separate quota-aware AI workers.
These distributed features are future work.

- [x] Isolated local regressions, real AI samples, 50-client run and builds.
- [ ] On staging verify HTTPS/WSS, proxy timeouts, allowed origins, secret
  injection, database indexes and transaction support, single simulator
  ownership, storage growth and graceful process restart.
- [ ] Watch demo, pick one upcoming over, wait for six legal balls and check
  history and ranking. Disable networking and reconnect across a cycle.
- [ ] Verify two real fan accounts, blocked chat, history pagination, quota
  exhaustion, screen readers and the deployment network before public release.
- [ ] Recheck the hosted blockers above and submit only after owner approval.
