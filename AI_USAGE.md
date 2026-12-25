# AI usage log

[Project](README.md) · [Architecture](ARCHITECTURE.md) · [Test evidence](CHECKLIST.md)

This is a retrospective record of development assistance and runtime AI. The task descriptions summarize the work requested. They are not verbatim prompts.

## Development assistance

OpenAI Codex assisted with design, code generation, debugging, automated tests, deployment configuration and documentation. The project owner supplied the Round 2 brief, requested the features, chose free hosting and approved local commentary generation. The commit references below are examples of the resulting changes.

| Date in 2026 | Work requested and assistance | Verification or correction |
| --- | --- | --- |
| Dec 23 | Codex built the Node simulator, bearer auth, ball storage, WebSocket replay, prediction scoring and mobile dashboard. `68b2df3`, `4dbb213` | Smoke tests exercise roles, duplicate picks, scoring, chat and reconnects. |
| Dec 23 | Codex connected Groq for commentary, Q&A and moderation, then added batting, bowling and analytics. `dd019c9`, `3569ee2` | Checked scorecard fixtures and limited Q&A to server-computed answers. |
| Dec 24 | Codex implemented innings summaries, voice input, the offline shell and wicket push. `a3e00b1`, `9b3a261`, `bdd26ea` | Tested invalid recap selections, recording controls, offline reload and mock notification delivery. Later phone checks are in the verification log. |
| Dec 24 | Codex helped migrate to Turso, measure 50-client delivery, move settlement into an insert trigger and improve monitoring. `21d30fd`, `85cf659`, `ad42370`, `f5f0608` | Verified restart persistence and ordered replay. The monitor retries transient failures and flags stalled scores. |
| Dec 24 | One Groq GPT-OSS 20B request supplied commentary examples. Codex removed unsupported shot descriptions, edited examples, added score slots and built a local trigram generator. `2944572` | Tested 34,560 simulated deliveries. Five public deliveries matched their stored replay text. |
| Dec 24 | Codex separated moderation models and added fallback and quota tests. `61476f8` | A real Groq test blocked a personal attack but accepted criticism of bowling. The attack was tested on an isolated server. |
| Dec 24 | Codex added shared intent classification, per-model budgets and viewer-triggered recaps. `4b241bd` | A test recap invented when wickets fell. The revised model can only select verified facts. Live Q&A reused the intent and returned updated runs. |
| Dec 24 | Codex reconciled the README, architecture, usage log and release checklist with source and test output. | Re-ran the local suite and public 50-client check. |
| Dec 26 | Codex refined keyboard navigation, score announcements, pause controls and contrast, and recorded the project owner’s phone tests. | Automated Edge and axe-core checks covered eight views. Physical phone results were reported by the owner. |

## What runs during a match

| Feature | Model and input | Control and fallback |
| --- | --- | --- |
| Commentary | [Local trigram model](commentary.js) trained at startup on edited examples. Uses the current delivery and sequence seed. | No runtime Groq call. Outcome-specific vocabulary and scorecard slots constrain the line. Wording may repeat. A generation error leaves a factual line. |
| Ask the Match | [Groq classifier](groq.js), default `openai/gpt-oss-20b`, backup `qwen/qwen3.8-27b`. Sends question and allowed keys including player names. | The model selects a lookup key. The server constructs the answer from the captured innings. Exact local aliases cover common questions during outages. Other questions receive a refusal. Misclassification remains possible. |
| Innings recap | `qwen/qwen3.8-27b` receives a completed score and candidate facts from [recap.js](recap.js). | Extractive summary. Two distinct story keys and three distinct highlight keys must exist in the fact map. The server renders the original sentences. Invalid output leaves the scorecard recap. |
| Chat | Local filter, then `openai/gpt-oss-safeguard-20b` with `openai/gpt-oss-120b` on unavailability. Sends normalized message text. | Only ALLOW can publish. BLOCK returns 422. Invalid or unavailable moderation returns 503 when configured. Without a key, only the local filter applies. False positives and misses are possible. |
| Voice | Groq `whisper-large-v3-turbo` receives the recorded clip. Browser speech synthesis handles optional read-aloud. | The server forwards the clip without writing it to disk. The fan can edit the transcript before asking. Typed input remains available. |

## Quota and data handling

At 2.5 seconds per ball, continuous simulation produces 34,560 deliveries per day. A provider request per delivery would exceed the free budget. The local generator removes that traffic. It is a statistical language model, not a fresh LLM response per delivery.

Identical normalized questions with the same available keys share an in-flight request. The process retains up to 256 classifications. It never caches the returned score as the answer. For example, the same top-scorer question returned Jack on 20, then Jack on 21 after another run.

The primary question model allows up to 85 attempts per rolling day. Qwen reserves up to 25 attempts for backup questions and 60 for recaps. Both paths limit traffic to four attempts per model per minute, with backup Q&A limited to three. A low remaining-request header or HTTP 429 causes a cooldown. These application counters reset on process restart. Provider quotas still apply. Chat and voice use separate models and controls.

Every innings gets a factual recap immediately. With no connected viewers, Groq selection waits until a viewer connects for the latest completed innings. The server reuses saved selections and shares the result across viewers.

Groq credentials stay on the server. Auth passwords, tokens and account emails are excluded from model prompts. Users can still type or speak personal data, so use synthetic examples when testing. Never commit secrets, private chat transcripts or audio recordings. See [Groq limits](https://console.groq.com/docs/rate-limits) for provider policy.
