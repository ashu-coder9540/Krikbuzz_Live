# Match Management and Prediction REST API

Base URL: `http://localhost:5000`

## Competition routes

Use JSON bodies. The following responses are direct. The older data
envelope remains on match listings, predictions and standings.

| Route | Request and access | Success |
| --- | --- | --- |
| GET /api/health | Public liveness | 200 `{"status":"ok"}` |
| GET /api/health/details | Public readiness | 200 when connected, 503 otherwise |
| POST /api/auth/signup | `{"email":"fan@example.org","password":"<local password>","name":"Fan"}` | 201 `{token,user}` |
| POST /api/auth/login | Same email and password, omit name | 200 `{token,user}` |
| GET /api/matches | Public | 200 with demo in data.items when active and eligible |
| POST /api/matches/:id/simulate | Admin Bearer JWT | 200 starts an ordinary scheduled match. Demo acknowledges automatic operation without resetting or advancing it |
| POST /api/matches/:id/chat | Fan JWT, `{"text":"Great bowling!"}` | 201 `{message}` after approval and persistence |
| GET /api/matches/:id/chat | Public, optional before message ObjectId | 200 `{messages,next}` |
| POST /api/matches/:id/ask | Public, `{"question":"Who is the top scorer?"}` | 200 `{"answer":"..."}` including unsupported-data refusals |
| GET /api/matches/:id/highlights?innings=1 | Public, completed innings 1 or 2 | 200 `{source,highlights}` with three verified facts, 409 if incomplete |

All competition match routes resolve demo to one physical cycle. Pin an ObjectId
for consistent history across rollover. Ask and highlights share 20 requests
per minute per IP. Questions accept 1-240 trimmed characters. Chat allows
1-300 trimmed characters and five valid submission attempts per fan globally
in a rolling ten seconds. Rejected moderation attempts count. History returns
up to 30 approved messages oldest first within the page. Pass next as before
for older messages. The response includes id, cycleId, matchId, name, text
and createdAt. Render text without HTML interpretation.

Invalid inputs return 400, missing or invalid login 401, wrong role 403,
unknown match 404, blocked chat 422 and throttled calls 429. When moderation
is unavailable, chat returns 503 without persistence or broadcast. Ask falls
back to the retrieved facts or states that the information is unavailable.
See [AI boundaries](ai-integration-design.md) and [validation](final-validation-report.md).

## Public ball replay

