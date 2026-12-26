# Ten-minute revision sheet

[Study plan](00-study-roadmap.md) · [Top 50](19-top-50-interview-questions.md) · [Code tour](15-important-code-walkthrough.md)

## Minutes 0–2 · Draw it

React on Vercel → Express on Railway → MongoDB replica set. Browser REST uses the API URL ending in /api. Socket.IO uses the origin. Native clients use /ws. The provider key stays on the backend.

DemoScheduler → prepareDelivery → generateBallEvent → applyBallEvent inside persistence → conditional Match update plus BallEvent insert → commit → publisher → Socket.IO and native viewers. Workers reconcile settlement and commentary separately.

**Say aloud** — “The transaction establishes the score. A socket tells viewers about it. The database can repair missed messages.”

## Minutes 2–4 · Do the arithmetic

| Prompt | Answer |
|---|---|
| 35 legal balls | 5.5 overs. Divide by six for rate calculations, use quotient and remainder for display. |
| Wide at 5.5 | +1 team, +1 charged to bowler, next event sequence, still 5.5. |
| Last legal ball is a single | Change ends twice if both batters remain active. |
| Run-out | Team wicket, no bowler wicket credit. |
| Offset 500 and local position 40 | Public sequence 540. Match version may differ. |
| Over 9, first innings | API over 9, internal index 8. Lock before the first attempt. |
| 0–5 / 6–10 / 11+ | Scores 10 exact, 3 adjacent, 0 distant. API strings use ASCII hyphens. |
| 1 exact + 1 adjacent + 1 void | 13 over points. Exact accuracy 50%. |
| Totals 30,20,20,10 | Ranks 1,2,2,4. Sort ties for display after ranking. |

## Minutes 4–6 · Defend invariants

- Match ID + sequence protects a physical delivery. Partial stream uniqueness protects the demo cursor.
- User + opportunity prevents a duplicate answer. Prediction ID prevents a second ledger entry. Zero grades can have ledger rows.
- A conditional admission write uses database time and conflicts with locking. The countdown is advisory.
- Native recovery registers a pending buffer, captures head, replays ascending history and drains without awaiting. A client uses the last applied sequence after reconnect.
- React tracks score and contiguous history separately. A shared socket does not eliminate the need for listener cleanup.
- Schedule the next tick after the current tick. One running flag protects a single process only.

## Minutes 6–8 · Triage

| Symptom | First check | Next discriminator |
|---|---|---|
| 200 health, frozen match | Compare cursor twice | Check scheduler logs, Atlas latency and version conflicts |
| HTTP works, room fails | Compare browser Origin and allowed list | Check handshake token, transport and room acknowledgment |
| Repeated row | Compare ID and sequence | Is this an enrichment patch or another listener? |
| 409 pick | Inspect cycle, target and existing pick | Compare first attempt and server clock |
| Pending pick | Count legal balls in committed range | Inspect lock, evidence continuity and next retry |
| AI always fallback | Check enablement and pending age | Separate provider errors from a rejected output |
| 422 chat | Check local validation | Provider involvement is unproven by status alone |
| 503 moderation | Keep the message unpublished | Verify provider capacity and error category |
| Refresh gives 404 | Check Vercel rewrite | Verify asset loading and client route |
| TS2580 in config | Check the config separately | Vite loadEnv replaced direct process access |

## Minutes 8–10 · Evidence and honesty

From the [26 December 2026 audit](../final-validation-report.md), 376 local passes include one separate load test. Local 50 × 23 = 1,150 deliveries. Hosted 50 × 8 = 400 frames. No observed loss in those samples. Hosted latency remained unverified. Recorded gaps reached 9,499 ms and 116 sampled rows showed fallback. Do not present these observations as a current live measurement.

**Current** — In-process publication, database recovery, one simulator, bounded queues, verified facts and strict moderation.

**Proposed** — Fenced ownership, transactional outbox, distributed room routing, shared rate limits and materialized rankings.

**Personal** — Name your own decision, the generated suggestion you checked, the exact test and one unresolved risk. If you cannot reproduce a change, say what you reviewed and explain how you would test it.
