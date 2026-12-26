# Spoken project introductions

[Study plan](00-study-roadmap.md) · [Mock interview](17-mock-interview.md)

Use these as scripts for describing the system. Add a sentence about work you personally performed only after confirming it. Times are approximate at a conversational pace. Speak aloud and trim to your pace.

## 30 seconds · Elevator pitch

Krikbuzz Live is a real-time cricket match centre built for India AI Open. A custom simulator runs a continuous T20. Fans can predict the next over and ask questions about the score. My favorite design detail is that each delivery is saved before it’s broadcast. That lets a returning viewer catch up and gives the prediction engine an auditable result.

## 60 seconds · Recruiter introduction

Imagine joining a cricket match halfway through an over. You want to know the score, what you missed and whether you can still make a prediction. Krikbuzz Live brings those three things together.

The frontend uses React and TypeScript. A Node and Express backend runs a custom cricket simulator and stores each delivery in MongoDB. Fans can follow a public match or sign in to predict a runs range for the next over. Once six legal balls are complete, the backend grades each entry and updates the leaderboard.

Gemini helps with commentary, grounded match questions and chat moderation. The score itself comes from the cricket engine. The dashboard can recover from missed messages, and there’s also a native WebSocket stream for lightweight clients. The project is deployed, and the areas I’d focus on next are consistent hosted delivery timing and measuring how often AI enrichment succeeds.

## Two minutes · Technical introduction

Krikbuzz Live is a cricket application with a continuously running simulated T20. It combines a live scoreboard, predictions and AI-assisted match features. What makes it interesting from an engineering perspective is that several users can see the same ball at different times.

Take a fan predicting six to ten runs in the next over. The browser shows what’s available, but admission is decided on the server. The prediction transaction conditionally updates an open opportunity. The simulator closes that same record before generating the first delivery. That matters because even a wide starts the over for prediction purposes.

The simulator produces a typed event. The scoring engine updates the match snapshot, and MongoDB commits the delivery and match changes together. A unique match and sequence pair prevents two records occupying the same position. After commit, Socket.IO updates the React dashboard. A separate native WebSocket endpoint supports ordered replay for viewers returning with an earlier cursor.

When six legal deliveries are complete, a worker reconstructs the over total including extras. An exact pick earns ten virtual points, an adjacent pick earns three and a miss earns zero. Grading and ledger insertion commit together.

AI enrichment runs separately. The app can display factual commentary while waiting for Gemini. If moderation is unavailable, a chat message stays unpublished.

One important lesson from validation is that correctness and speed need separate evidence. Fifty hosted viewers received ordered frames in a bounded test. The hosted latency guarantee still needs synchronized measurement, and some stored delivery gaps exceeded the target.

## Five minutes · Whiteboard walkthrough

### 0:00–1:00 · Product and boundaries

I’ll draw the system around a single delivery because almost every feature depends on it. On the left is a React application served by Vercel. On the right is a Node backend on Railway with MongoDB Atlas for durable state. The backend hosts Express, Socket.IO and a native WebSocket handler on one HTTP server. Gemini sits outside that process and receives requests from backend services.

A guest can watch the demo without credentials. A fan can sign up and receive a signed access token. Protected requests verify it and load the account. The server checks roles for simulation controls. For Socket.IO, the server also decides which private user room a verified connection belongs to. A guest can follow public scores but cannot choose a private room.

### 1:00–2:00 · One delivery

The public match identifier is demo. Internally each T20 cycle has its own match document. The scheduler recovers the latest cycle at startup and attempts a delivery approximately every two and a half seconds. It schedules the next tick after the current one finishes so they don’t overlap within a process.

Suppose the innings is at five overs and five balls. A wide adds a run and advances the stored event sequence, but the legal count stays at thirty-five. A single on the next attempt takes the innings to six completed overs. That distinction is why a delivery label is unsuitable as our primary event identity.

The engine works on a copy of the match state. Persistence checks that the version and previous sequence still agree. The updated score and new delivery are committed in one transaction. Only a committed result reaches the publisher.

### 2:00–3:00 · Delivery and recovery

There are two ways to consume updates. React uses a shared Socket.IO connection. Components subscribe to match state through a room service and a React external-store hook. The reducer tracks both the latest score position and the last contiguous delivery. A score can be current even if a commentary row is missing.

For a native viewer, imagine the last applied sequence was forty. The backend registers a buffer and reads the committed head, say forty-three. It streams forty-one through forty-three in order. If forty-four arrives during that read, it waits in the buffer. The server drains the buffer in sequence and ignores positions already delivered.

