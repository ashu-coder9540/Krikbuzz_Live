# Thunder Client - Local API QA

## Competition - Fan features

Use an isolated local replica set and start the backend with AI enabled.
Keep credentials in local variables. Run Signup fan once with a fresh
userEmail and userPassword, or use Login with an existing account.
The new login token path is `token`. Save it as userToken. Obtain adminToken
from the admin login separately. Run the M4 folder for prediction and ranking
checks, then the Fan features folder for chat, Ask and simulation access.

Expect 201 on safe chat, 422 on the abusive sample, and only approved
messages in GET history. Unavailable moderation returns 503. Six attempts
in ten seconds should return 429 on the sixth. Ask returns an answer
for known facts and refuses weather. Simulation expects 401 for a guest,
403 for a fan and 200 for the admin demo status. Demo simulation runs
automatically. These requests can consume Gemini quota.

## Native WebSocket - ball replay

Import the updated collection into Thunder Client or Postman. Set baseUrl
to the HTTP origin, normally http://localhost:5000. Run the four GET requests
in this folder. Expect 200 for 0 and 105, then 400 for a negative and an unsafe
cursor. An empty array is valid before the demo has passed sequence 105.

For the live check create a separate raw WebSocket request in your client
at `ws://localhost:5000/ws?matchId=demo&since=0`. Record the last received
seq, disconnect for three deliveries and reconnect with that number as since.
Check that the next frame starts at seq + 1 and live frames follow replay.
No auth header, subscription message or Socket.IO client is required.
See [automated checks](../socket-api.md#native-websocket).

## M4 - Over buckets

Import the updated Thunder collection and local environment or the Postman
collection under docs/postman. Set baseUrl and log in as a normal fan to
populate userToken locally. Use an isolated server with an active demo.

1. Get demo match and Get upcoming over opportunities. Confirm m4Cycle,
   m4Innings and m4Over refer to an available target. Retry on an empty list.
2. Submit over-bucket prediction (201) and immediately try Duplicate (409)
   and Invalid bucket (400). Keep the original innings and over.
3. After the first attempt of that over, run Locked prediction (409).
   A second fan can verify closure independently of the duplicate check.
4. After six legal balls inspect Prediction history and Match leaderboard.
   Compare the actual total including extras with 6-10. Expect 10 points
   for 6-10 and 3 for either adjacent result. The live board resets each cycle.
   Refresh the variables before testing a new target.

This collection matches the routes currently mounted by `backend/src/app.ts`,
the route middleware, Zod validators, and the current API docs. It does not
add requests for proposed or unimplemented APIs.

## Import

1. Start the backend and MongoDB locally; the default `baseUrl` is
   `http://localhost:5000`.
2. In VS Code, install/open Thunder Client.
3. Use **Collections > ⋯ > Import** and select
   `Krikbuzz-Live.thunder-collection.json`.
4. Open **Env** (environment selector) and import
   `Krikbuzz-Live.local-environment.json`; select **Krikbuzz Local**.
5. Replace the placeholder admin email/password with the values configured
   in the backend's local environment. Seed that admin using the existing
   `npm run seed:admin` command from `backend/`.
6. Keep the provided local fan placeholders, or update them. Run **Register
   fan** once, then **Fan login**. Registration never grants admin access.
7. Run **Admin login** and **Fan login**. Copy `token` from each
   response into `adminToken` or `userToken` in the selected local environment.
   Token values remain local environment data and are not committed.
8. Run **List teams**. From its `data.items`, copy the `_id` of the India team
   (`shortName: "IND"`) into `teamAId` and Australia (`shortName: "AUS"`) into
   `teamBId`. Run each **Get team players** request and copy 11 player `_id`
   values into that team's `teamAPlayer01Id`...`teamAPlayer11Id` or
   `teamBPlayer01Id`...`teamBPlayer11Id` variables. The match validator
   requires exactly 11 distinct, valid player ObjectIds for each team.
9. Run **Create match as admin**. Copy `data.match._id` from its response to
   `matchId` before running match detail, event, authorization, or lifecycle
   requests. The created match is intended for this local QA run and is
   cancelled at the end of the lifecycle sequence.

## Run order and expected results

Each item below is a request in the imported collection. Send them individually
with the **Send** button. `expect NNN` in a request name is its expected HTTP
status; compare it with Thunder Client's response status. Successful API
responses use `{ "success": true, "message": "...", "data": ... }`; errors use
`success: false`, `message`, and `errors`.

| Folder | Request | What to check |
|---|---|---|
| Health | Health check | 200 with `{"status":"ok"}`. Database status is at /api/health/details. |
| Authentication | Register fan | 201; response has `data.user` and `data.accessToken`. Duplicate email returns 409. |
| Authentication | Admin login | 200; login uses the same `/api/auth/login` route as fan login. |
| Authentication | Fan login | 200; response has `user.role` equal to user and a top-level `token`. |
| Authentication | Invalid login credentials | 401. |
| Authentication | Invalid registration payload | 400 from Zod validation. |
| Authentication | Get current user with fan token | 200 and the response user is the logged-in user. |
| Teams | List teams | 200; check `data.items` and `data.pagination`. |
| Teams | Get team details | 200; `data.team` matches `teamAId`. |
| Teams | Get team players / Get team B players | 200; check paginated `data.items`, and use IDs for match creation. |
| Matches - Read and Create | List matches | 200; check `data.items` and `data.pagination`. |
| Matches - Read and Create | Filter matches by team and status; paginate | 200; exercises `teamId`, `status`, `page`, `limit`, and `sort`. An empty result is valid if no scheduled match matches. |
| Matches - Read and Create | Create match as admin | 201; copy `data.match._id` to `matchId`. |
| Matches - Read and Create | Get match details | 200; `data.match` includes populated team and playing-XI fields. |
| Matches - Read and Create | Get ball event history | 200; checks `data.items` and cursor pagination. This is a sequence cursor (`afterSequence`), not page-number pagination. |
| Scorecard and Statistics | Get match scorecard | 200; `data.scorecard.innings` must be an array. |
| Scorecard and Statistics | Get match summary | 200; check `status` and `lastEventSequence`. |
| Scorecard and Statistics | Get match statistics | 200; `data.statistics.innings` must be an array. |
| Commentary | Get match commentary | 200; check `data.items` and sequence-cursor pagination. |
| QA - Authentication and Authorization | Create match without token | 401. |
| QA - Authentication and Authorization | Create match with fan token | 403. |
| QA - Authentication and Authorization | Get current user without token | 401. |
| QA - Match Lifecycle | Pause scheduled match | 409. Run before **Start scheduled match**. |
| QA - Match Lifecycle | Start scheduled match | 200. |
| QA - Match Lifecycle | Start live match again | 409. |
| QA - Match Lifecycle | Pause live match | 200. |
| QA - Match Lifecycle | Pause paused match again | 409. |
| QA - Match Lifecycle | Resume paused match | 200. |
| QA - Match Lifecycle | Resume live match again | 409. |
| QA - Match Lifecycle | Cancel match | 200; this also stops its simulator. |
| QA - Match Lifecycle | Cancel cancelled match again | 409. |
| QA - Match Lifecycle | Start cancelled match | 409. |

Run lifecycle requests in the listed order against the same `matchId`. The
simulation may begin after Start, so proceed promptly to Pause. The match
listing filters are `status`, `teamId`, `page`, `limit`, and `sort`; team and
player listing pagination supports `page` and `limit`. Event history filters
are `inningsNumber`, `afterSequence`, and `limit` (the endpoint responds with a
sequence cursor). Commentary also supports these bounded cursor parameters;
`limit` is restricted to 1–100.

## Manual setup if import is unavailable

Create a collection named **Krikbuzz Live - Local API QA** and an environment
named **Krikbuzz Local**. Add the environment variables from
`Krikbuzz-Live.local-environment.json` (or at minimum `baseUrl`, `adminToken`,
`userToken`, `teamAId`, `teamBId`, and `matchId`). Create the requests shown in
the table using the paths/methods in the collection JSON, set JSON bodies and
headers exactly as present there, and select the local environment. The two
match-creation QA requests use the same validated match payload as the
admin-create request but omit the admin token or use the fan token,
respectively. Request names include expected statuses so they can be checked
manually. On Thunder Client versions that do not import `postReq.inlineScripts`,
open each added request's **Tests** / **Post Response** tab and add equivalent
checks: HTTP status is 200, then verify the documented `data` shape in the
table. Postman requests include executable `pm.test` status and response-shape
assertions.

## Contract notes

- Admin login is not a separate endpoint: it is `POST /api/auth/login` with
  credentials for an account whose database role is `admin`.
- Match creation requires two distinct team IDs and 11 unique player IDs from
  each corresponding team; the IDs are intentionally left blank in the
  environment until copied from the local API.
- Match lifecycle routes are admin-only. Start is valid only for a scheduled
  match; pause for live/innings-break; resume for paused; cancellation is
  rejected for already completed/cancelled matches.
- Send each request individually for the documented status and output checks.
  The four new read-model requests also run post-response assertions in
  Thunder Client's **Tests/Results** panel; the Postman equivalents use
  `pm.test` assertions and can be run with Collection Runner.

## Prediction APIs

Use the import steps above or import `docs/postman/Krikbuzz-Live.postman_collection.json`
in Postman. Set local variables only. Postman scripts write collection variables, so
remove conflicting overrides. Use two separate registered fans. Put a fresh access token
for the other fan in secondUserToken. Never share exported credentials or tokens.

1. Run Normal user login for the first fan. Verify userToken matches token.
2. Set SIMULATION_INTERVAL_MS=10000 before starting the API. In the existing admin
   Create match request set scheduledAt several minutes in the future and enable simulation.
   Set matchId from data.match._id. Check teamAId is one of the selected teams.
3. Before starting play, List prediction opportunities. Verify opportunityId matches
   data.items[0].id. Run Invalid selection, Missing JWT and Invalid opportunity ID.
4. Submit match winner once, then Duplicate winner. Verify predictionId matches
   data.prediction.id. Run My predictions, Single prediction, My points summary and
   Another user accessing my prediction. The other account should receive 404.
5. Start the match through the existing admin request. Keep the original winner
   opportunityId for Closed winner (409). Then list again and submit next ball within
   seven seconds. If the list is empty, wait for the next delivery and refresh.
6. Check the status assertions and captured variables after each response. If the client
   does not apply a capture, copy the indicated field locally. New picks begin as PENDING.
7. After the delivery commits, run **Verify next ball after delivery**. Repeat after
   the next recovery sweep if needed. Compare the latest selection and actualOutcome
   against the persisted sequence. Confirm evaluatedAt and pointsAwarded. The default
   for a correct ball is 10. Incorrect and void picks earn zero.
8. Retrieve **My points summary**. Compare totalPoints with the previous balance,
   taking any other settled matches into account. Pending and void picks do not affect
   accuracy. Run the summary again to verify the balance stays stable.
9. Allow play to finish. Run **Verify winner after completion** and **My predictions**.
   The correct winner earns the frozen reward (default 100). A tie or cancellation
   voids winner picks. On cancellation, a committed delivery keeps its grade. Refresh
   the summary. To test cancellation separately, use another scheduled test match.

The 15 requests are meant for staged execution. Running the whole folder at once
cannot reproduce both scheduled and live windows. See [REST examples](../api.md#prediction-apis).

## Leaderboard APIs

Import the updated Thunder collection and local environment as above, or import
`docs/postman/Krikbuzz-Live.postman_collection.json` into Postman. Reuse baseUrl,
userToken, adminToken and matchId. Keep account credentials and tokens local.

1. Create a scheduled test match as admin. Set matchId and run Get match leaderboard.
   A fresh match has no entries. Use a fan token for Get my match ranking and check
   for a null rank.
2. Follow the prediction workflow above. Submit picks as two fans. Retrieve the
   public match board before grading to verify participation with zero points.
3. After settlement, run Get global leaderboard, Get paginated leaderboard,
   Get match leaderboard, Get my global ranking and Get my match ranking.
   Compare your global totals with My points summary. For match checks, filter
   My predictions by matchId. Equal points share rank even across pages.
4. Run Invalid match ID (400) and Unauthorized personal ranking (401). Disable
   inherited credentials for the unauthorized request. Public rows must contain
   no email, password, role or private selection.
5. Repeat after completion or cancellation to confirm already earned points remain.

Run `npm test` in backend with the isolated MongoDB test setup to verify
post-commit Socket.IO delivery, room isolation and rollback behavior.

### Final integration check

Run on a disposable replica set. Use a simulation interval of at least 10000 ms.
The 20000 ms QA setting still accepts next-ball picks for only 7000 ms.
Save the winner ID separately before the next submission replaces predictionId.
Keep the match open in a fan browser and a guest browser. After reconnect,
verify public scores in both, private grade only for the owner, and check
the [REST totals](../api.md#cross-checking-predictions-and-rankings). A
single fan with two correct default picks in a fresh match earns 110 match
points. Do not force results or assume both picks will win during random play.
