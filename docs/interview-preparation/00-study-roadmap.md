# Krikbuzz Live · Seven-day interview preparation

**Goal** — Explain a delivery, recover a disconnected viewer, defend a prediction deadline and diagnose an AI fallback without autocomplete. Each module builds from a spoken answer to a code trace. The 161 primary questions are distinct from the follow-ups and the 50-question shortlist.

**Source baseline** — Git revision `074e059`. Source links are relative to this repository and use one-based line numbers. The [architecture](../../ARCHITECTURE.md), [README](../../README.md) and [latest recorded audit](../final-validation-report.md) are supporting evidence. The audit covers the earlier application revision `99ffb0c`. Revision 074e059 added audit documentation. No new production claims are implied.

## Library

1. [Project overview](01-project-overview.md)
2. [System architecture and design](02-system-architecture.md)
3. [React, TypeScript and Tailwind](03-frontend-react-typescript.md)
4. [Node.js and Express](04-backend-node-express.md)
5. [Authentication and security](05-authentication-security.md)
6. [MongoDB and database design](06-mongodb-database.md)
7. [Cricket simulation and scoring](07-cricket-simulation-engine.md)
8. [WebSocket and real-time recovery](08-websocket-realtime.md)
9. [Predictions and leaderboards](09-predictions-leaderboard.md)
10. [Gemini and generative AI](10-gemini-ai-integration.md)
11. [Testing and quality assurance](11-testing-quality-assurance.md)
12. [Deployment and DevOps](12-deployment-devops.md)
13. [Advanced system design](13-advanced-system-design.md)
14. [AI assistance and project ownership](14-ai-assisted-development.md)
15. [25 source files to master](15-important-code-walkthrough.md)
16. [Spoken introductions and STAR stories](16-project-introduction-scripts.md)
17. [Three mock interviews](17-mock-interview.md)
18. [Quick revision sheet](18-quick-revision-cheatsheet.md)
19. [Top 50 interview questions](19-top-50-interview-questions.md)

## Daily method

Spend 15 minutes recalling yesterday’s answer without notes, 35 minutes tracing the source, 30 minutes on the exercise and 15 minutes teaching it back. Record a one-minute answer. Mark claims **implemented**, **observed**, **proposed** or **personal confirmation needed**. For every follow-up, cover the answer first.

In the schedule, file numbers refer to [25 source files to master](15-important-code-walkthrough.md). Each file section links to the source and includes an exercise. Use local fixtures and a disposable practice branch. Never test a modification against the public deployment.

## Day 1 · Overview and architecture

- Study [Project overview](01-project-overview.md) and [System architecture and design](02-system-architecture.md). Practice 01.01, 01.03, 02.01, 02.04 and 02.05. Read files 1, 2, 11 and 12.
- Draw the system from memory. Mark the two transports, the only database commit in your delivery diagram and the asynchronous commentary update. Then add the separate preparation transaction.
- Exercise — In a test double, make persistence return null. Predict the number of publish calls before running your test.
- Quiz — Who creates the match? Who owns its score? What can a guest do?
- Check — The scheduler bootstraps the demo. Committed match and event data own the score. A guest can watch and ask questions but cannot submit a fan pick.
- Deliver the 30- and 60-second scripts in [Spoken introductions and STAR stories](16-project-introduction-scripts.md).

## Day 2 · Frontend and TypeScript

- Study [React, TypeScript and Tailwind](03-frontend-react-typescript.md), especially 03.02, 03.05, 03.08, 03.09 and 03.14. Read files 16–18 and [SocketProvider](../../frontend/src/context/SocketProvider.tsx).
- Draw provider → room subscription → snapshot → rendered score. Label where a cleanup prevents duplicate callbacks.
- Exercise — Write a test with two subscribers to one room. Unmount one, emit a score and prove the second still receives it. Repeat inside StrictMode.
- Quiz — Why is a shared socket insufficient on its own? What happens at 10 → 12? Which expiry clock wins?
- Check — Duplicate listeners remain possible. A sequence jump flags recovery. The earlier deadline wins.

## Day 3 · Backend, security and MongoDB

