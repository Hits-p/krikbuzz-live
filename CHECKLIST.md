# Round 2 verification

[Live demo](https://krikbuzz-live-vnlj.onrender.com/) · [Setup and test accounts](README.md) · [Architecture](ARCHITECTURE.md) · [AI usage](AI_USAGE.md)

Evidence collected through 24 December 2026. Live checks span several deployments. The latest fan-out run below used application commit `4b241bd`. Results describe samples, not guarantees or an official score.

## Reproduce the main checks

Run `npm ci` and `npm test` on Node 24. The suite passed on Node 24.16.0. It uses isolated storage, test identities and mocked provider responses. Live provider checks are separate.

Run `node fanout.js https://krikbuzz-live-vnlj.onrender.com` on a stable network. It checks health, connects 50 clients, calibrates against server timestamps, checks ten deliveries per client and compares WebSocket reconnect with REST history.

| Latest public test | Observed |
| --- | --- |
| Clients and deliveries | 50 × 10, all 500 received in sequence |
| Delivery latency upper bound | p95 231.89 ms, maximum 241.89 ms |
| Simulator interval | No measured interval exceeded 3 seconds |
| Reconnect | Two missed balls followed by the next ball in order. REST agreed. |

The timing starts at the server's ball timestamp before persistence and ends at client receipt. This sample covers an awake server and one client network. It excludes initial startup and browser rendering. Earlier health checks encountered 502 responses. The GitHub monitor now retries and a separate scheduler checks health every five minutes through January 31. Check [workflow history](https://github.com/Hits-p/krikbuzz-live/actions/workflows/live-check.yml) for failures.

## Requirement evidence

| Requirement | Live evidence | Local evidence or remaining limit |
| --- | --- | --- |
| M1 Auth | Signup, login, role injection rejected, anonymous 401, fan 403, admin simulation 200. Admin login survived deployment. | `smoke.js` covers incorrect password and roles. Production credentials are private. |
| M2 Scoring | Sample of 16 deliveries reconciled runs, wickets, overs and rate. Turso data survived redeployment. | Fixtures cover extras, all-out and 120 legal balls. |
| M3 Realtime | 50-client test above. | Retest after changes to hosting or delivery code. |
| M4 Predictions | Rejected duplicate and late picks with 409. A pick of 11+ against 10 runs earned 3 points. Board update received. | Exact 10-point scoring checked locally. |
| M5 Chat | One approved message appeared once on a second connection and once in history. Filter returned 422, sixth attempt 429, invalid lengths 400. | Real Groq returned 422 with zero stored messages on an isolated server. |
| M6 AI | Five live commentaries matched replay. Repeated question used updated stats. Winner prediction refused. | Local model generates each line. The per-ball LLM interpretation remains a judging risk. |
| M7 UX | Signed-out dashboard connected at 360 px. Enter opened Scorecard without page overflow. | Check full keyboard flow, screen reader, empty states and error recovery before submission. |
| G1 Scale | One process. | Redis across two instances is unimplemented. |
| G2 Summary | Viewer-triggered Groq recap returned two scorecard sentences and exactly three highlights. | Missing quota or invalid output leaves a factual recap. |
| Bonuses | Voice endpoint transcribed test audio. Public UI reported offline readiness. | Offline reload passed locally. Mock push lifecycle passed. Physical microphone, background push and installed offline reload remain unconfirmed. |

## Before locking the links

- [ ] Open both the public repository and live link in a fresh private window. Register a fan, predict, compare the leaderboard and ask a supported and unsupported question.
- [ ] On a phone, load the scorecard, install the app if supported, go offline, reload and reconnect. Record a question, check its transcript and test a wicket alert with the tab in the background.
- [ ] Review secrets in tracked files and history. Confirm the private admin login stays private and use the [test accounts](README.md#test-logins) only in their documented environments.
- [ ] Check the real commit dates with `git log --date=short --format="%ad %h %s"`. History through this audit covers December 23 and 24. Keep genuine work on separate days and verify the portal deadline.
- [ ] Verify free hosting hours, database capacity and model quotas through January 31. Monitor actual score progress as well as HTTP health.
- [ ] Prepare the three-line project description and practice explaining ordered replay, grounded AI answers and the first bottleneck at 100,000 fans. Review AI-assisted code before making the personal submission declaration.
