# Krikbuzz Live architecture

[Setup](README.md) · [AI usage](AI_USAGE.md) · [Verification](CHECKLIST.md)

One Node.js process owns the simulated match `demo`. The delivery sequence is global across innings. A single writer keeps the order of score updates, predictions and replay easy to inspect.

```mermaid
flowchart LR
  B[Mobile web client] -->|HTTPS| API[Node HTTP routes]
  B -->|last sequence| WS[WebSocket hub]
  WS -->|replay then live events| B
  B --- P[Service worker and saved innings]
  T[2.5 second simulator] --> D[Build ball and local commentary]
  API -->|admin simulate| D
  D -->|insert ball and settle picks| DB[(Turso primary)]
  DB -->|commit acknowledged| WS
  DB <-->|sync and write through| R[(Embedded libSQL replica)]
  R -->|history and leaderboard| WS
  API <--> R
  API <-->|questions, chat and voice| G[Groq]
  R --> S[Innings recap]
  S <-->|fact selection| G
  S --> WS
  D -.->|after commit on wicket| N[Web Push]
  N -.-> B
```

The diagram shows production. Local development uses a single SQLite database in WAL mode. [database.js](database.js) chooses the storage driver. [server.js](server.js) serves the browser assets, HTTP endpoints and WebSocket upgrades on the same port.

## One ball from tick to screen

1. On startup the server reads the last stored snapshot, restores the latest completed innings recap and attempts a delivery. A 2.5-second timer drives subsequent ticks. A shared in-flight promise prevents overlapping delivery writes. Slow storage or downtime can extend the interval.
2. The simulator alternates teams at ten wickets or 120 legal balls. A wide or no-ball adds one extra and consumes no legal delivery. Overs are displayed as whole overs plus remaining balls. For example, 46 legal balls means 7.4 overs. At 92 runs the rate is `92 × 6 / 46 = 12.00`. The simulator omits byes and leg byes.
3. [commentary.js](commentary.js) samples up to 28 local word transitions and fills slots from the ball. The bounded work runs inline with no provider request. A basic scorecard line survives generation failure.
4. In production the server inserts the JSON snapshot through Turso's HTTP pipeline. A database trigger settles predictions in that same write. A duplicate sequence is ignored and the server refreshes from storage. It does not publish a newly generated ball before acceptance.
5. On success, the server updates the in-memory head, broadcasts the ball and refreshes the embedded replica. It then schedules wicket alerts and recaps as appropriate and publishes the updated leaderboard at settlement. This keeps external AI and push requests off the score delivery path.

### How a reconnecting fan catches up

The browser stores the current innings and last processed `seq`. A fresh browser fetches the current innings from the REST history endpoint. A reconnecting browser in that innings opens the socket with its saved sequence. If innings changed, the UI refreshes the current innings. The history API still exposes older balls.

For a client at 240 with a server head of 242, the hub marks the socket as replaying and queries `seq > 240 ORDER BY seq LIMIT 64`. It sends 241 and 242. If 243 landed during replay, the hub reads again before enabling live ball delivery. Live broadcasts skip replaying sockets for ball events. Only balls have this replay guarantee. Chat and rankings have separate read endpoints.

Replay pauses above 256,000 queued bytes. The live send path terminates a socket above 1,000,000 queued bytes so it can reconnect. The REST history route is unpaginated. Prefer a recent cursor on the public demo.

## Data model

| Table | Key and important fields | Purpose |
| --- | --- | --- |
| `users` | `id`, unique email, name, salt, hash, role | Salted scrypt passwords and server-assigned roles |
| `sessions` | hashed token, uid, expires | SHA-256 digest of a random bearer token, valid for 24 hours |
| `balls` | `seq` primary key, data | JSON delivery, team, wickets, totals, batter stats, strike, commentary and timestamps |
| `picks` | composite key `(uid, innings, overNo)`, bucket, points | One pick per fan per over. Null points mean unsettled. |
| `chat` | id, uid, text, time | Accepted messages. Recent history returns up to 50. |
| `recaps` | innings, data | Latest saved version of each innings summary and three highlights |
| `pushKeys`, `subscriptions` | key id or endpoint, subscription data, uid, expiry | VAPID material and temporary opt-ins |

