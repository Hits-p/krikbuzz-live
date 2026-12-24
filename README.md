# Krikbuzz Live

Use Node 24. Run npm ci, copy .env.example to .env, then npm start. Open http://localhost:3000 in two windows. Run npm test for an isolated in-memory smoke test on port 19283.

## Test logins
Choose Sign in → Create account. Use a unique email and 8+ character password. No public accounts are seeded. The smoke test creates fan@example.test / password123 and admin@example.test / test-admin-only in memory only. For an actual admin, configure a fresh ADMIN_EMAIL and a private ADMIN_PASSWORD of at least 12 characters before starting.

## Status
- Demo alternates India and Australia in independent 20-over innings every 120 legal deliveries or ten wickets. No chase or match winner. Over numbers start at 1. Predict during the preceding over. Rankings accumulate across innings.
- Bearer sessions last 24 hours. Read endpoints and ball streams are public. Sign in for writes. Admin simulate adds one delivery.
- AI usage log — Codex generated the initial implementation, smoke test and docs. Review each function and record your own changes and testing before submission.
- A local trigram model generates commentary. Groq handles intent classification and chat moderation. Local rules are used without credentials.
- Single server, no Redis. GET /api/matches/demo/summary returns the latest completed innings recap with three scorecard highlights. Groq selects two verified sentences for an extractive summary and ranks three highlights. A local recap remains available during outages. Browser accessibility and load testing pending.

## Deployment
Use one always-on Node web service with WebSocket upgrades, HTTPS and a persistent disk. Set DB_PATH to a writable file on that disk. Use npm ci and npm start. Keep secrets in host environment settings. Test signup, duplicate picks, abusive chat, unsupported questions and offline reconnect in incognito. Keep the service running through January 31. Create a disposable fan login for reviewers and document it before submitting.


## Groq setup
1. Create a private key at https://console.groq.com/keys. On Windows run Setup-Groq.cmd and paste it in the hidden prompt. Alternatively set GROQ_API_KEY on the server. Never commit .env. The key is stored as plain text in that ignored file.
2. Restart with npm start. The server sends innings recap facts, questions, voice clips and chat text to Groq. No account emails or passwords are included. Check the status below Ask the match and test with a disposable fan.
3. Ask "Who is the top scorer?" and compare the answer against Scorecard. Try "Who will win?" for refusal. Test respectful chat and an insult. HTTP 422 means rejected. HTTP 503 means no reliable verdict.
4. Commentary uses zero Groq requests at runtime. Codex used one Groq gpt-oss-20b request for examples, reviewed and edited them, and added factual slots in commentary.js. A small statistical language model trained at startup generates each line locally. Wording can repeat. This is not per-ball LLM inference. Run node commentary.test.js to simulate a day. Other features still consume the shared Groq quota.
5. On timeout or quota exhaustion the live score continues with factual commentary. Questions can fall back to exact local patterns. Chat fails closed when configured. The matches API reports separate states for questions, summaries and moderation. Tests use simulated responses and an isolated server without credentials.
GET /api/matches/demo/scorecard returns the live innings. Five bowlers rotate in order. Older deliveries use the same inferred rotation. All simulated wickets credit the bowler. Balls faced exclude wides. Legal deliveries exclude wides and no-balls. Scoreless wickets count as dots.

Voice Q&A works in supported browsers on HTTPS or localhost. Sign in and tap Record question. Speak in English, then stop to send the clip to Groq Whisper. Recording automatically sends at 15 seconds. Cancel earlier to discard. Edit the transcript before pressing Ask. Read aloud uses browser speech synthesis where supported.

## Offline PWA and wicket alerts
Use HTTPS or localhost. Open the match online once and wait for Offline ready and a score. Install app opens the available browser prompt or instructions. The latest innings is stored in this browser. Reload offline to see the saved scorecard and analytics. Live actions require a connection.

Sign in and choose Wicket alerts for one hour on this device. Allow notifications when prompted. Use the same control to opt out. Push requires browser and OS support. Before public deployment set VAPID_SUBJECT to your real HTTPS contact page or mailto address instead of the placeholder. Keep the SQLite volume private and persistent. Test a real wicket with the tab in the background.

## Optional Turso storage
Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN together as private hosting variables. Use a dedicated libSQL database and one simulator instance. Set TURSO_REPLICA_PATH to a fresh writable filename such as /tmp/krikbuzz-replica.db on Render. Local development defaults to SQLite. Keep the local simulator disconnected from production.

Setup-Turso.cmd saves credentials in ignored .env.turso for the one-time import. Only use a trusted, consistent SQLite snapshot. Run node --env-file=.env.turso migrate.js PATH_TO_SNAPSHOT before the first deployment. The importer refuses a nonempty destination. It excludes login sessions, notification subscriptions and push credentials. If interrupted, use a fresh database and verify row counts before switching. Users must sign in again. Do not attach the same database to multiple simulator processes.

### Production roles and moderation
Production uses a private admin record with a salted scrypt hash in Turso. Public registration always creates fans. For local admin tests use the in-memory smoke suite. Never publish a production password or session. The simulator endpoint adds one real delivery when tested as admin.
Chat counts five valid attempts per fan per ten seconds, including blocked messages. A word filter rejects obvious abuse before Groq. Chat uses gpt-oss-safeguard-20b with gpt-oss-120b as a fallback when unavailable. Per-model cooldowns isolate recap quota failures. Both models have finite quotas. Unavailable moderation returns 503, a blocked verdict returns 422, and only allowed messages are stored and broadcast. GET /api/matches reports moderationState separately from the main model.

### Free-tier AI budgets
Ask the Match shares pending classifications and keeps up to 256 question and roster combinations. It always computes figures from the requested innings snapshot. The default GPT-OSS model gets up to 85 attempts per rolling day. Qwen serves up to 25 backup questions and 60 watched recaps. Each model allows four attempts per minute, with one Qwen slot reserved for summaries. Counters are in memory and reset on restart. Provider limits, other apps sharing the key and token consumption can reduce availability. A low remaining-request header pauses that model for an hour. HTTP 429 triggers backoff. Common questions still work locally, and every innings gets three factual highlights even without Groq.
