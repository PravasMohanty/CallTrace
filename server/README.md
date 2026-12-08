# CallTrace

CallTrace is a simulated communication-session diagnostics backend built with Node.js, Express, SQLite, Zod, and Socket.IO. It does not stream audio/video and does not measure real WebRTC network quality.

## Requirements

- Node.js 20 or newer
- npm
- Linux, macOS, or Windows

No database server is required. SQLite data is stored locally.

## Installation

```bash
cd server
npm install
cp .env.example .env
```

Edit `.env` as needed:

```dotenv
PORT=3000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
# DB_PATH=/absolute/path/to/calltrace.db
```

When `DB_PATH` is omitted, the development database is `data/calltrace.db`. Test data always uses a separate process-specific temporary database.

## Starting the server

Development mode with automatic restart:

```bash
npm run dev
```

Normal start:

```bash
npm start
```

If no `.env` exists, `server.js` falls back to port `3001`. With the supplied `.env.example` copied to `.env`, use port `3000`.

Verify startup:

```bash
curl http://127.0.0.1:3000/api/health
```

Expected response:

```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "service": "CallTrace",
    "database": "connected"
  }
}
```

Stop a server with `Ctrl+C`. If port `3000` is already in use:

```bash
ss -ltnp | grep ':3000'
kill <PID>
```

## Automated tests

Run the isolated API test suite:

```bash
npm test
```

The suite uses Mocha, Chai, Supertest, and a temporary SQLite file under `/tmp`. It covers session creation, validation, participant creation, event ordering, diagnostics, invalid participant/session combinations, and repeated session-ending requests. It never resets or modifies `data/calltrace.db`.

Run one test file:

```bash
npx mocha test/api.test.js --timeout 10000
```

## REST API overview

Base URL:

```text
http://127.0.0.1:3000/api
```

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Health check |
| `POST` | `/sessions` | Create a session |
| `GET` | `/sessions` | List sessions |
| `GET` | `/sessions/:sessionId` | Retrieve a session |
| `PATCH` | `/sessions/:sessionId/end` | End a session |
| `POST` | `/sessions/:sessionId/participants` | Add a participant |
| `GET` | `/sessions/:sessionId/participants` | List participants |
| `POST` | `/sessions/:sessionId/events` | Record a lifecycle event |
| `GET` | `/sessions/:sessionId/timeline` | Get chronological events |
| `GET` | `/sessions/:sessionId/diagnostics` | Get diagnostics |
| `GET` | `/analysis/summary` | Get aggregate analytics |
| `GET` | `/analysis/sessions/:sessionId` | Get session analytics |
| `GET` | `/analysis/participants/:participantId` | Get participant analytics |

Pagination:

```text
GET /api/sessions?limit=50&offset=0&status=active
GET /api/sessions/:sessionId/timeline?limit=100&offset=0
```

## Manual REST workflow

```bash
BASE_URL=http://127.0.0.1:3000/api
curl -s "$BASE_URL/health"

curl -s -X POST "$BASE_URL/sessions" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Engineering Stand-up"}'
```

Save the returned session `id` as `SESSION_ID`, then create a participant:

```bash
SESSION_ID='<session-id>'

curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/participants" \
  -H 'Content-Type: application/json' \
  -d '{"displayName":"Alice"}'
```

Save the participant `id` as `PARTICIPANT_ID`:

```bash
PARTICIPANT_ID='<participant-id>'

curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/events" \
  -H 'Content-Type: application/json' \
  -d '{"participantId":"'"$PARTICIPANT_ID"'","eventType":"connected"}'

curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/events" \
  -H 'Content-Type: application/json' \
  -d '{"participantId":"'"$PARTICIPANT_ID"'","eventType":"disconnected","metadata":{"reason":"simulated"}}'

curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/events" \
  -H 'Content-Type: application/json' \
  -d '{"participantId":"'"$PARTICIPANT_ID"'","eventType":"reconnecting"}'

curl -s -X POST "$BASE_URL/sessions/$SESSION_ID/events" \
  -H 'Content-Type: application/json' \
  -d '{"participantId":"'"$PARTICIPANT_ID"'","eventType":"reconnected"}'
```