The schema assumes a single match. [scorecard.js](scorecard.js) derives batting, bowling, partnerships and phase totals from events. A scoreless wicket counts as a dot. Wides do not count as balls faced. Simulated wickets are credited to the bowler.

### Prediction locking and points

The server waits for any pending delivery and calculates the target from the latest ball. When over 5 starts, the target becomes over 6. Over 20 points to over 1 of the next innings. Clients cannot choose an earlier target. The unique pick key prevents double submissions.

The `settle_over` trigger runs after the sixth legal ball or an innings-ending ball. It maps `0-5`, `6-10` and `11+` to indices 0, 1 and 2. Distance 0 earns 10, distance 1 earns 3 and distance 2 earns 0. For example, 10 actual runs earns an `11+` pick 3 points. At innings end, unused future picks for that innings are deleted. The leaderboard sums each user's settled points across innings.

## API contract

Use `demo` for `:id`. Send JSON unless indicated. Authenticated calls use `Authorization: Bearer <token>`. Public signup ignores a supplied role. Protected routes look up the session and current database role.

| Method and path | Request and result |
| --- | --- |
| `GET /api/health` | `{"status":"ok"}`. Process check only. |
| `POST /api/auth/signup` | `{email,password,name}` → `{token,user}` |
| `POST /api/auth/login` | `{email,password}` → `{token,user}` |
| `GET /api/matches` | `serverTime` and `matches` with the latest ball, next prediction target and AI states |
| `GET /api/matches/:id/balls?since=<seq>` | `{balls}` strictly after the cursor in ascending order |
| `/ws?matchId=<id>&since=<seq>` | WebSocket upgrade. Each ball has `type` equal to `ball` and an increasing integer `seq`. Also sends `board`, `chat` and `recap` events. |
| `POST /api/matches/:id/predictions` | Signed in. `{innings,over,bucket}`. Duplicate or late pick returns 409. |
| `GET /api/matches/:id/leaderboard` | `{leaderboard}` ranked by cumulative points |
| `GET /api/matches/:id/chat` | `{messages}` in chronological order |
| `POST /api/matches/:id/chat` | Signed in. `{text}` of 1–300 characters. Blocked 422, throttled 429, moderator unavailable 503. |
| `POST /api/matches/:id/ask` | Signed in. `{question}` → `{answer,source}` |
| `POST /api/matches/:id/simulate` | Admin only. Adds a delivery. Missing session 401, fan 403. |
| `GET /api/matches/:id/scorecard` and `GET /api/matches/:id/summary` | Current scorecard and most recent completed recap respectively |
| `POST /api/matches/:id/transcribe` | Signed in. Raw audio up to 1 MiB, five requests per minute per user. Returns editable text. |
| `GET /api/matches/:id/push` and `POST /api/matches/:id/push` | Public VAPID key and authenticated subscription management |

## Failure modes and scaling

- **Provider outage.** Questions use scorecard lookups and refuse unsupported requests. The configured moderator fails closed. Recaps keep three factual highlights. See [model routing and budgets](AI_USAGE.md).
- **Network loss.** The service worker caches public shell files only. The browser saves the latest innings in local storage. The session also lives in local storage, so script injection would expose it. Offline writes are unavailable. Wicket alerts are best effort with a 45-second TTL and one-hour subscription. Replay does not resend them.
- **Storage or host failure.** Turso survives Render restarts. New score events require a confirmed write. A sleeping process produces no balls. The GitHub check verifies both health and advancing sequence. A separate five-minute scheduler checks health. Free-tier gaps and cold starts remain possible.
- **At 100,000 fans.** One process would spend substantial time serializing and sending events, especially during reconnect bursts. Synchronous replica operations and unbounded REST reads add pressure. First measure event-loop delay, queue depth and memory. Then separate the writer, elect one simulator leader, distribute committed sequences over Redis pub/sub to multiple hubs, and replay gaps from persistent history. Share rate limits and AI budgets, page REST reads and add retention. Redis and multi-instance fan-out remain proposed work.
