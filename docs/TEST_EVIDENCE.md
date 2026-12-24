# Krikbuzz Live — Verification & Test Evidence

> Recorded on **2026-12-22** from actual executed commands in this repository. No metrics are estimated or fabricated.

---

## 1. Backend Unit, Integration & WebSocket Suite
- **Command:** `npm --prefix backend test` (`vitest run`)
- **Result:** **`19/19` test files passed, `93/93` tests passed** (`48.39s`)
- Includes:
  - `tests/unit/apiContractMatrix.test.js` (11/11) — REST contracts & status codes
  - `tests/unit/predictionsAndChat.test.js` (5/5) — locking, scoring, leaderboard, chat moderation
  - `tests/unit/concurrencyPredChat.test.js` (6/6) — atomic settlement & tie-breaking
  - `tests/unit/cricketEngine.test.js` (11/11) & `cricketAccounting.test.js` (5/5)
  - `tests/unit/whatIfEngine.test.js` (7/7) — monotonic ordering & immutability
  - `tests/unit/authRbac.test.js` (6/6) & `judgeFixes.test.js` (3/3)
  - `tests/unit/aiAuditFull.test.js` (4/4) & `geminiAi.test.js` (6/6)
  - `tests/unit/wsHubRace.test.js` (4/4) & `tests/ws/wsReplay.test.js` (3/3, real MongoDB)
  - `tests/integration/apiFull.test.js` (8/8, real MongoDB)
  - `tests/leaderboardStreaks.test.js` (1/1, real MongoDB) — verifies `streak` & `accuracyPct`
  - `tests/unit/matchApiAndSim.test.js` (4/4), `auditRegressions.test.js` (3/3), `predictionScoring.test.js` (3/3), `dbDiagnostics.test.js` (2/2), `rateLimiter.test.js` (1/1)

## 2. Frontend Unit Logic Tests
- **Command:** `npm run test:frontend` (`node backend/node_modules/vitest/vitest.mjs run frontend/src/__tests__`)
- **Result:** **`1/1` test file passed, `5/5` tests passed** (`18ms` test execution)
- Verifies:
  - 5 distinct camera presets above the ground plane (`y > 0`)
  - `night` / `twilight` / `day` lighting theme invariants (`day` disables floodlight glow)
  - Deterministic illustrative shot specs (`six > four > dot`, `wicket < 3`)
  - Deterministic `seededHash` in `[0, 1)`
  - Opt-in stadium audio never plays when muted (`enabled === false`)

## 3. Frontend Production Build
- **Command:** `npm --prefix frontend run build` (`tsc -b && vite build`)
- **Result:** Exit code **`0`** (`33.29s`, `3273` modules transformed)
- Key split chunks:
  - `index-BmQGTcrs.js`: `133.59 kB` (`41.38 kB` gzip)
  - `StadiumScene-DBswZfBJ.js`: `48.09 kB` (`14.42 kB` gzip, lazy-loaded)
  - `LiveMatchPage-CUDAEhmQ.js`: `50.43 kB` (`13.83 kB` gzip)
  - `PredictionsPage-CpCmtxqV.js`: `15.93 kB` (`4.89 kB` gzip)
  - `three-vendor-eTxAsgdq.js`: `841.70 kB` (`226.94 kB` gzip, only fetched on Stadium 3D tab)

## 4. 50-Client Concurrent WebSocket Load Test (Local Loopback)
- **Target:** `ws://127.0.0.1:4000/ws?matchId=demo&since=0` *(local development server using `USE_IN_MEMORY_DB=true` — **not** public Render/Atlas)*
- **Command:** `node load-test/ws-50-node.mjs`
- **Measured Summary:**
  ```json
  {
    "clients": 50,
    "syncedClients": 50,
    "totalBallFrames": 48900,
    "orderViolations": 0,
    "errors": 0,
    "p95SyncMs": 8352,
    "maxLastSeq": 978
  }
  ```
- **Observation:** Every client received all **978** historical deliveries (`50 × 978 = 48,900` frames) strictly in ascending `seq` order with **0** gaps, **0** duplicates, and **0** errors. Earlier in the session at `maxLastSeq: 118` (`5,900` frames), `p95SyncMs` measured `470ms`; full `since=0` cold replay scales linearly with total stored history when 50 clients connect simultaneously.

### Live-Ball Broadcast Fanout Latency (50 Simultaneous Clients, Local Loopback)
- **Command:** `SINCE_MODE=250 DURATION_MS=12000 node load-test/ws-50-node.mjs`
- **Measured Summary (2026-12-23):**
  ```json
  {
    "target": "ws://127.0.0.1:4000/ws",
    "clients": 50,
    "syncedClients": 50,
    "totalBallFrames": 5000,
    "liveBallFrames": 200,
    "orderViolations": 0,
    "errors": 0,
    "p50SyncMs": 559,
    "p95SyncMs": 853,
    "liveLatencyMs": {
      "samples": 200,
      "p50": 3,
      "p95": 7,
      "max": 8,
      "under1000ms": true
    },
    "maxLastSeq": 350
  }
  ```
- **Live `/ws` Replay Verification (UI button in `/stream`):** `Replayed 8 ball(s) from since=1759 in 271ms`, `STRICTLY ASCENDING`, `Duplicates: 0`.

## 5. Pending External Checks (Requires User Accounts / Local Browser)
- [ ] Switch `backend/.env` to persistent **MongoDB Atlas** (`USE_IN_MEMORY_DB=false`) and rotate the previously shared Gemini API key.
- [ ] Deploy backend to **Render** (`render.yaml`, now pinned to `gemini-3.5-flash-lite`) and frontend to **Vercel** (`frontend/vercel.json`).
- [ ] Re-run `WS_URL=wss://<render-host>/ws node load-test/ws-50-node.mjs` (or `k6 run load-test/ws-50-clients.js`) against the **public deployed backend**.
- [ ] Visual WebGL verification & screenshots in Chrome (automated Chrome remote debugging was unavailable in this environment).
