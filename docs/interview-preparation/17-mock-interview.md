# Three mock interviews

[Study roadmap](00-study-roadmap.md) · [Source walkthrough](15-important-code-walkthrough.md)

Run without AI, search or autocomplete. Ask a friend to interrupt with “show me where” after each claim. Use a whiteboard and local disposable fixtures. For coding tasks, start with a failing test, make a small change, run the focused suite and explain the diff. No production activity is required.

## Round 1 · Fundamentals · 30 minutes

**Scenario** — The interviewer opens the demo for the first time. You have one minute to introduce it, twelve minutes for questions, twelve for the exercise and five for feedback.

1. Where do runs come from and what does Gemini contribute?
2. Why does selecting a match change the URL without a full reload?
3. Explain login to someone who only knows HTTP.
4. A guest requests fan history and a fan requests simulation. How should the responses differ?
5. When can the team earn a run without increasing the batter’s runs?
6. How does a fan know the score is current after reconnecting?
7. Why keep a match snapshot and individual events?
8. Give one documented limitation and explain how you would measure it.

**Live exercise** — In a practice copy, make the existing welcome greeting use the first nonempty name segment. Preserve full display names elsewhere, graceful handling of whitespace and the guest state. Demonstrate that changing accounts does not leave the previous greeting. Do not change the API.

<details><summary>Interviewer key and tests</summary>

1. Weighted delivery generator, deterministic scoring, optional language enrichment.
2. React Router updates location and mounts the matching component. Vercel returns the SPA shell on direct refresh.
3. Login verifies a bcrypt hash, returns an access JWT and safe user. The browser attaches a bearer credential.
4. Unauthenticated API access is 401. A verified fan failing the role requirement is 403. A React redirect is separate.
5. A wide increases team runs without legal progress. A bye also leaves batter runs unchanged.
6. Rejoin and reconcile authoritative state. Compare contiguous and score sequences. Connectivity alone is insufficient.
7. Snapshot for quick reads, events for replay and grading. Transactions protect consistency.
8. Choose the audit’s hosted gaps or all-fallback sample. Identify the missing measurement.

Exercise targets [HomePage](../../frontend/src/pages/HomePage.tsx) and [dashboard tests](../../frontend/src/pages/dashboard.test.tsx). Test leading spaces, one-word names, blank input, logout and restoration. Distinguish display preference from stored identity.
</details>

## Round 2 · Code and debugging · 50 minutes

**Scenario** — A fan sees the right score, a repeated commentary line and a pending pick. Do not assume a common cause. Spend 15 minutes tracing, 25 coding and 10 explaining results.

1. Draw local sequence, public stream sequence and match version on a rollover.
2. History ends at 42. A live 44 arrives first. What state is safe to show?
3. Can a replay frame and live frame represent one committed delivery with different text?
4. A score update arrives before the ball at the same position. Which reducer fields matter?
5. Why can closing a prediction with a timestamp check alone fail under concurrency?
6. One wide is followed by 0, 1, 1, 0, 2, 1. Grade each bucket.
7. The worker crashes after saving a prediction but before inserting the ledger. What should another reader see?
8. A valid AI line includes an invented distance. Which layer should reject it?

**Task A · 12 minutes** — Recreate bucket grading from scratch using the existing ordered bucket values. Validate both inputs. Cover all nine ordered pairs and totals 0, 5, 6, 10 and 11. Explain how to handle an unfinished over separately.

**Task B · 13 minutes** — Write a pure local helper that merges an already ordered history with a pending map up to a known head. Given last applied 40, history 41,42,43 and pending 45,43,44, emit 41 through 45 once. With 44 missing, stop before 45 and return the last safe cursor plus a gap indicator. Do not alter the production stream.

<details><summary>Interviewer key and tests</summary>

