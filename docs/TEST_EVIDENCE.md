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

## 5. Live Public Production Verification (2026-12-26)
- **Frontend (Vercel):** https://krikbuzz-live-kappa-three.vercel.app — `HTTP 200` (publicly accessible, zero auth gate).
- **Backend (Render):** https://acciojob-2jbp.onrender.com/api/health — `HTTP 200`, `dbMode: "atlas"`, `dbConnected: true`, `aiConfigured: true`, `simulator.running: true`, `globalSeq: 1810` persisted across restarts.
- **Innings Rollover Verified Live in Atlas:** `seq #1801` ended Innings 1 (`200/4` in `20.0 ov`) → `seq #1802` opened Innings 2 (`0.1: SIX`, `6/0`) with monotonic `seq` unbroken.
- **Gemini Ask AI Live on Render:** `POST /api/matches/demo/ask` → `HTTP 200`, `source: "gemini"` in `6,947ms` grounded on `1,705` Atlas balls.
- **Commentary Note:** Under continuous 2.8s free-tier RPD load, latest sampled deliveries fell back gracefully to factual template commentary (`commentarySource: "fallback"`) without delaying live WebSocket broadcast.

### 50-Client Public `wss://` Live-Ball Fanout Test (Post-`0655e69` Optimization — Render Production)
- **Optimizations deployed (`0655e69`):** `perMessageDeflate: false` + `ws._socket.setNoDelay(true)` (`TCP_NODELAY`) + pre-serialized frames.
- **Command:** `WS_URL=wss://acciojob-2jbp.onrender.com/ws CLIENTS=50 SINCE_MODE=2378 DURATION_MS=18000 node load-test/ws-50-node.mjs`
- **Measured Summary (2026-12-26):**
  ```json
  {
    "target": "wss://acciojob-2jbp.onrender.com/ws",
    "clients": 50,
    "syncedClients": 50,
    "totalBallFrames": 1000,
    "liveBallFrames": 250,
    "orderViolations": 0,
    "errors": 0,
    "p50SyncMs": 2331,
    "p95SyncMs": 3420,
    "liveLatencyMs": {
      "samples": 250,
      "p50": 444,
      "p95": 696,
      "max": 949,
      "under1000ms": true
    },
    "maxLastSeq": 2398
  }
  ```
- **Result:** **`50 / 50` public clients synced**, `250 / 250` live deliveries delivered **under 1 second (`max: 949ms`, `p95: 696ms`, `p50: 444ms`)**, **`0` order violations**, **`0` errors**.
- **Closed-Tab VAPID Web Push Live Endpoint:** `GET https://acciojob-2jbp.onrender.com/api/notifications/vapid-public-key` → **`HTTP 200`** returning valid VAPID public key (`persistent: false` until static VAPID env vars are added in Render).
- **Gemini Ask AI Live on Render (Post-`0655e69`):** `POST /api/matches/demo/ask` → **`HTTP 200`**, **`source: "gemini"`** grounded on **`2,722` MongoDB Atlas balls** (`"Australia's current score is 89/0 in 8.2 overs. The current run rate is 10.68."`, `34.1s` including failover/cold latency).

### Earlier Pre-Optimization Public Baseline (`wss://acciojob-2jbp.onrender.com/ws`, `since=1806`)
- `p50: 495ms`, `p95: 643ms`, `max: 1,374ms` (`under1000ms: false`), `0` errors / `0` violations.

## 6. Completed & Remaining Security Items
- [x] Switched to persistent **MongoDB Atlas** (`dbMode: "atlas"`, `globalSeq` continuous across restarts).
- [x] Deployed backend to **Render** (`https://acciojob-2jbp.onrender.com`) and frontend to **Vercel** (`https://krikbuzz-live-kappa-three.vercel.app`).
- [x] Ran 50-client public `wss://` load test against deployed Render backend (results recorded above).
- [x] Backend tests expanded to **`22/22` files (`104/104` tests)** including `stageDirector.test.js`, `whatIfShared.test.js`, and `twoFactorAuth.test.js`; frontend unit tests expanded to **`2/2` files (`10/10` tests)**.
- [ ] Rotate API keys / GitHub PAT previously pasted in chat before final public distribution.
- [ ] Optional: upgrade Render to an always-on Starter plan so the instance never sleeps after 15m idle during judging.