If a client falls too far behind, the server bounds memory and can close that connection. The viewer can resume from its last applied sequence. After rollover, an offset preserves continuous public numbering.

### 3:00–4:00 · Predictions and points

Now take the upcoming over. Fans choose zero to five, six to ten, or eleven and above. The first attempt locks the target before the random draw. A server-side write to the opportunity coordinates with competing submissions. A unique user and opportunity index prevents duplicate picks from two devices.

Say the over contains a wide followed by legal deliveries worth one, zero, four, zero, two and zero. That is eight runs from seven events. The middle range earns ten points and either neighbor earns three.

The worker checks committed evidence, grades a pending prediction and inserts a ledger row inside one transaction. Retrying the event cannot award the same prediction twice. The leaderboard groups statistics and points separately and ranks before pagination. That avoids multiplying points and keeps ties consistent across pages.

### 4:00–5:00 · AI and operating limits

The commentary worker starts with stored delivery facts and asks Gemini for constrained wording in batches. It validates the output before replacing the factual line. Ask the Match chooses a supported intent and computes verified facts from the scorecard. If the match changes while waiting, the service can recompute the answer. Chat has a stricter policy because an unreviewed message could harm other fans.

I would finish with the evidence. The local load test delivered all eleven hundred and fifty expected frames. A separate hosted sample also showed ordered delivery, but the production audit found long gaps between some events and a sample containing only fallback commentary. I’d instrument the scheduler, database and provider separately before changing the architecture. At larger scale I’d separate socket gateways from the simulator and enforce one fenced writer per match.

## Résumé and follow-up

**Krikbuzz Live — India AI Open** · React, TypeScript, Node.js, MongoDB, Socket.IO, WebSocket, Gemini · [Live demo](https://krikbuzz-live-kappa-snowy.vercel.app/matches/demo)

- Real-time T20 simulation with persisted delivery sequences, reconnect recovery and cycle-specific fan predictions.
- Transactional prediction grading, ledger-based competition rankings and grounded match answers.
- Isolated load fixture delivered 1,150 expected frames across 50 viewers with zero missing or duplicate frames in the recorded run.

Use first-person action verbs only for work you can substantiate. When asked about the metric, identify the fixture, number of viewers, sample length and environment.

## STAR practice · Replace the action with your personal contribution

### A. Recovering missed balls · Git 164180c

- **Situation** — A client joining during a live delivery can miss or repeat the transition between database history and new traffic.
- **Task** — Preserve a contiguous client sequence while the simulator keeps running.
- **Action to personalize** — The implementation captures a committed upper bound, buffers new frames and drains in order. Describe whether you designed, reviewed, reproduced or tested this behavior. Draw 40 → 43 → 44.
- **Result** — The later isolated fixture recorded 30 replayed frames with no missing or duplicate deliveries overall. Separate this from the hosted timing target.
- **Probe** — What prevents double delivery? The send path drops positions already covered by the peer cursor.

### B. Fair prediction admission · Git 2dc1122

- **Situation** — Two browser tabs can submit simultaneously while a new over starts.
- **Task** — Enforce one answer per fan and reject late requests even on an illegal delivery.
- **Action to personalize** — Explain the conditional opportunity write, unique prediction index and pre-draw closure. Identify the test you personally ran or reviewed.
- **Result** — The integration test expects one 201 and one 409. The hosted audit also recorded a duplicate conflict and one settled ten-point pick.
- **Probe** — Why are two protections necessary? Uniqueness handles repeated answers. The shared write coordinates with time and closure.

### C. Vite typing defect · Git 6d6f035

- **Situation** — The configuration referenced process even though the frontend had no Node type declarations.
- **Task** — Fix the standalone TypeScript error without weakening the production URL check.
- **Action to personalize** — The assisted investigation compiled the configuration explicitly and replaced process reads with Vite loadEnv. Describe what you requested and which results you verified yourself.
- **Result** — Standalone type checking, frontend checks and a production-style build passed. A local HTTP URL was rejected under Vercel validation.
- **Probe** — Why did the regular check miss it? The frontend tsconfig includes src, while the config lives in the package root.

### D. Honest production incident answer · Investigation open

- **Situation** — The hosted audit observed a 9,499 ms timestamp gap despite much smaller local gaps.
- **Task** — Separate simulator cadence, database creation time and transport latency.
- **Action to personalize** — Identify observations you independently checked. Proposed next work is to record stage durations with a monotonic clock and correlate commit IDs with synchronized receipts.
- **Result** — The discrepancy was documented. A root cause and a production fix were not established. This is an investigation story, not a resolved incident.
