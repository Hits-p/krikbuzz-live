# Krikbuzz Live

Use Node 24. Run npm ci, copy .env.example to .env, then npm start. Open http://localhost:3000 in two windows. Run npm test for an isolated in-memory smoke test on port 19283.

## Test logins
Choose Sign in → Create account. Use a unique email and 8+ character password. No public accounts are seeded. The smoke test creates fan@example.test / password123 and admin@example.test / test-admin-only in memory only. For an actual admin, configure a fresh ADMIN_EMAIL and a private ADMIN_PASSWORD of at least 12 characters before starting.

## Status
- Demo alternates India and Australia in independent 20-over innings every 120 legal deliveries or ten wickets. No chase or match winner. Over numbers start at 1. Predict during the preceding over. Rankings accumulate across innings.
- Bearer sessions last 24 hours. Read endpoints and ball streams are public. Sign in for writes. Admin simulate adds one delivery.
- AI usage log — Codex generated the initial implementation, smoke test and docs. Review each function and record your own changes and testing before submission.
- Runtime AI uses an OpenAI-compatible chat endpoint. Configure AI_KEY, AI_MODEL and AI_URL and restart. It receives delivery facts, questions and chat text. Without a key the app uses templates, limited question patterns and a basic word filter. With a key, failed moderation closes chat for that request. Live provider behavior and quotas still need testing.
- No Redis, push, offline PWA, voice or AI summaries. Browser accessibility and load testing pending.

## Deployment
Use one always-on Node web service with WebSocket upgrades, HTTPS and a persistent disk. Set DB_PATH to a writable file on that disk. Use npm ci and npm start. Keep secrets in host environment settings. Test signup, duplicate picks, abusive chat, unsupported questions and offline reconnect in incognito. Keep the service running through January 31. Create a disposable fan login for reviewers and document it before submitting.