1. Public sequence = immutable offset + local position. Version is a separate state revision.
2. Preserve a known snapshot, flag missing history and request recovery. Do not manufacture 43.
3. Yes. Initial fallback can be replaced asynchronously. Deduplicate by delivery identity.
4. Inspect scoreSequence, lastContiguousSequence, seen kinds and matchVersion. See [reducer](../../frontend/src/utils/liveMatchReducer.ts).
5. A concurrent transaction can close a different document while the insert still succeeds. Both writers must contend on the window.
6. Six total runs. The middle bucket scores 10. Both neighbors score 3.
7. Uncommitted transaction changes are invisible. Retry from pending unless a commit actually succeeded. Verify by prediction ID.
8. Zod checks shape. The commentary grounding check verifies allowed facts and phrasing.

Task A reference [gradeBucket](../../backend/src/utils/over-bucket.ts). Check invalid input before comparing indexes, because two unknowns can both yield -1. Task B reference [recover and send](../../backend/src/sockets/native-stream.ts). Sort a pending set of size k in O(k log k), scan n history records in O(n) and skip positions at or below the cursor. Test an empty backlog, a duplicate at the boundary and an invalid sequence. Explain how a bounded buffer changes the memory argument.
</details>

## Round 3 · System design and ownership · 45 minutes

**Scenario** — A tournament expects 100,000 viewers, a provider outage and frequent gateway deployments. Spend 20 minutes drawing the design, 15 coding and 10 on ownership.

1. Estimate bandwidth for one 1 KB payload every 2.5 seconds per viewer. What is excluded?
2. Where would you partition connections? What stays single-writer?
3. An old lease owner wakes after takeover. Show the database guard that prevents a stale commit.
4. The outbox relay crashes after publishing. Explain the effect on scores, ledgers and notifications.
5. A region reconnects at once. How do you protect MongoDB?
6. Which fan features continue when Gemini is unavailable?
7. A judge asks if the hosted feed always meets one second. What evidence do you have?
8. Name an AI-assisted change and explain the human decision. Which line could you rewrite unaided?
9. What would you prioritize in the next month? State one measurable acceptance criterion.

**Live exercise** — Write an in-memory rolling limiter for a single fan allowing five attempts in ten seconds. Inject time. Test timestamps 0, 1, 2, 3, 4, 9999 and 10000 ms. Extend it to two fans. Explain what you would change for independent gateways.

<details><summary>Interviewer key and tests</summary>

1. Roughly 40 MB/s before TLS, protocol overhead, subscriptions and bursts.
2. Distributed gateways serve peers. One fenced writer per logical match owns scoring.
3. Store an increasing epoch on the protected resource and include the current epoch in the transactional write predicate. Renewal alone cannot fence an older process.
4. Expect duplicate messages. Deduplicate consumers by durable identity and preserve the ledger’s unique prediction key. The outbox is proposed.
5. Add staggered admission, recent immutable history segments and per-client backpressure. Track time to recover.
6. Scoring continues. Use factual commentary and stored-data answers. Fail closed for unscreened messages.
7. Quote the isolated test separately. Clock offset and creation timestamps prevent certification of the production one-way bound.
8. Require a concrete diff, contribution boundary and test. Avoid a scripted claim about intentions.
9. A credible criterion is a measured maximum gap under specified load with synchronized timestamps and explicit failure reporting.

Limiter reference [FanLimiter](../../backend/src/services/chat.service.ts). First five accepted, 9999 rejected, 10000 accepted because the timestamp at zero has expired. Check a different user has an independent allowance. Explain memory cleanup, atomic shared limits for multiple nodes and the difference between a rejected attempt and a successfully published message.
</details>

## Score yourself

Award 0 for missing, 1 for a partial explanation and 2 for independently demonstrating each row. Score each round separately out of ten.

| Criterion | Full credit |
|---|---|
| Accuracy | Can locate the code and identify its actual behavior |
| Reasoning | Explains an invariant and one alternative |
| Coding | Produces a small working change with a failure test |
| Debugging | Reproduces, isolates and verifies without exposing secrets |
| Ownership | Separates observed facts, future design and personal actions |

Target 8/10 in each round as a study goal. Repeat any missed explanation from scratch tomorrow. A fabricated production claim or unsafe database operation requires a retry regardless of score.
