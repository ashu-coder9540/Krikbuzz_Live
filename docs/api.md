# Match Management REST API

Base URL: `http://localhost:5000`

All successful responses use:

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
