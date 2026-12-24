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

## Testing

Run the official Socket.IO client integration suite:

```bash
cd backend
npm run test:sockets
```

The suite uses two clients in a match room and another client in a different
match room to verify isolation. It also verifies lifecycle and wide-delivery
payloads. Normal HTTP tools such as Thunder Client and Postman cannot validate
room membership or Socket.IO event delivery.