Retrieve diagnostics and end the session:

```bash
curl -s "$BASE_URL/sessions/$SESSION_ID/timeline"
curl -s "$BASE_URL/sessions/$SESSION_ID/diagnostics"
curl -s "$BASE_URL/analysis/summary"
curl -s -X PATCH "$BASE_URL/sessions/$SESSION_ID/end"
```

Ending the same session again returns `409 Conflict`.

## Event format

```json
{
  "eventId": "optional-duplicate-protection-id",
  "participantId": "participant-uuid",
  "eventType": "disconnected",
  "occurredAt": "2026-12-08T12:00:00.000Z",
  "metadata": {
    "reason": "simulated"
  }
}
```

Supported event types: `connected`, `disconnected`, `reconnecting`, `reconnected`, `failed`, and `closed`.

Zod validates request bodies. Participant IDs must belong to the session in the URL. Supplying an existing `eventId` returns `409 Duplicate Event`.

## Lifecycle state rules

```text
connected -> disconnected -> reconnecting -> connected
connected -> failed
connected/disconnected/reconnecting/failed -> left
```

Invalid transitions and updates to participants who have left return `409 Conflict`.

## Metric definitions

- `totalInterruptions`: disconnection periods that begin on `disconnected`.
- `totalReconnections`: interruptions closed by `reconnected`.
- `failedConnections`: number of `failed` events.
- `totalDowntimeMs`: completed disconnection periods plus unresolved periods until the observation-window end.
- `averageRecoveryMs`: average interruption-to-`reconnected` duration. Unresolved interruptions are excluded.
- `reliabilityPct`: aggregate participant availability in the observed session window, constrained to `0–100`.

The observation window starts at `started_at` and ends at `ended_at`, or at the latest event time for active sessions. Repeated `disconnected` events do not create additional interruptions or double downtime.

These values describe simulated application behavior, not real network latency, packet loss, jitter, or WebRTC quality.

## Socket.IO usage

Socket.IO uses the server origin, not `/api`:

```text
http://127.0.0.1:3000
```

Install a Node.js client:

```bash
npm install socket.io-client
```

```js
const { io } = require('socket.io-client');

const socket = io('http://127.0.0.1:3000');

socket.on('connect', () => {
  socket.emit('session:join', { sessionId: '<session-id>' }, (reply) => {
    console.log(reply);
  });
});

socket.on('participant:updated', (participant) => console.log(participant));
socket.on('connection:event', (event) => console.log(event));
socket.on('diagnostics:updated', (metrics) => console.log(metrics));
```

Broadcast events:

- `participant:updated` — participant state changed
- `connection:event` — lifecycle event committed
- `diagnostics:updated` — recalculated diagnostics

A valid client joins room `session:<sessionId>`. Joining a nonexistent session returns:

```json
{
  "success": false,
  "error": "Session not found"
}
```

## Simulated data

With the server running:

```bash
npm run simulate
```

The simulator creates a simulated session, two participants, connection events, a disconnection, reconnecting state, and a successful reconnected event.

Use a different API origin:

```bash
CALLTRACE_URL=http://127.0.0.1:3000/api npm run simulate
```

## HTTP status codes

- `200` — successful read/update
- `201` — session, participant, or event created
- `400` — validation error
- `404` — session, participant, route, or resource not found
- `409` — invalid lifecycle transition or duplicate/conflicting operation
- `500` — unexpected server error

## Database

SQLite is initialized from `config/schema.sql` on startup. Tables include `sessions`, `participants`, `connection_events`, and `session_metrics`. Foreign keys, indexes, unique constraints, parameterized queries, and transaction-based event writes protect data integrity.

## Troubleshooting

### Port already in use

```bash
ss -ltnp | grep ':3000'
kill <PID>
```

Alternatively set another port:

```dotenv
PORT=3002
```

Update REST and Socket.IO URLs to port `3002`.

### Nodemon crashes after an edit

Check the terminal for a syntax error, save the file again, or restart:

```bash
npm run dev
```
