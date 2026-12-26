# Krikbuzz Live | India AI Open validation

Local release candidate, 26 December 2026. No deployment or submission
performed. PASS denotes evidence within the tested environment, not a
competition score. See [roadmap](roadmap.md) for the progress checklist.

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

### Final native load test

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

## Contract and compliance matrix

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
- [ ] Deploy and submit only after explicit authorization.
