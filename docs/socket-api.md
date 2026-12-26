# Native WebSocket and Socket.IO match events

## Native WebSocket

Connect to `ws://localhost:5000/ws?matchId=demo&since=0` with a standard
WebSocket client. In production use WSS and forward Upgrade headers for
both /ws and /socket.io/ to the same Node server. Engine.IO handles only
its own path and leaves /ws upgrades to the native server. The public
stream has no write commands, JWTs or private notifications. Browser
origins follow SOCKET_ALLOWED_ORIGINS or CLIENT_URL. Clients without
an Origin header can connect.

The required matchId is demo or a physical Match ObjectId. The optional
since parameter defaults to 0. Use the last **successfully applied**
nonnegative safe integer for that stream. Keep separate cursors for each ID.
For demo, seq is the persisted streamSequence across restarts and cycles.
For a physical ID it is the match-local sequenceNumber. The cycleId is the
physical Match ObjectId. A cursor ahead of the current tail yields no
frames until the stream passes that value.

Illustrative frame with placeholder identifiers:

```json
{
  "type": "ball", "seq": 106, "matchId": "demo", "cycleId": "<match ID>",
  "innings": 1, "over": 18, "ball": 4, "legal": true,
  "batter": "<player ID>", "bowler": "<player ID>",
  "runs": 4, "runsOffBat": 4, "wicket": false,
  "extras": {"wides":0,"noBalls":0,"byes":0,"legByes":0},
  "score": {"runs":152,"wickets":4},
  "commentary": "Four runs", "timestamp": "2026-12-26T10:00:00.000Z"
}
```

Over and ball are 1-based. Illegal attempts can repeat a ball number.
Runs include extras. The score snapshot belongs to that innings immediately
after the delivery. Older events without a saved snapshot return null.
Timestamp is the persisted event creation time, not a latency measurement.

### Replay and connection safety

1. Register the viewer in the selected room **before** reading the Match
   cursor. Queue concurrent commits in a per-client sequence map.
