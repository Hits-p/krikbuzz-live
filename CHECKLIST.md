# Krikbuzz Live · Round 2 checks

Local tests on Node 24. No public URL has been tested. Run npm ci and npm test, then node fanout.js. Run node fanout.js https://YOUR-HOST against a separate deployment with synchronized clocks. The remote test reads the public match and opens sockets without creating accounts or modifying the match.

| Requirement | Evidence | Remaining checks |
| --- | --- | --- |
| M1 | Fan signup, login, incorrect password, role injection, unauthenticated 401, fan 403, admin simulation passed | Configure a distinct private admin on the host |
| M2 | Scorecard fixtures for extras, a full 120 legal balls, maidens and all-out passed. API totals reconcile | Restart on the mounted disk and check saved state |
| M3 | 50 local WebSockets × 5 live deliveries, 250 received in sequence. Monotonic clock from before SQLite write to receipt. p95 18.6 ms, maximum 20.7 ms. Disconnected client recovered two deliveries then received live data in order | Repeat remotely. Local timing excludes the internet and hosting proxy |
| M4 | Three fans in different buckets, point calculations, duplicate and late rejection, live board passed | Repeat on public URL |
| M5 | Five realtime messages delivered, sixth HTTP 429, abuse 422. Isolated suite uses offline filter. Groq separately tested with synthetic messages | Check provider availability and quota in production |
| M6 | Provider tested locally. Top scorer, unknown question rejection, commentary and fallback tested | Cached default reuses generated reactions. Fresh mode needs quota for roughly 32,000 calls/day plus Q&A, chat and summaries. Provider failures use factual fallback. Do not claim unique AI text per ball |
| M7 | Local responsive views and reconnect previously exercised | Public incognito, keyboard and screen reader review pending |
| G1 | Single process with SQLite | No Redis or second instance |
| G2 | Saved recap and three highlights tested | Confirm provider on host |
| Bonuses | Offline reload passed. Synthetic voice question transcribed. Mock push lifecycle passed | Physical microphone, device notification and installed PWA pending |

## Release settings
Use one always-running Node 24 service with TLS, WebSocket upgrades and a writable persistent volume mounted at /data for the node user. Set DB_PATH=/data/match.db and health path /api/health. Configure GROQ_API_KEY, ADMIN_EMAIL and ADMIN_PASSWORD privately. Use VAPID_SUBJECT with a valid contact address. Never copy local match.db or .env into the image. Use a clean production database and a disposable reviewer fan account. The Dockerfile is prepared but local Docker Desktop was unavailable for an image build.

At 2.7 seconds per ball the simulator stores about 32,000 rows/day. Monitor disk, provider quotas, host budget and uptime through 31 January. The public repository, reviewer login, five-day history and live link need separate verification before submission. Local history currently covers December 23 and 24. Preserve genuine commit dates.
