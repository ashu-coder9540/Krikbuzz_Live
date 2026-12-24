# Socket.IO Match Event API

The Socket.IO server shares the same HTTP server and port as the REST API.
The base connection URL is `http://localhost:5000` locally.

## Public match rooms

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
- Replay and missed-event recovery do not claim to exist at this stage.
- MongoDB is the source of truth. REST APIs remain the recovery mechanism.
- Broadcasting failure is logged and does not roll back the committed state.

## React client (Day 3 Step 4)

In `frontend/.env`, set `VITE_SOCKET_URL` to the backend origin and
`VITE_API_URL` to its REST base including `/api`. If the socket URL is
omitted, the client uses the page origin. Vite exposes these settings
publicly. Never put credentials in them.

`main.tsx` mounts one `SocketProvider` inside `AuthProvider`. The first
consumer opens the shared client. The last consumer releases it. Public
matches require no login. Socket failures do not change the REST session.

```tsx
import { useSocket } from './hooks/useSocket'
import { useLiveMatch } from './hooks/useLiveMatch'

function MatchReadout({ id }: { id: string }) {
  const { status } = useSocket()
  const { match, subscriptionStatus, needsResync, error } = useLiveMatch(id)
  return (
    <p>
      {status} · {subscriptionStatus} · {match?.currentScore?.runs ?? '—'}
      {needsResync && ' · Refresh required'} {error}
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
   `lastEventSequence` but no version, so version is unknown until observed
   on the socket. A status change can have a null sequence.
4. Use server score snapshots for totals. Ball events update commentary
   and the six most recent deliveries. Wicket, over, innings and completion
   events can share a sequence with a score update.

On transport reconnection the client joins again and refreshes the summary.
A sequence gap, older snapshot or buffer overflow can set `needsResync`.
Leave and subscribe again for a fresh snapshot. The six-delivery window
cannot reconstruct a longer outage. Full replay is deferred to Step 7.
Without a REST version, relative ordering of same-sequence lifecycle
changes and a concurrent summary cannot always be established.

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
  superseded requests are ignored. The scorecard has no server version or
  sequence, so exact snapshot ordering cannot be verified from its DTO alone.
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

The suite uses two clients in a match room and another client in a different
match room to verify isolation. It also verifies lifecycle and wide-delivery
payloads. Normal HTTP tools such as Thunder Client and Postman cannot validate
room membership or Socket.IO event delivery.
