# Krikbuzz Live

[Open the live demo](https://krikbuzz-live-vnlj.onrender.com/) · [Architecture](ARCHITECTURE.md) · [Test results](CHECKLIST.md) · [AI usage log](AI_USAGE.md)

A mobile cricket match centre for India AI Open Round 2. Follow a ball, predict the next over, and ask who leads the scoring. The **demo** match is simulated. India and Australia alternate independent T20 innings even when no real fixture is on. There is no chase or declared winner.

## Try it in two minutes

1. Open the demo in two browser windows. Watch the score and commentary advance about every 2.5 seconds. Open **Scorecard** for individual figures or **Analytics** for partnerships and over totals.
2. Choose **Sign in → Create account**. Enter a display name, a unique email and a new password of at least eight characters. Use test data. Display names and accepted chat messages are public.
3. Predict `0-5`, `6-10` or `11+` before the target over starts. A correct bucket earns 10 points, an adjacent bucket 3, and the opposite bucket 0. Check **Ranks** after the over.
4. Ask “Who is the top scorer?” and compare with the batting table. Ask “Who will win?” to see a refusal. The score may change while an answer is in flight.
5. Disconnect one window for several deliveries, then reconnect. Compare the newest ball and score across both windows. For exact replay checks use `fanout.js` below.

## Run locally

Use Node.js 24 and npm. From a fresh checkout, run the following commands in PowerShell.

```powershell
git clone https://github.com/Hits-p/krikbuzz-live.git
cd krikbuzz-live
npm ci
Copy-Item .env.example .env
npm start
```

On macOS or Linux use `cp .env.example .env` for the copy step. Preserve an existing `.env`. Open [localhost on port 3000](http://localhost:3000). The server creates `match.db` on first start. The simulator, scorecard, predictions and local commentary work without an API key.

### Test logins

| Environment | Email | Password | How to use |
| --- | --- | --- | --- |
| Public demo | Your own test email | Your chosen test password | Register a fan, then sign in again. There is no shared live password. |
| Isolated fan test | `fan@example.test` | `password123` | Created by `smoke.js` during `npm test` |
| Isolated admin test | `admin@example.test` | `test-admin-only` | Created by the same in-memory test server |

The two fixture logins disappear when the test exits. For interactive local admin testing, set `ADMIN_EMAIL` to an unused address and `ADMIN_PASSWORD` to a private password of at least 12 characters in `.env` before startup. Use a separate fan account to check the 403 response. Never put a production admin password in this repository. The simulation endpoint advances the match.

### Configuration

Start from [the environment example](.env.example). Restart after changes.

| Variable | Purpose |
| --- | --- |
| `PORT`, `DB_PATH` | Default port 3000 and local SQLite file `match.db` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional server-side admin bootstrap. Existing fans are never promoted by signup. |
| `GROQ_API_KEY`, `GROQ_MODEL` | Private [Groq key](https://console.groq.com/keys) and primary question classifier. Default `openai/gpt-oss-20b`. Windows users can run `Setup-Groq.cmd`. |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Set both for a dedicated Turso database. Leave both blank for local SQLite. |
| `TURSO_REPLICA_PATH` | Writable local replica path when Turso is enabled. Use a separate file for each database. |
| `VAPID_SUBJECT` | Replace the example with a real HTTPS contact page or `mailto:` address for push. |

Keep secrets in the host environment or ignored local files. The Windows setup helpers store plain text locally. Never share those files. Use a separate development database so a second simulator cannot write to the live match.

## Feature status

| Area | Implementation and limits |
| --- | --- |
| M1–M2 | Fan/admin roles, expiring bearer sessions, persistent deliveries, legal-ball scoring and run rate. |
| M3 | WebSocket broadcast and ordered replay from `since`. See [measurements](CHECKLIST.md). |
| M4–M5 | Server-locked predictions, cumulative leaderboard, moderated chat and per-user rate limit. Without Groq only a word filter runs. |
| M6 | Local trigram commentary trained from edited Groq examples. Each delivery gets a line, but wording can repeat and there is no per-ball LLM call. Groq classifies questions against stored facts. |
| M7 | Skip link, keyboard focus indicators, named controls and pause/resume for the live score. See [accessibility checks](CHECKLIST.md#accessibility-audit). |
| G1–G2 | One server, no Redis. Every innings has a recap with three highlights. Groq selects verified sentences and highlights when viewers are connected and budget allows. |
| Bonuses | Offline scorecard, voice questions and opt-in wicket alerts implemented. All three passed user testing on one phone before the latest UI changes. |

### Reading at your own pace

Use **Pause score** to freeze the scoreboard, commentary, scorecard and charts. The socket continues receiving deliveries. Predictions return when you select **Resume score**. Chat and Ask still use the live match. Press Tab on page entry for **Skip to score**. The **Ask** navigation link goes straight to the question form.

### Try the bonuses

Use HTTPS or localhost. Load a score and wait for **Offline ready**, then reload offline. The saved innings stays readable, while writes require a connection. For voice, sign in and choose **Record question**. Stop to send the clip for transcription or cancel to discard. Recording sends automatically after 15 seconds. Review the text before asking. **Wicket alerts** subscribes a supported browser for one hour with permission. Use the same control to opt out.

## Test and deploy

```sh
npm test
node fanout.js
node fanout.js https://krikbuzz-live-vnlj.onrender.com
```

The first command runs isolated tests, including contract, scoring, AI fallback, Web Push mocks and restart checks. The second starts its own local 50-client test. The third opens 50 connections to the live deployment. Use it sparingly. See [the API contract](ARCHITECTURE.md#api-contract) and [verification checklist](CHECKLIST.md).

Production runs one Node service on Render Free with Turso persistence. Use `npm ci` to build, `npm start` to run, HTTPS with WebSocket upgrades and `/api/health` for health checks. Free hosting can sleep or exhaust its shared allowance. Monitoring cannot guarantee uninterrupted service.

For an optional one-time migration, stop the source writer and take a consistent SQLite snapshot. Use `Setup-Turso.cmd` to create an ignored `.env.turso` for an **empty** destination, then run `node --env-file=.env.turso migrate.js PATH_TO_SNAPSHOT`. Verify row counts before switching. Sessions, push keys and subscriptions are excluded. Sign in and subscribe again. Use a fresh target after an interrupted import.