2. Capture lastEventSequence plus the current offset for demo. Query indexed
   BallEvents strictly above since through that fixed upper bound in batches
   of 128. [REST replay](api.md#public-ball-replay) uses the same reader.
3. Drain queued frames in sequence order and switch to live mode without
   yielding between the two operations. Ignore already sent sequences.
   If a sequence is missing, close and retry from the last applied cursor.
4. The post-commit simulator publisher supplies live frames. Serialize once
   per subscribed stream per delivery. Live fan-out performs no database
   reads and waits for neither prediction settlement nor external services.

Malformed upgrades return HTTP 400, foreign origins 403 and capacity
exhaustion 503. Unknown matches and client messages close with 1008.
Replay failure, gaps or overflow close with 1013. Reconnect with backoff.
The pending queue holds 128 distinct live deliveries per peer. Replay
pauses above 256 KiB buffered output for up to five seconds. A send
exceeding 512 KiB triggers closure. Heartbeats use SOCKET_PING_INTERVAL_MS
and terminate a peer missing the next pong. Shutdown removes the upgrade
handler, clears the timer and terminates clients. Live delivery currently
assumes one simulator and publisher process. Reconnect after a restart.

### Reproduce the local load test

Use the [isolated test setup](../README.md#isolated-test-setup) with a
transaction-capable MongoDB test URI. From backend run `npm test`, then
`npm run test:ws-load` separately. The latter starts an ephemeral HTTP
server, generates a separate test database and removes that database on
exit. It uses the real demo scheduler at 2500 ms with deterministic balls.
Ten of 50 clients disconnect after sequence 3 and resume after sequence 6.
All clients must receive exactly sequences 1 through 23 in order. The current test runs a commentary worker with mocked generation, timeout and rate limit failures. See [latest measurements](final-validation-report.md).

Historical ten-ball run before commentary integration: 500 expected, 500 received, 470 live and 30
replayed. Zero missing, duplicate or out-of-order frames and zero failed
assertions. Longest observed commit interval was 2514.33 ms.

| Start to native client receipt | Mean | P95 | Maximum |
| --- | ---: | ---: | ---: |
| Post-commit publisher entry | 4.45 ms | 13.57 ms | 14.25 ms |
| Simulator runOneDelivery entry | 30.36 ms | 52.36 ms | 53.04 ms |

The harness uses one monotonic clock in the same process and measures
only live frames. Loopback results do not establish production network
latency. The separate regression runs passed 239 backend and 95 frontend
tests. Both REST collection templates produced 200, 200, 400, 400 via
a request harness. A 135-delivery fixture returned identical REST and
native frames across the batch boundary.

## Fan events on Socket.IO

Subscribe using match:join on the shared Socket.IO connection. The dashboard
uses the physical ID. A public demo subscription also receives current-cycle
messages. Events carry cycleId so clients can discard late updates.

- `match:commentary:update` includes matchId, cycleId, local sequenceNumber,
  seq (global for demo), commentary and commentarySource (AI or fallback).
  Replace the existing text by cycleId and sequenceNumber. Re-read the
  commentary page on reconnect. No extra native ball frame is created.
- `match:chat:message` carries id, matchId, cycleId, name, text and createdAt
  only after moderation and insertion. Merge with GET chat history by id.
  Submit through authenticated REST only. Room membership grants no write access.

## Socket.IO Match Event API

The Socket.IO server shares the same HTTP server and port as the REST API.
The base connection URL is `http://localhost:5000` locally.

## Authentication and authorization (Day 3 Step 9)

Guests and signed-in viewers receive the same public cricket updates.
Connect to the backend origin with the Socket.IO client. In production
use HTTPS for REST and polling and WSS for WebSocket upgrades. Terminate
TLS at a trusted proxy or server and keep credentials out of URLs, logs,
analytics and public Vite variables.

| Handshake | Result |
| --- | --- |
| No `auth.token` property | Guest with `socket.data.user === null` |
| Valid access token and existing account | Verified `{ id, role, expiresAt }` on the server |
| Empty, null, malformed, forged, expired, wrong token type or missing account | Refused with `connect_error.data.code === 'UNAUTHORIZED'` |
| Account lookup unavailable | Refused with `AUTH_UNAVAILABLE`. Keep the session and retry later. |

The client sends the raw access token in the Socket.IO namespace handshake.
The server reuses the REST JWT verifier, checks the subject and expiry,
and reads only the current account ID and role from MongoDB. Handshake
role and user ID fields have no authority. Expiry is a Unix timestamp in
milliseconds on the server. Tokens and email addresses stay out of the
socket identity and broadcasts.

```ts
import { io } from 'socket.io-client'

// Standalone example. The React app already owns a shared client.
const socket = io(backendOrigin, {
  auth: send => {
    const token = readCurrentAccessToken()
    send(token == null ? {} : { token })
  },
})
```

Only the server joins an authenticated socket to `user:<verifiedUserId>`.
The client has no arbitrary join event. Disconnect removes all room
memberships. Public match subscriptions use a separate limit.

For a protected handler, validate the acknowledgement callback first,
then call `authorizeSocketEvent(socket, access, acknowledge)` and return
immediately if it returns false. The supported policies are `public`,
`authenticated` and `admin`. The guard checks expiry on every protected
call. A guest or expired session receives `UNAUTHORIZED`. An authenticated
user lacking the required role receives `FORBIDDEN`. Both use the
`{ success: false, error: { code, message } }` acknowledgement shape.
The guard tests use test fixtures only. Match administration stays on
admin REST endpoints.

### Session lifecycle and limits

Login, logout and account changes disconnect the current socket and open
a new handshake on the same client. Public subscriptions survive the
identity change and reconcile history using their last contiguous delivery.
At expiry the server emits `auth:expired` and disconnects the viewer.
The current REST API has no refresh flow. On expiry or explicit credential
rejection the app clears the invalid session and reconnects once without
credentials. The rejected connection never receives guest access. Sign in
again for protected access. Network errors keep the REST session intact.

Account existence and role are checked at handshake. Account deletion or
role changes during an active connection take effect at the next handshake
or expiry. There is no disabled-account field or immediate JWT revocation.
Logout disconnects the current client. A previously issued token can remain
valid until expiry. Choose an appropriate `JWT_EXPIRES_IN` for deployment.

## Demo stream

Use `match:join` with `{ "matchId": "demo" }` to follow the stream across
cycles. Leave using the same alias. The regular room limits still apply.
A demo `match:ball` carries the physical `matchId`, local `sequenceNumber`,
`demoCycle` and increasing `streamSequence`. Clients subscribed through both
the alias and physical room receive one copy of a ball.

The public `demo:cycle` notification contains `matchId`, `cycle` and
`streamSequence` at activation. The dashboard refreshes its alias on this
notification and on reconnect. It subscribes to the resolved ObjectId and
remounts cycle-specific views to avoid mixing history. Recover local gaps with
the physical match's events endpoint. This interface uses Socket.IO.

## Public match rooms

Browser handshakes with an Origin must match
`SOCKET_ALLOWED_ORIGINS` (comma-separated, defaults to `CLIENT_URL`).
Direct WebSocket connections use the same check as polling. Clients without
an Origin, such as the Node test client, can connect.

Include an acknowledgement callback for ping, join and leave. Packets
without a callback are ignored. For example, with a connected client:

```ts
const ack = await socket.timeout(5000).emitWithAck('match:join', { matchId })
if (!ack.success) throw new Error(ack.error.message)
// Release this room when the last viewer unmounts.
await socket.timeout(5000).emitWithAck('match:leave', { matchId })
```

Clients subscribe using:

```text
match:<matchId>
```

The room name is not arbitrary. Join and leave requests must contain a valid
MongoDB Match ObjectId.

```json
{ "matchId": "507f1f77bcf86cd799439011" }
```

Successful acknowledgement:

```json
{
  "success": true,
  "data": {
    "matchId": "507f1f77bcf86cd799439011",
    "room": "match:507f1f77bcf86cd799439011"
  }
}
```

Error acknowledgement:

```json
{
  "success": false,
  "error": {
    "code": "MATCH_NOT_FOUND",
    "message": "Match not found"
  }
}
```

## Connection events

- `auth:expired` (server to client, no payload)
- `connection:ping`
- `connection:ready`
- `match:join`
- `match:leave`

## Match broadcast events

All payloads include `matchId`, `matchVersion`, and a committed `timestamp`
where applicable. Ball and delivery events also include `eventId`,
`sequenceNumber`, and `inningsNumber`.

### `match:ball`

Contains the committed ball event, delivery notation, batter, bowler,
off-bat runs, extras, total runs, wicket state, and template commentary.

### `match:score:update`

Contains the authoritative committed score snapshot: runs, wickets, legal
balls, cricket overs notation, target, runs required, remaining balls,
current run rate, and required run rate. It also includes the current batter,
non-striker and bowler IDs.

### `match:wicket`

Contains the wicket dismissal type and dismissed player for the originating
committed delivery.

### `match:over:complete`

Notifies clients that a completed legal-delivery over occurred.

### `match:innings:complete`

Notifies clients that an innings completed. Its payload includes the origin
sequence, innings status, score snapshot, target and, for first-innings
completion, `nextInnings: 2`.

### `match:status:update`

Contains the persisted match status and version after REST lifecycle operations
or match completion.

### `match:complete`

Contains the final result for a completed match.

## Delivery guarantees

- Updates are emitted only after the Match and BallEvent transaction commits.
- Events are emitted inside the match room, never through a global `io.emit`.
- Match sequence numbers and stable event IDs prevent normal duplicate
  delivery interpretation.
- A match-specific in-memory queue serializes publishes for the same match.
- Socket delivery is at-most-once per active connection, not exactly-once.
- Recovery uses persisted REST history. Socket.IO broadcasts can be missed or repeated.
- MongoDB is the source of truth. REST APIs remain the recovery mechanism.
- Broadcasting failure is logged and does not roll back the committed state.

## React client (Day 3 Step 4)

In `frontend/.env`, set `VITE_SOCKET_URL` to the backend origin and
`VITE_API_URL` to its REST base including `/api`. If the socket URL is
omitted, the client uses the page origin. Vite exposes these settings
publicly. Never put credentials in them.

`main.tsx` mounts one `SocketProvider` inside `AuthProvider`. After session
restoration the first consumer opens the shared client. The last consumer
releases it. Public matches require no login.

```tsx
import { useSocket } from './hooks/useSocket'
import { useLiveMatch } from './hooks/useLiveMatch'

function MatchReadout({ id }: { id: string }) {
  const { status } = useSocket()
  const { match, subscriptionStatus, syncStatus, error, refresh } = useLiveMatch(id)
  return (
    <p>
      {status} · {subscriptionStatus} · {match?.currentScore?.runs ?? '—'}
      {syncStatus === 'synchronizing' && ' · Recovering missed updates...'}
      {error && <button onClick={refresh}>{error}. Retry</button>}
    </p>
  )
}
```

`useSocket()` exposes the typed socket, connection status and error.
`useLiveMatch(null)` leaves the previous room. Consumers with the same
normalized ID share one external store, room membership and summary request.
The last subscriber releases the room and its listeners after a microtask
so React StrictMode can immediately reacquire it. Switching rooms cancels
obsolete requests and ignores late acknowledgements.

1. Register listeners before joining. Wait up to five seconds for the join acknowledgement.
2. Read `data.summary` from `GET /api/matches/:id/summary`. Buffer up to 128 notifications during initialization.
3. Reconcile by delivery sequence, event type and match version. REST supplies
   `lastEventSequence` and `matchVersion`. A status change can have a null sequence.
4. Use server score snapshots for totals. Ball events update commentary
   and the six most recent deliveries. Wicket, over, innings and completion
   events can share a sequence with a score update.

## Reconnection and missed deliveries (Day 3 Step 7)

Socket.IO makes up to eight reconnect attempts with jitter and backoff
from one to ten seconds. Disconnect cancels pending work and keeps the
last view. Each active room rejoins once per connection. A gap on an
already joined room starts recovery directly. The room manager shares
one recovery across consumers, including React StrictMode mounts.

1. Start buffering before the join acknowledgement. Keep 128 notifications
   and remember the highest evicted version. Reject snapshots that do not
   cover evictions or that regress either version or sequence.
2. The first summary establishes a baseline. After that, only a contiguous
   ball advances the delivery cursor. A higher score sequence alone cannot
   fill a hole. Allow 350 ms for a missing ball or score counterpart.
3. Read `GET /api/matches/:id/events?afterSequence=37&limit=5` when the
   verified cursor is 37 and the summary ends at 42. Check match, event ID,
   sequence and cursor progress. Stop at the summary boundary with at most
   12 pages of 50 per attempt. Retain 256 deliveries, six recent chips and
   a 20-row commentary window. Older pages remain available via REST.
4. Match details use `useLiveMatch(id, true)` to refresh the scorecard.
   Reject stale reports, refresh innings metadata and merge buffered
   commits newer than the snapshot in version order. Deduplicate by event
   type within a commit. Totals and results always come from server state.
5. Retry transient recovery failures twice after 500 and 1000 ms. A failed
   join acknowledgement surfaces immediately. If history is unavailable,
   show the snapshot with a warning and keep the verified cursor for Retry.
   `syncStatus` distinguishes synchronizing, recovered and failed rooms from
   transport health. `refresh()` retries without opening a second socket.

Recovery is best effort. There is no exactly-once guarantee, durable client
cursor or replay of intermediate lifecycle notifications. A silent final
miss may only be discovered on reconnect or refresh. Long outages beyond
the page budget can leave history incomplete.

Run `npm test -- src/hooks/useLiveMatch.test.tsx` in `frontend` for gap,
overflow, cancellation, lifecycle and retry fixtures. In a running match,
go offline for more than six balls and pause the simulation from another
client. Reconnect, verify the paused score and ordered unique commentary,
then resume and repeat. The development viewer shows cursor, ID and version.

## Match dashboard (Day 3 Step 5)

The public dashboard at `/` and `/matches` uses the existing provider and
room manager. A live feature takes priority, followed by visible matches
in play, paused or between innings. The dashboard requests at most six
distinct rooms. Other cards use paginated REST data. A lower server limit
can reject a join, in which case the card indicates interrupted updates.
The list refreshes every 30 seconds while visible and when the tab returns.
This also discovers scheduled starts outside the subscribed rooms.

The detail route `/matches/:matchId` reads the match roster and innings
from REST. Score snapshots supply rates, required runs, balls and active
player IDs. Recent delivery chips use event IDs or match ID plus sequence.
The connection indicator describes transport health. A match badge describes
the last known lifecycle state. Interrupted updates are marked separately.

Run `npm test` in `frontend` for dashboard and hook coverage. With a seeded
backend, compare live cards with their scoreboards, pause a simulation,
switch filters and temporarily disconnect the browser.

## Match detail tabs (Day 3 Step 6)

`MatchDetailsPage` owns the existing `useLiveMatch` subscription across
tab changes. `MatchTabs` reads the `tab` query parameter and keeps a manual
innings choice until the match changes. `MatchInfo` uses the populated
playing XIs and match metadata. No extra room or socket is opened.

* `ScorecardPanel` renders batting and bowling rows from
  `GET /api/matches/:id/scorecard`. Current players, strike rates, economy,
  overs and extras come from that response. A missing fielder is never inferred.
* `MatchStatistics` reads `GET /api/matches/:id/statistics`. The client
  checks the match ID and rejects statistics behind the requested sequence.
* `useMatchReport` loads only the visible report, keeps previous figures
  during refresh and combines sequence, observed version and match status
  into a refresh key. Multiple events for the same commit share one update.
  Only one request runs at a time with one pending refresh. Responses from
  superseded requests are ignored. Both reports check the requested
  version and delivery sequence. A matching recovered scorecard is reused.
* `CommentaryFeed` uses `useCommentary` and the existing `match:ball` data.
  The REST endpoint returns ascending sequences after an exclusive cursor.
  The client requests windows of up to 20 deliveries. For a second innings,
  the first persisted delivery of that innings establishes the boundary.
  REST names and socket delivery metadata are merged by sequence within
  the selected match and innings. Live timestamps appear only when supplied.
  Historical pages stay fixed as play advances. Latest reloads the current
  window. This is user-directed browsing, not automatic missed-event replay.

Run `npm test` from `frontend` for report and subscription tests. Verify
that navigating between tabs leaves one match room active and that switching
innings during a chase preserves first-innings figures. Test a wide or
no-ball followed by a delivery with the same notation but a different sequence.

## Testing

Follow the [isolated test setup](../README.md#isolated-test-setup).
`npm run test:integration` runs a seeded match with guest, fan and admin
Socket.IO clients. It checks ball-before-score ordering, exact sequences, running
totals and the final result. Recovery reads from `/events` stop at the
match's committed sequence, even if an extra event document exists.

For the React check, open the same match at desktop and mobile widths.
Record the last over and score, interrupt the transport for several balls,
and confirm the synchronized indicator appears after reconnect. Compare
the latest score with `/summary`, then compare commentary sequence numbers
with `/events`. Repeat during an innings change and after completion.
The browser keeps bounded history. Use the Commentary tab for older pages.

In `frontend`, run `npm test` for Vitest hook and page tests using jsdom,
mocked socket events and mocked Axios responses. Run `npm run lint`,
`npm run typecheck` and `npm run build` for frontend checks.

To check manually, start both dev servers, open `/dev/live-match` in two
tabs and subscribe to an existing live match ID. Compare scores, commentary
and sequences. Leave in one tab and confirm the other keeps updating.
Toggle the network offline and online to check rejoining. Switch to a
different ID to verify isolation. The test route has no admin actions and
is excluded from production routing.

Run the official Socket.IO client integration suite:

```bash
cd backend
npm run test:sockets
```

The suite verifies invalid credentials, account changes, private room
isolation, event authorization, transport recovery and expiry. Run
`npm test` in `frontend` to exercise login and logout while recovering.
For a manual check, keep one guest viewer open while signing in and out
in another tab. Both should keep receiving the same public deliveries.

The suite uses two clients in a match room and another client in a different
match room to verify isolation. It also verifies lifecycle and wide-delivery
payloads. Normal HTTP tools such as Thunder Client and Postman cannot validate
room membership or Socket.IO event delivery.

## Private prediction events

After the transaction commits, the server sends both events to
`user:<verifiedUserId>` using the existing JWT-authenticated room. All connected
sessions for that owner can receive them. Guests and unrelated match viewers
receive neither. No client event can join a private room, grade a pick or grant points.

Example `prediction:evaluated` payload

```json
{
  "predictionId": "cccccccccccccccccccccccc",
  "opportunityId": "bbbbbbbbbbbbbbbbbbbbbbbb",
  "matchId": "aaaaaaaaaaaaaaaaaaaaaaaa",
  "ledgerId": "dddddddddddddddddddddddd",
  "predictionType": "NEXT_BALL",
  "selection": "BOUNDARY",
  "actualOutcome": "BOUNDARY",
  "status": "CORRECT",
  "pointsAwarded": 10,
  "evaluatedAt": "2026-12-25T10:00:10.200Z"
}
```

The status is CORRECT, ADJACENT, INCORRECT or VOID. OVER_RUNS_BUCKET
uses ADJACENT for a one-band miss worth 3 points. Read owner history for
actualRuns. Demo leaderboard invalidations reach the public demo room and
the physical cycle room after commit. Refresh REST standings on reconnect. Void outcomes are null. MATCH_WINNER
uses team IDs. NEXT_BALL uses the same six selections as the public window.

Example `prediction:points:updated` payload

```json
{
  "predictionId": "cccccccccccccccccccccccc",
  "matchId": "aaaaaaaaaaaaaaaaaaaaaaaa",
  "ledgerId": "dddddddddddddddddddddddd",
  "pointsAwarded": 10,
  "evaluatedAt": "2026-12-25T10:00:10.200Z"
}
```

This event reports the individual ledger entry, including zero-point grades.
Deduplicate by ledgerId. Refresh `GET /api/predictions/me/summary` for the balance.
Delivery is best effort. After reconnect, retrieve `GET /api/predictions/me`
and summary using the current access token. Private events do not advance
the match delivery sequence. Run `npm test` against the isolated seeded replica
set to exercise the owner, unrelated account and guest in one match room.

## Leaderboard updates

The server sends `leaderboard:updated` once per evaluator batch with at least one
committed grade. A partially successful batch still invalidates standings.
A fully rolled-back batch or replay of settled picks sends nothing.

```json
{ "matchId": "aaaaaaaaaaaaaaaaaaaaaaaa" }
```

The event goes to the union of the affected match room and a server-controlled
room for authenticated connections. A signed-in match viewer receives one copy.
An unrelated guest receives none. The payload carries no user identity, selection,
private grade, points or ranking table.

Refresh the visible global board and any matching scoped board via the
[read-only APIs](api.md#leaderboard-apis). Refetch on reconnect as notifications
are best effort. A new pending pick is visible on the next REST read. Submission
does not send a settlement event. There is no client leaderboard write event.

### Frontend prediction listeners

The shared SocketProvider supplies the only Socket.IO connection. FanProvider
listens for private evaluation and points events for the current account.
Prediction IDs deduplicate notices. Ledger IDs deduplicate refreshes. The
navigation balance comes from the owner summary. The history page and match
panel reread personal predictions. A leaderboard update schedules one refresh
for the visible board and personal rank, scoped by match where applicable.

On reconnect or returning to the tab, the client refreshes the currently
mounted data. The match panel follows the live match sequence and lifecycle
rather than subscribing to a second delivery feed. Cleanup removes listeners
and timers when their owner unmounts. See the [manual test](../README.md#predictions-and-rankings).

### Browser navigation and recovery

The shared client uses the API origin, tries WebSocket first and retains
polling fallback. A hard navigation during the initial polling upgrade could
leave an extra server session until heartbeat expiry. The provider disconnects
on pagehide and reopens on a persisted pageshow with active consumers.
An abrupt network loss can still require heartbeat cleanup. On reconnect,
rejoin match rooms, recover committed sequences and refresh private totals
over REST. Use [the browser checklist](../README.md#day-4-verification).
