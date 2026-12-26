# Krikbuzz Live • Last five minutes

**Opening** — A simulated T20 runs continuously. Fans follow committed deliveries, predict overs and ask questions grounded in the same match. My role was **[one verified contribution]**. The hardest boundary I can show is **[one failure case]**.

| Trace | Recall |
|---|---|
| Delivery | DemoScheduler → prepareDelivery locks targets → draw → applyBallEvent → guarded match + event transaction → publish after commit. A wide advances sequence and runs, leaving legal balls unchanged. |
| Demo | Stable public alias, new physical match per cycle. Public cursor = offset + local sequence. Preserve history. Stop on inconsistent tail. |
| Native | /ws?matchId=demo&since=40 → buffer first → read through 43 → drain sorted pending → skip repeated 43 → send 44. Resume from last applied cursor. |
| React | Socket.IO rooms and shared subscription store. Check history gaps separately from scoreboard freshness. Clean up the last subscriber. |
| Picks | Conditional OPEN write using database time competes with closure before first attempt, including extras. Unique user + opportunity. |
| Grade | Six legal balls, include extras. 0–5 / 6–10 / 11+. Exact 10, adjacent 3, miss 0, incomplete void. Guard pending transition + unique reward in one transaction. |
| Rank | Aggregate separately, rank by points before paging. 1, 2, 2, 4. Demo competition isolates cycle and bucket. |
| AI | Commentary starts factual. Ask verifies choice and version. Chat screens before insert. Local 422 proves little about Gemini. Screening outage 503. |

**Saved evidence** — 266 + 109 + 1 = 376. Local 1,150 receipts including 30 replays, 6.89 ms max from commit. Hosted 50 × 8, one reconnect, no observed gaps. Clock uncertainty prevents hosted latency proof.

**Admit** — 2.5 s target, 9.499 s hosted creation gap. 116/116 sampled fallback. Causes unknown. One process. Proposed scaling uses fenced writer, durable relay and gateways. 100k × 1 KB / 2.5 s ≈ 40 MB/s before overhead.

**Answer rhythm** — Claim → source condition → failure → evidence. “Jo verify kiya hai wahi bolunga. Jo pending hai uska test bataunga.”
