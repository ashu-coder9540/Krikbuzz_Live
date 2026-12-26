# Technical challenges and honest ownership

Use [Q02, Q03, Q09, Q10, Q22, Q24 and Q26](01-top-30-questions.md) for the spoken answers. The evaluator can interrupt at any claim. Be ready to replace an adjective like “reliable” with a failure case and an observable result.

## Separate four kinds of evidence

| Evidence | Safe statement | Boundary |
|---|---|---|
| [README usage log](../../README.md) | Codex assisted navigation, branding, Vite debugging, deployment checks, documentation and the audit. | A recorded check does not establish who ran it or who understood the patch. |
| Earlier README | Copilot is credited for planning, generation, debugging, documentation and test drafting. | Confirm sessions from your records before giving a personal example. |
| Runtime code | Gemini helps produce language and moderation decisions. Stored cricket state supplies the facts. | Gemini use inside the product says nothing about authorship. |
| Git diffs | A change entered this repository in a particular revision. | Commit identity alone cannot split the work between human and assistant. |

**Prepare an honest 45-second answer.** “I asked for [actual requirement]. The assistant proposed [specific change]. I personally [action you remember]. I checked [file or behavior] using [evidence]. I would change [specific weakness] because [failure case].” If a check was performed by an agent, say so. If you only studied the code later, demonstrate your current understanding and say when you learned it.

**Hinglish** — “Maine requirement di”, “tool ne patch likha”, “maine khud verify kiya” aur “report mein result dekha” alag claims hain. Jo hua tha wahi bolo.

## Reconstruct decisions from history

Use `git show --stat <hash>` to locate changes, then restrict the diff to one source file. Never put a local environment file on screen.

| Commit | Explain on screen |
|---|---|
| `d763919` | Trace why one public demo needs multiple physical matches. |
| `2dc1122` | Show how a wide locks an over before a legal ball exists. |
| `164180c` | Follow two clients resuming from different native cursors. |
| `1233a9d` → `80d9f2a` | Separate centralized provider policy from asynchronous commentary. |
| `e68c267` | The request changed from icon only to icon plus original brand. Explain how you would verify the home link and unchanged authentication. A combined commit may hide intermediate iterations. |
| `248d976` → `6d6f035` | Compare the deployment guard before and after the typing fix. |
| `99ffb0c` → `074e059` | Compare submission claims with audit observations. `28b271c` adds study notes. |

### Debugging demonstration

Run `git diff 248d976 6d6f035 -- frontend/vite.config.ts`. Point to [the guard](../../frontend/vite.config.ts#L6-L16) and [the compiler scope](../../frontend/tsconfig.json). The earlier process references produced TS2580 outside the ordinary source check. Explain why checking src alone gave false confidence. Verify both sides of the rule in a disposable build environment using an HTTPS API origin ending in /api and a deliberately insecure HTTP origin. The second should fail the Vercel guard. This is a rehearsal exercise.

## Evidence for incidents

The [26 December audit](../final-validation-report.md#L14-L31) predates the reported submission. Its HOLD verdict records outstanding evidence. The hosted revision was unknown. Do not describe these as current measurements.

| Observation | First diagnostic to propose | Overclaim to avoid |
|---|---|---|
| Fifth event occupied while head is four, a reported historical scenario | Read the physical match, event identity, ordered tail and demo offset together. Preserve evidence and halt disputed progression. Reproduce only on isolated fixtures. | Naming a particular test as the proven cause or skipping to six. |
| 9,499 ms creation gap ending at 7268 | Separate scheduled wake, actual wake, preparation, transaction attempts and commit. Correlate with process restarts and database metrics. | Assigning blame to Railway, Atlas or Gemini from one timestamp. |
| All 116 hosted records 7258–7373 showed fallback | Compare worker eligibility, oldest pending age, safe provider errors, schema rejection and write success. Re-read the same event later. | Equating a readable sentence with successful AI generation or asserting a quota failure. |
| Weather refused and numeric score returned | Compare score with the same match version. Inspect provider success metadata separately. | Claiming a numeric response proves Gemini selected it. |
| Hosted markup rejected with 422 | Follow the local rejection branch. Verify approved persistence and provider rejection on isolated chat fixtures. | Claiming a successful public AI-moderated post. |

## Defend the denominator

[Recorded test scope](../final-validation-report.md#L54-L70) includes 266 backend tests, 109 frontend tests and **one** separate local native load test. Total 376, zero failures or skips. Both builds and typechecks passed. Frontend lint passed. Backend had no lint script. These figures belong to the saved run.

- Local load used a temporary database and mocked AI. 1,150 receipts included 30 replays. Max commit to viewer 6.89 ms, simulator to viewer 50.74 ms, maximum gap 2,520.14 ms.
- The separate hosted probe saw 50 × 8 = 400 frames across 7329–7336, one reconnect and no observed gaps or duplicates. A 6–7 second estimated clock offset and creation timestamps prevent a defensible one-second claim.
- Hosted fan signup and login succeeded, simulation returned 403, a duplicate pick returned 409, and a correct pick earned ten. Rank one for the physical match and two globally were snapshots. Hosted mobile rendering and accessibility remained unverified.

**Practice stop rule** — If challenged, answer “The evidence establishes X. To establish Y I would measure Z.” Then stop. Do not fill silence with an invented root cause.