- Study [Node.js and Express](04-backend-node-express.md), [Authentication and security](05-authentication-security.md) and [MongoDB and database design](06-mongodb-database.md). Practice 04.01, 04.04, 05.05, 05.07, 06.03 and 06.10. Read files 1–5 and 19.
- Exercise — Add local API assertions for an extra role field, missing bearer token and forbidden admin action. Predict 400, 401 and 403 respectively.
- Quiz — Where does identity come from? What prevents duplicate answers? Why use a replica set?
- Check — Verified subject and database account. Unique user/opportunity pair. Multi-document transactions require suitable MongoDB topology.

## Day 4 · Cricket engine

- Study [Cricket simulation and scoring](07-cricket-simulation-engine.md) and files 6–12. Practice 07.04, 07.08–07.12 and 07.14–07.16.
- Exercise — Start at five legal balls. Feed a wide, a no-ball and a legal single. Track sequence, runs, strike and bowler. Assert three new events, three team runs and one legal ball with these simple extras.
- Quiz — Can a match finish on a wide? Does a run-out credit the bowler? What public number follows offset 500 and local 210?
- Check — Yes, no and 711. Explain why strike can change twice on a final single.

## Day 5 · Realtime, picks and ranks

- Study [WebSocket and real-time recovery](08-websocket-realtime.md) and [Predictions and leaderboards](09-predictions-leaderboard.md). Read files 13–22. Practice 08.07–08.13, 09.04, 09.06, 09.11 and 09.13.
- Exercise — Replay 41–43 with 43 and 44 in pending. Add a duplicate request test and a leaderboard tie across two pages.
- Quiz — Which cursor should reconnect use? When does the over lock? How many points does 11+ receive for eight runs?
- Check — Last successfully applied sequence. Before the first attempt. Three points and an adjacent grade.

## Day 6 · AI, testing, security and deployment

- Study [Gemini and generative AI](10-gemini-ai-integration.md), [Testing and quality assurance](11-testing-quality-assurance.md), [Deployment and DevOps](12-deployment-devops.md) and revisit 05.09–05.10. Read files 23–25 and [the native load fixture](../../backend/load/native.load.test.ts).
- Exercise — Mock malformed provider JSON, a timeout and a rejected moderation verdict. Verify the commentary, Ask and chat policies separately. Record which checks need a real provider.
- Quiz — Does HTTP 422 prove Gemini ran? Does 200 health prove the simulator is moving? Did the hosted sample establish the latency target?
- Check — No to all three. Explain the local filter, cursor-age check and missing clock synchronization.

## Day 7 · Design, ownership and mock interview

- Study [Advanced system design](13-advanced-system-design.md) and [AI assistance and project ownership](14-ai-assisted-development.md). Review files 6, 10, 13, 19, 22 and 23. Practice 13.01, 13.03–13.05, 14.01 and 14.05.
- Complete all rounds in [Three mock interviews](17-mock-interview.md). Solve the coding tasks before checking the expected properties. Finish with [Quick revision sheet](18-quick-revision-cheatsheet.md) and mark weak items in [Top 50 interview questions](19-top-50-interview-questions.md).
- Exercise — Draw a fenced takeover, then show a stale worker trying to save after its lease expired.
- Quiz — Which system supplies replay after scaling? Who checks the fencing token? What did you personally verify?
- Check — Durable ordered history. Every protected write must check current ownership. The third answer requires your actual evidence.

## Safe local checks

Read the [isolated setup](../../README.md#isolated-test-setup) before running database tests. Both npm packages use their own lockfiles. Install with `npm ci` in each root when needed. Backend Vitest and the load fixture must use a separate disposable replica set and named test database. The fixture drops its temporary database. Never paste secret values into interview notes.

| Working directory | Commands |
|---|---|
| frontend | `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` |
| backend | `npm run typecheck`, `npm run build`, then on isolated fixtures `npm test` and separately `npm run test:ws-load` |
| frontend, standalone config check | `npx --no-install tsc --strict --noEmit --skipLibCheck --module esnext --moduleResolution bundler --target es2022 vite.config.ts` |

There is no backend lint script. Do not add focused subset counts to the full suite total.