`GET /api/matches/:id/balls?since=105` accepts `demo` or a physical Match
ObjectId. The optional cursor defaults to 0. Supply a nonnegative decimal
safe integer. Successful responses have the single top-level key `balls`.
For example, when the latest committed sequence is 105, this returns
`{"balls":[]}`. Otherwise read all subsequent [ball frames](socket-api.md#native-websocket)
in increasing order through the cursor captured at request time.

Reads use indexed 128-row batches without a page cutoff. Validate the complete
JSON document before consuming it. A malformed cursor or ID returns 400,
a missing match returns 404 and a gap detected before streaming returns 503.
A later failure interrupts the stream. Retry from the last applied sequence.

## Standard responses

The other match-management and prediction endpoints use:

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

All error responses use:

```json
{
  "success": false,
  "message": "Operation failed",
  "errors": []
}
```

## Authentication

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`

For protected routes, send:

```text
Authorization: Bearer <access-token>
```

Legacy register returns `data.accessToken`. Signup and login use the top-level `token`. The same access token
can authenticate a Socket.IO connection through `auth.token`. Omit that
property for anonymous public viewing. Keep the Bearer prefix on REST
requests only. Never send credentials in query parameters. Use HTTPS and
WSS in production.

Access tokens expire according to `JWT_EXPIRES_IN` (default `1d`).
There is no refresh endpoint. Sign in again after expiry. The browser
clears the expired session and resumes public viewing. Match creation and
lifecycle controls require the admin role. See the
[socket authentication guide](socket-api.md#authentication-and-authorization-day-3-step-9).

## Teams

### List teams

`GET /api/teams?page=1&limit=20`

Public endpoint. Returns pagination metadata and team data.

### Get team

`GET /api/teams/:id`

Public endpoint. Returns `404` if the team does not exist.

### List team players

`GET /api/teams/:id/players?page=1&limit=20`

Public endpoint. Returns players for the team.

## Matches

### List matches

`GET /api/matches`

Optional query parameters:

- `status`: `scheduled`, `live`, `paused`, `innings_break`, `completed`, or `cancelled`
- `teamId`: MongoDB ObjectId
- `page`: positive integer
- `limit`: 1–100
- `sort`: `scheduledAt` or `-scheduledAt`

Public endpoint.

### Get match

`GET /api/matches/:id`

Public endpoint. Populates team and playing XI information.

### Create match

`POST /api/matches`

Admin-only endpoint.

Example body:

```json
{
  "title": "India vs Australia",
  "teamAId": "<team-object-id>",
  "teamBId": "<team-object-id>",
  "teamAPlayingXI": ["<11-player-object-ids>"],
  "teamBPlayingXI": ["<11-player-object-ids>"],
  "format": "T20",
  "venue": "Test Stadium",
  "scheduledAt": "2026-12-23T14:00:00.000Z",
  "simulationEnabled": true,
  "toss": {
    "tossWinnerId": "<team-object-id>",
    "tossDecision": "bat"
  }
}
```

The service rejects identical teams, invalid XI sizes, duplicate XI
members, foreign-team players, invalid formats, and invalid privileged
fields.

### Start match

`POST /api/matches/:id/start`

Admin-only. Returns `409` unless the match is currently `scheduled`.

### Pause match

`POST /api/matches/:id/pause`

Admin-only. Returns `409` unless the match is live or in an innings break.

### Resume match

`POST /api/matches/:id/resume`

Admin-only. Returns `409` unless the match is paused.

### Cancel match

`POST /api/matches/:id/cancel`

Admin-only. Returns `409` for completed or cancelled matches.

## Ball event history

`GET /api/matches/:id/events`

Optional query parameters:

- `inningsNumber`: `1` or `2`
- `afterSequence`: non-negative sequence cursor
- `limit`: 1–100

Events are ordered by ascending `sequenceNumber`.

Example response:

```json
{
  "success": true,
  "message": "Match events retrieved successfully",
  "data": {
    "items": [
      {
        "sequenceNumber": 11,
        "inningsNumber": 1,
        "runsOffBat": 4,
        "totalRuns": 4,
        "isLegalDelivery": true
      }
    ],
    "pagination": {
      "afterSequence": 10,
      "nextAfterSequence": 11,
      "limit": 50,
      "hasMore": false
    }
  }
}
```

## Scorecard

`GET /api/matches/:id/scorecard`

Scorecard, summary and statistics responses include `matchVersion` (the
persisted match revision) and `lastEventSequence` (the committed delivery
cursor). A pause can advance the version without advancing the cursor.
Summary and commentary delivery rows also expose `eventId` and `timestamp`.

Public endpoint. Returns committed innings state, batting and bowling
scorecards, team details, extras, innings status, target, and match result.
Batting rows follow the persisted batting order and include the batter's
position, runs, balls, boundaries, strike rate, dismissal, status, and current
striker flag. Bowling rows include legal balls, cricket overs notation,
maidens, conceded runs, wickets, wides, no-balls, economy, and current bowler
flag.

The per-innings `status` is `scheduled`, `in_progress`, `paused`,
`innings_break`, `completed`, or `cancelled`. A scheduled match has no
innings rows until the simulator initializes its first innings.

A scheduled match has no initialized innings, so `data.scorecard.innings` is
an empty array. Strike rate and economy are `0` when the denominator is zero,
following the scoring engine's calculation contract. Bowling figures reflect
the persisted MVP scorer values. The current scorer credits the bowler with
batter runs plus wides and no-balls; this API reports that persisted value and
does not recalculate it.

Example response rows:

```json
{
  "success": true,
  "message": "Match scorecard retrieved successfully",
  "data": {
    "scorecard": {
      "matchId": "507f1f77bcf86cd799439011",
      "title": "India vs Australia",
      "status": "live",
      "innings": [{
        "inningsNumber": 1,
        "battingTeam": { "id": "...", "name": "India", "shortName": "IND" },
        "bowlingTeam": { "id": "...", "name": "Australia", "shortName": "AUS" },
        "totalRuns": 42,
        "totalWickets": 1,
        "legalBalls": 36,
        "overs": 6,
        "extras": { "wides": 1, "noBalls": 0, "byes": 0, "legByes": 0, "total": 1 },
        "status": "in_progress",
        "target": null,
        "batting": [{
          "player": { "id": "...", "name": "India Opener One" },
          "battingPosition": 1,
          "runs": 24,
          "ballsFaced": 18,
          "fours": 3,
          "sixes": 1,
          "strikeRate": 133.33,
          "dismissal": null,
          "status": "batting",
          "isCurrentStriker": true
        }],
        "bowling": [{
          "player": { "id": "...", "name": "Australia Pace One" },
          "legalBalls": 12,
          "overs": 2,
          "maidens": 0,
          "runsConceded": 14,
          "wickets": 1,
          "wides": 1,
          "noBalls": 0,
          "economy": 7,
          "isCurrentBowler": true
        }]
      }],
      "result": { "type": null, "winner": null, "summary": "" }
    }
  }
}
```

## Match summary

`GET /api/matches/:id/summary`

Public endpoint. Returns match metadata, teams, toss, persisted lifecycle
status and sequence, a compact score snapshot, run rates, target/chase
requirements when applicable, current batter/bowler identities, and the most
recent six committed deliveries.

`currentInnings` is `null` when the persisted match is not in an active
innings. For a scheduled match, score, overs, and active-player fields are
`null`; during an innings break or after completion, the score snapshot refers
to the most recently initialized innings. Required run rate is `null` when no
target exists. The scoring engine defines zero-denominator current and
required rates as `0`, so no response contains `NaN` or `Infinity`.

Example response:

```json
{
  "success": true,
  "message": "Match summary retrieved successfully",
  "data": {
    "summary": {
      "matchId": "507f1f77bcf86cd799439011",
      "title": "India vs Australia",
      "teams": [
        { "id": "...", "name": "India", "shortName": "IND" },
        { "id": "...", "name": "Australia", "shortName": "AUS" }
      ],
      "venue": "Test Stadium",
      "format": "T20",
      "status": "live",
      "toss": { "winner": null, "decision": null },
      "currentInnings": 1,
      "currentScore": { "runs": 42, "wickets": 1 },
      "currentOvers": 6,
      "currentRunRate": 7,
      "requiredRunRate": null,
      "target": null,
      "runsRequired": 0,
      "remainingLegalBalls": 84,
      "currentStriker": { "id": "...", "name": "India Opener One" },
      "nonStriker": { "id": "...", "name": "India Opener Two" },
      "currentBowler": { "id": "...", "name": "Australia Pace One" },
      "recentDeliveries": [],
      "lastEventSequence": 36,
      "result": { "type": null, "winner": null, "summary": "" }
    }
  }
}
```

## Advanced statistics

`GET /api/matches/:id/statistics`

Public endpoint. Returns event-derived boundaries, dot balls, extras, fall of
wickets, previous/current partnerships, and over-by-over totals and cumulative
run-rate progression. These metrics are produced from committed
`BallEvent` documents through the match's persisted `lastEventSequence`.
When saved innings totals do not reconcile with those committed events, the
API reports an internal consistency error instead of returning misleading
statistics.

Partnership runs include all team runs scored during the partnership; legal
balls exclude wides and no-balls. Fall-of-wicket score includes the wicket
delivery's runs. The last partnership is included in `previousPartnerships`
after an innings completes; `currentPartnership` is then `null`. A scheduled
match has an empty `innings` statistics array.
The MVP does not model DLS, super overs, or advanced dismissal/fielding
statistics; those are not inferred by these endpoints.

Example statistics response:

```json
{
  "success": true,
  "message": "Match statistics retrieved successfully",
  "data": {
    "statistics": {
      "matchId": "507f1f77bcf86cd799439011",
      "lastEventSequence": 36,
      "innings": [{
        "inningsNumber": 1,
        "boundaryCount": { "fours": 5, "sixes": 2, "total": 7 },
        "dotBallCount": 12,
        "extras": { "wides": 1, "noBalls": 0, "byes": 0, "legByes": 0, "total": 1 },
        "currentPartnership": {
          "partnershipNumber": 2,
          "players": [
            { "id": "...", "name": "India Opener One" },
            { "id": "...", "name": "India Opener Two" }
          ],
          "runs": 30,
          "legalBalls": 20,
          "overs": 3.2
        },
        "fallOfWickets": [{
          "wicket": 1,
          "runs": 12,
          "deliveryNotation": "1.6",
          "sequenceNumber": 12,
          "dismissedPlayer": { "id": "...", "name": "India Middle One" },
          "dismissalType": "caught"
        }],
        "previousPartnerships": [{
          "partnershipNumber": 1,
          "players": [
            { "id": "...", "name": "India Opener One" },
            { "id": "...", "name": "India Middle One" }
          ],
          "runs": 12,
          "legalBalls": 12,
          "overs": 2
        }],
        "overByOver": [{
          "overNumber": 0,
          "runs": 8,
          "legalBalls": 6,
          "cumulativeRuns": 8,
          "cumulativeLegalBalls": 6,
          "overs": 1,
          "runRate": 8
        }]
      }]
    }
  }
}
```

## Commentary

`GET /api/matches/:id/commentary`

Public endpoint. Returns commentary derived from the existing event history,
including sequence, innings, delivery notation, batter, bowler, outcome, runs,
wicket details, and stored template commentary.

Optional query parameters:

- `inningsNumber`: `1` or `2`
- `afterSequence`: non-negative match event sequence cursor (exclusive; default `0`)
- `limit`: `1`–`100` (default `50`)

Use the returned `pagination.nextAfterSequence` as the next request's
`afterSequence`. `hasMore` indicates whether the request filled its limit.
Reads are capped at the match version's committed `lastEventSequence`, so an
in-flight simulation write cannot leak a partially committed delivery.

Example:

```text
GET /api/matches/507f1f77bcf86cd799439011/commentary?inningsNumber=1&afterSequence=10&limit=2
```

```json
{
  "success": true,
  "message": "Match commentary retrieved successfully",
  "data": {
    "items": [{
      "sequenceNumber": 11,
      "inningsNumber": 1,
      "deliveryNotation": "1.5",
      "batter": { "id": "...", "name": "India Opener One" },
      "bowler": { "id": "...", "name": "Australia Pace One" },
      "outcome": "Four",
      "runs": {
        "offBat": 4,
        "extras": { "wides": 0, "noBalls": 0, "byes": 0, "legByes": 0 },
        "total": 4
      },
      "wicket": { "isWicket": false, "dismissalType": null, "dismissedPlayer": null },
      "commentary": "A boundary through the covers."
    }],
    "pagination": {
      "afterSequence": 10,
      "nextAfterSequence": 11,
      "limit": 2,
      "hasMore": false
    }
  }
}
```

## Statistics formulas and notation

- Overs notation: `floor(legalBalls / 6) + (legalBalls % 6) / 10`; for example,
  14 legal balls is `2.2` (not decimal `2.33`).
- Current run rate: `totalRuns / legalBalls * 6`; `0` when no legal ball has
  been bowled.
- Required run rate: `max(target - runs, 0) / remainingLegalBalls * 6`;
  `0` when the target is met or no balls remain, and `null` when no chase
  target exists.
- Batter strike rate: `runs / ballsFaced * 100`; `0` for zero balls faced.
- Bowler economy: persisted bowler runs conceded divided by legal balls,
  multiplied by six; `0` for zero legal balls. It uses integer legal balls,
  never decimal overs.

Rates are rounded to two decimal places in these read-model APIs. All four
endpoints use the existing `{ success, message, data }` success envelope and
centralized error envelope. Invalid ObjectIds return `400`; valid but missing
match IDs return `404`.

## Status codes

- `200`: successful retrieval or match control operation
- `201`: match created
- `400`: invalid input or ObjectId
- `401`: missing or invalid authentication
- `403`: authenticated but not an admin
- `404`: team or match not found
- `409`: invalid lifecycle or concurrency conflict
- `429`: rate limit exceeded
- `500`: unexpected server error

## Prediction APIs

Use a transaction-capable MongoDB replica set. All GET requests return 200 on success.
Only the opportunity list is public. Send `Authorization: Bearer <accessToken>` for personal routes.
The API takes identity from the authenticated account. Only users with role `user` can submit.

### Competition over buckets

1. GET `/api/matches/demo/prediction-opportunities` and select an available
   `OVER_RUNS_BUCKET` from `data.items`. Read `data.serverTime`, `cycleId` (Match ObjectId),
   `demoCycle` when present, `innings`, `over`, `allowedSelections`, `rewardPoints`,
   `adjacentPoints`, `opensAt` and `closesAt`. With `locksBefore: FIRST_ATTEMPT`
   the first attempt closes admission even before the safety expiry.
2. POST `/api/matches/:id/predictions` with a fan Bearer JWT and JSON.
   Use `demo` for the active cycle or pin the returned cycleId in the path
   to prevent a delayed request crossing a rollover. Example for over 9 only:

```json
{"innings":1,"over":9,"bucket":"6-10"}
```

Use integers 1-2 and 1-20 and one of `0-5`, `6-10`, `11+`. No other fields.
201 returns `data.prediction` with a PENDING pick. Invalid input returns 400,
missing authentication 401, wrong role 403, missing match 404,
duplicate or closed target 409 and rate limiting 429.

3. GET `/api/predictions/me?predictionType=OVER_RUNS_BUCKET&matchId=<cycleId>`
   with the same JWT. After settlement inspect `actualRuns`, `actualOutcome`,
   `status` and `pointsAwarded`. For example 11 runs against 6-10 yields ADJACENT and 3.
4. GET `/api/matches/demo/leaderboard?page=1&limit=20` publicly. Use the physical
   match ID for a finished cycle. Global standings include other prediction types.

### Public availability

`GET /api/matches/:id/prediction-opportunities` returns an empty items array outside eligible windows.

```json
{
  "success": true,
  "message": "Available prediction opportunities",
  "data": {
    "serverTime": "2026-12-25T10:00:01.000Z",
    "items": [{
      "id": "bbbbbbbbbbbbbbbbbbbbbbbb",
      "matchId": "aaaaaaaaaaaaaaaaaaaaaaaa",
      "predictionType": "NEXT_BALL",
      "opportunityKey": "ball:43",
      "targetSequence": 43,
      "inningsNumber": 1,
      "allowedSelections": ["WICKET", "WIDE", "NO_BALL", "BOUNDARY", "DOT", "RUNS"],
      "opensAt": "2026-12-25T10:00:00.000Z",
      "closesAt": "2026-12-25T10:00:07.000Z",
      "rewardPoints": 10,
      "status": "OPEN",
      "revision": 1,
      "available": true
    }]
  }
}
```

Create a new scheduled match with a future scheduledAt for a MATCH_WINNER opportunity.
Its options are the two team IDs and the reward is 100. The earlier of the scheduled
deadline and start lock closes the window. No late backfill occurs.

NEXT_BALL uses the next match-wide persisted sequence, including wides and no-balls.
Set SIMULATION_INTERVAL_MS to at least 10000 for seven-second windows. Pausing locks
the current sequence. Resume skips that target. Breaks and terminal matches have no
available opportunities. The second innings continues the sequence.

### Submit and retrieve

`POST /api/predictions` accepts exactly two fields. For a winner pick use one returned team ID as selection.

```json
{ "opportunityId": "bbbbbbbbbbbbbbbbbbbbbbbb", "selection": "BOUNDARY" }
```

Example 201 response

```json
{
  "success": true,
  "message": "Prediction accepted",
  "data": {
    "prediction": {
      "id": "cccccccccccccccccccccccc",
      "matchId": "aaaaaaaaaaaaaaaaaaaaaaaa",
      "opportunityId": "bbbbbbbbbbbbbbbbbbbbbbbb",
      "predictionType": "NEXT_BALL",
      "targetSequence": 43,
      "selection": "BOUNDARY",
      "submittedAt": "2026-12-25T10:00:02.000Z",
      "lockDeadline": "2026-12-25T10:00:07.000Z",
      "status": "PENDING",
      "pointsAwarded": 0
    }
  }
}
```

MongoDB admits only OPEN windows with opensAt <= database time < closesAt.
The conditional counter increment and insert share one transaction. Closure writes the
same window before the simulator draws. A duplicate aborts both writes. A successful
admission can receive its HTTP response after closing. On timeout check history.

- `GET /api/predictions/:id` returns the owner's data.prediction or 404.
- `GET /api/predictions/me?predictionType=NEXT_BALL&status=PENDING&limit=20`
  accepts optional matchId, predictionType, status, limit (1-50) and cursor.
  Results use descending submittedAt then descending ID. Pass data.pagination.nextCursor
  unchanged with the same filters while hasMore is true. Each data.items entry has the
  prediction shape above.
- `GET /api/predictions/me/summary` reads only the owner's predictions and ledger.
  Accuracy is `100 * correct / (correct + incorrect + adjacent)`, rounded to two decimal places or 0 before grading.
  Example data for one pending pick

```json
{
  "totalPredictions": 1, "pendingPredictions": 1, "correctPredictions": 0,
  "incorrectPredictions": 0, "voidPredictions": 0, "totalPoints": 0, "accuracyPercent": 0
}
```

### Prediction errors

```json
{"success":false,"message":"Invalid selection","errors":[{"path":"selection","message":"Choose one of the available options"}]}
```

| HTTP | Meaning |
| --- | --- |
| 400 | Invalid ID, body, selection or history filters |
| 401 | Missing or invalid credentials |
| 403 | Admin trying to participate |
| 404 | Missing resource or another owner's prediction |
| 409 | Duplicate, expired, premature or stale submission |
| 429 | Global IP limit or more than 10 submission attempts per account in 10 seconds |
| 503 | Unsupported submission transaction or exhausted transaction retries |

See [manual collection checks](thunder-client/README.md#prediction-apis) and
[architecture](prediction-system-design.md). The backend settles predictions asynchronously. After a result, read history again
for status, actualOutcome, evaluatedAt and pointsAwarded. VOID has no actualOutcome.
Total points come from the append-only ledger. A disconnected client can refetch
history and summary without replaying the submission. No manual grading or award route exists.

## Leaderboard APIs

| GET route | Access | Result |
| --- | --- | --- |
| `/api/leaderboard` | Public | Global standings |
| `/api/leaderboard/matches/:matchId` | Public | Standings for one match |
| `/api/matches/:matchId/leaderboard` | Public | M4 buckets only, including active cycle via demo |
| `/api/leaderboard/me` | Bearer JWT | Personal global rank |
| `/api/leaderboard/matches/:matchId/me` | Bearer JWT | Personal match rank |

Public pages accept integer page (1-999999, default 1) and limit (1-50, default 20).
Personal routes accept no query fields. Identity comes from the verified account.
All routes are read-only and respect the API limiter.

Example response for `GET /api/leaderboard?page=1&limit=1`

```json
{
  "success": true,
  "message": "Leaderboard retrieved",
  "data": {
    "totalParticipants": 4,
    "pagination": { "page": 1, "limit": 1, "totalPages": 4, "hasMore": true },
    "items": [{
      "userId": "aaaaaaaaaaaaaaaaaaaaaaaa",
      "displayName": "Asha",
      "rank": 1,
      "totalPoints": 110,
      "totalPredictions": 5,
      "correctPredictions": 2,
      "incorrectPredictions": 1,
      "pendingPredictions": 1,
      "voidPredictions": 1,
      "accuracyPercent": 66.67
    }]
  }
}
```

Personal routes return `data.totalParticipants` and `data.entry` with the same row
fields. Without picks in scope, the entry has a null rank and zero counts, points
and accuracy. An empty board returns 200 with zero participants, zero pages and
an empty items array. Pages beyond the end return no items.

Rank uses ledger points only. Ties share rank and skip the corresponding positions
(1, 2, 2, 4). Display order then uses correct count descending, earliest achievement
time and user ID. All match states retain their scoped activity. Pending and void
picks count toward participation and totals but never accuracy. Pages can shift
between reads. See [aggregation details](prediction-system-design.md#leaderboard-reads).

Invalid IDs, unknown parameters and malformed pagination return 400. Personal
routes require a valid JWT or return 401. Unknown matches return 404 and
throttled requests return 429. No request can set a score, rank or participant ID.

### Cross-checking predictions and rankings

After POST /api/predictions, save the returned prediction ID before listing
another opportunity. After settlement compare GET /api/predictions/:id with
GET /api/predictions/me/summary and GET /api/leaderboard/me. Compare the
history filtered by matchId with GET /api/leaderboard/matches/:matchId/me.
Points come from the ledger and accuracy excludes pending and void entries.
Shared rank is computed before paging. Private notifications and public
leaderboard invalidations arrive after commit and can be missed. Refetch
after reconnect. See [manual checks](thunder-client/README.md#prediction-apis).
