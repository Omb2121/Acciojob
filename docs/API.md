# Krikbuzz Live — API & WebSocket Specification

## Base URL
- Local Backend: `http://localhost:4000`
- Local WebSocket: `ws://localhost:4000/ws?matchId=demo&since=0`

---

## Health
### `GET /api/health`
Returns server status, database mode (`atlas`, `mongodb`, or `in-memory`), `aiConfigured`, current `globalSeq`, continuous simulator state, and WebSocket room stats.

---

## Authentication (JWT + bcrypt)
> **Security invariant:** Public signup ALWAYS assigns `role: "fan"`. Any `role` field in the request body is ignored.

### `POST /api/auth/signup`
Body: `{ "username": "string", "email": "string", "password": "string (min 6)", "favoriteTeam": "IND" }`
Response `201`: `{ "token": "<jwt>", "user": { "id", "username", "email", "role": "fan", "points", ... } }`

### `POST /api/auth/login`
Body: `{ "email": "string", "password": "string" }`
Response `200`: `{ "token": "<jwt>", "user": { ... } }`

### `GET /api/auth/me` *(Auth required)*
Header: `Authorization: Bearer <token>`
Response `200`: `{ "user": { ... } }`

---

## Matches & Simulation
### `GET /api/matches`
Returns all matches with live summary state.

### `GET /api/matches/:id`
Returns summary for match `:id` (always-running demo match uses ID `demo`).

### `GET /api/matches/:id/balls?since=0&limit=200&order=asc`
Returns persisted balls from MongoDB with globally increasing integer `seq`.

### `GET /api/matches/:id/scorecard`
Returns batting table, bowling table, extras breakdown, and fall of wickets for all innings.

### `POST /api/matches/:id/simulate` *(Admin ONLY — `401` unauth, `403` fan)*
Body: `{ "count": 1, "event": "four" | "six" | "wicket" | "dot" | "single" | "wide" | "noball" (optional), "forceAll": false }`
Persists every delivery to MongoDB before broadcasting over WebSocket, settles completed overs, and triggers async AI commentary.

---

## Predictions & Leaderboard
### `POST /api/matches/:id/predictions` *(Auth required)*
Body: `{ "innings": 1, "overNumber": 3, "bucket": "0-5" | "6-10" | "11+" }`
- Unique index enforces **one prediction per user per over per innings** (`409 DUPLICATE_PREDICTION`).
- Automatically locked once the first delivery of that over is bowled (`409 OVER_LOCKED`).
- Scoring when the over finishes: **10 points exact**, **3 points adjacent**, **0 points miss**.

### `GET /api/matches/:id/predictions/me` *(Auth required)*
Returns the authenticated user's pending and settled predictions.

### `GET /api/matches/:id/predictions/summary?innings=1&overNumber=3`
Returns crowd bucket counts for an over.

### `GET /api/leaderboard?limit=25`
Returns ranked users ordered by `points DESC, exactHits DESC`.

---

## Realtime Fan Chat (Rate Limit + AI Moderation)
### `GET /api/matches/:id/chat?limit=50`
Returns recent allowed messages in chronological order.

### `POST /api/matches/:id/chat` *(Auth required)*
Body: `{ "text": "Great yorker!" }`
- Sliding window rate limit: **max 5 messages per 10 seconds per user** (`429 RATE_LIMITED`).
- AI + deterministic abuse moderation: abusive messages are **blocked with HTTP `422 MODERATION_BLOCKED`** and never persisted or broadcast.
- If the AI moderation provider is configured and fails after retries, requests **fail closed with HTTP `503 MODERATION_UNAVAILABLE`** (never silently bypassed).

---

## Ask Krikbuzz AI
### `POST /api/matches/:id/ask`
Body: `{ "question": "What is the current score and run rate?" }`
- Calculates all facts (score, wickets, over breakdown, top batters, specific batter stats, bowlers, extras) in Node.js directly from MongoDB `Ball` & `Match` records.
- Returns `evidence: { totalBallsAnalyzed, seqRange, innings }` and `citations`.
- Refuses unsupported/off-match/unbowled-over questions (`supported: false, refused: true, source: "guardrail"`) without calling the AI provider.

---

## What-If Lab (Immutable Counterfactual Monte Carlo Engine)
### `POST /api/matches/:id/what-if`

**Ball-Fork Counterfactual Mode (Primary):**
```json
{
  "targetSeq": 12,
  "replacementEvent": "six",
  "iterations": 1000,
  "seed": 2026
}
```
Reconstructs exact pre-ball state from stored ball events, forks independent `actual` vs `hypothetical` branches, runs 1,000 paired Common Random Number simulations per branch, and returns `isHypothetical: true`, `disclaimer`, `forkedBall`, `baselineSummary`, `hypotheticalSummary`, aligned `actualHistogram` / `hypotheticalHistogram`, `overByOverComparison`, `reproducibility`, `immutableProof: { persisted: false, wsBroadcasted: false }`, and grounded `aiExplanation`.

**Scenario Slider Mode:**
```json
{
  "label": "All-Out Attack",
  "iterations": 1000,
  "aggressiveness": 1.45,
  "wicketRisk": 1.25,
  "boundaryBoost": 1.35,
  "extraWickets": 0,
  "runsDelta": 0
}
```

---

## Admin Routes *(Admin ONLY)*
- `GET /api/admin/overview`
- `POST /api/admin/simulator/toggle` — `{ "action": "start" | "stop", "intervalMs": 2800 }`
- `POST /api/admin/matches/:id/new-round` — starts next demo round without resetting global `seq`
- `GET /api/admin/users`

---

## WebSocket Contract
Endpoint: `ws://<host>/ws?matchId=demo&since=<lastSeq>`

### Ball Message (strict top-level contract)
```json
{
  "type": "ball",
  "seq": 42,
  "matchId": "demo",
  "replayed": false,
  "ball": { ... },
  "score": { "runs": 74, "wickets": 2, "overs": "8.4", "legalBalls": 52, "runRate": 8.54 },
  "summary": { ... }
}
```

### Other Server Frames
- `sync_complete`: `{ "type": "sync_complete", "matchId": "demo", "since": 0, "lastSeq": 42, "replayedCount": 42, "bufferedCount": 0 }`
- `commentary_update`: `{ "type": "commentary_update", "matchId": "demo", "seq": 42, "commentary": "...", "commentarySource": "gemini" | "fallback", "aiStatus": "completed" }`
- `chat`: `{ "type": "chat", "matchId": "demo", "message": { ... } }`
- `predictions_settled`: `{ "type": "predictions_settled", "matchId": "demo", "innings": 1, "overNumber": 8, "actualRuns": 9, "settledCount": 4, "leaderboard": [...] }`
- `match_round_reset`: `{ "type": "match_round_reset", "matchId": "demo", "seasonRound": 2, "lastSeq": 240, "summary": { ... } }`
