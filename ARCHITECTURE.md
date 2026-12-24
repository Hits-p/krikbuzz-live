# Krikbuzz Live architecture

    Browser → HTTP API → SQLite (WAL)
       ↑                    ↑
       WebSocket hub ← simulator (2.7 s)
       ↑                    ↓
       commentary ← AI provider
    Chat and question routes → AI provider

## Walkthrough
1. users stores salts and scrypt hashes. sessions maps hashed bearer tokens to users and expiry. The server reads roles from SQLite on every write.
2. deliver derives the next snapshot from the latest persisted ball. Wides and no-balls add one extra without consuming a legal delivery. This simulator omits other extras. balls uses seq as the primary key. Each JSON snapshot includes batter totals for direct recovery.
3. picks has a unique user, innings and over key. The server accepts only the next target. A transaction stores the delivery and settles picks using bucket distance before broadcasting. If an innings ends early, unused future picks are removed.
4. Replay reads 64 deliveries per page, pausing at 256 KB of queued data. Live balls are withheld for that socket until the cursor catches up. Each page checks the current sequence before switching to live. REST history remains unpaginated.
5. Commentary updates arrive separately by seq. Ask classifies intent and renders numbers from the saved snapshot. Misclassification and generated commentary errors remain possible. Chat history stores accepted messages by user and time. Rate limits are in memory and reset on restart.

## Trade-offs
One writer keeps ordering simple. Multiple replicas would need one simulator leader and shared persistence plus pub/sub. Add login throttling, retention, session revocation and monitoring before wider use. No production latency guarantee has been measured.


## Groq integration
At startup commentary.js learns next-word frequencies from reviewed Groq examples and scorecard clauses. Each ball selects outcome and context models, samples words using its sequence as a seed and fills names and numbers from the delivery. At most 28 word steps run inline before the single ball insert. No provider wait or second write is needed. A generation error leaves a factual scorecard line. Replays use the stored text. The UI retains the current innings and displays the latest 40 balls. Questions snapshot the innings before awaiting classification. Only known lookup keys can select answers. Incorrect intent or moderation decisions remain possible. A provider error triggers backoff and may affect all three features.
After the final delivery, recap.js reads the completed innings by sequence range, saves a fallback in SQLite recaps and publishes it via WebSocket. Groq selects three distinct fact keys and generates prose asynchronously. The selected numbers come from the scorecard. Generated prose can still contain errors. Reconnecting clients fetch the latest saved recap.
POST /api/matches/demo/transcribe authenticates the fan before reading audio. The server accepts up to 1 MiB per clip and five requests per user per minute in memory. It forwards audio to Groq Whisper without saving it to disk. The 15-second cutoff is client-side. Transcripts use the existing ask route after user review.

## Offline and alerts
The service worker caches only allowlisted public shell files. localStorage keeps the last innings and its sequence for replay. API responses are not cached by the worker. The signed-in push route accepts a browser subscription for one hour. SQLite holds VAPID keys and subscription endpoints. After broadcasting a wicket, the server dispatches Web Push asynchronously with a 45-second TTL. Replay does not trigger pushes. Expired and gone subscriptions are pruned. Push is best effort.
