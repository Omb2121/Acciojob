# Krikbuzz Live

> **Krikbuzz Live – Don't just follow the match. Explore every possibility.**

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=040812)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat-square&logo=mongodb&logoColor=white)
![WebSocket](https://img.shields.io/badge/WebSocket-Native%20ws-10B981?style=flat-square)
![Gemini AI](https://img.shields.io/badge/AI-Gemini%20API-4285F4?style=flat-square&logo=googlegemini&logoColor=white)

| | Quick Links |
|---|---|
| **LIVE APPLICATION** | [https://krikbuzz-live-kappa-three.vercel.app](https://krikbuzz-live-kappa-three.vercel.app) |
| **API HEALTH** | [https://acciojob-2jbp.onrender.com/api/health](https://acciojob-2jbp.onrender.com/api/health) |
| **SAMPLE WHAT-IF LINK** | [Seq #3050: `dot` → `six` (seed `424242`, 1,000 sims, `v2.0.0`)](https://krikbuzz-live-kappa-three.vercel.app/what-if?matchId=demo&ballSeq=3050&replacementEvent=six&seed=424242&simulations=1000&simulationVersion=v2.0.0) |

<sub>*Hosted on Vercel (frontend), Render free tier (backend — allow ~15–20s on first cold wake), and MongoDB Atlas. Public demo routes require no login.*</sub>

---

## Live Engineering Proof

All metrics below were **actually executed and measured on 2026-12-26** — zero estimates or mock benchmarks. Full logs live in [docs/TEST_EVIDENCE.md](docs/TEST_EVIDENCE.md).

### Public `wss://` 50-Client Load Test
- **Endpoint tested:** `wss://acciojob-2jbp.onrender.com/ws?matchId=demo&since=3040` *(deployed Render + MongoDB Atlas production backend, measured 2026-12-26)*
- **Command:** `WS_URL=wss://acciojob-2jbp.onrender.com/ws CLIENTS=50 SINCE_MODE=3040 DURATION_MS=16000 node load-test/ws-50-node.mjs` ([load-test/ws-50-node.mjs](load-test/ws-50-node.mjs))

| Metric | Measured Result | Status |
|---|---:|---|
| Simultaneous public clients connected & synced | **50 / 50** | ✅ Verified |
| Total ball frames delivered (`50 × 47` exact) | **2,350** (`198` live) | ✅ Verified |
| Missing or duplicated sequence events / order violations | **0** | ✅ Verified |
| Client errors | **0** | ✅ Verified |
| Live-ball latency (`p50` / `p95` / **`max`**) | **391 ms / 402 ms / 405 ms** | ✅ Under 1 s |
| Sequence continuity observed live on `/api/health` | `seq #1810` → `#3054` → **`#4319`** | ✅ Persisted in Atlas |

### Automated Test Suites (Re-run 2026-12-26)

| Suite | Command | Result |
|---|---|---|
| **Backend** (unit, API contracts, concurrency, RBAC, AI, 2FA, Stage Director, Web Push, What-If, WS replay) | `npm --prefix backend test` | **23 / 23 files · 106 / 106 tests passed** |
| **Frontend** (camera presets, lighting, shot logic, audio mute, share link/filename helpers) | `npm run test:frontend` | **2 / 2 files · 10 / 10 tests passed** |
| **Production Build** (`tsc -b && vite build`) | `npm --prefix frontend run build` | **Exit `0`** |

### Reproducible Public What-If Verification (2026-12-26)
- Calling `GET /api/matches/demo/what-if/shared?ballSeq=3050&replacementEvent=six&seed=424242&simulations=1000&simulationVersion=v2.0.0` hours apart (after 1,269 additional live balls persisted to Atlas) returned **identical results** (`actualMedian: 178`, `hypoMedian: 184`, `delta: +6`, `simulationVersion: "v2.0.0"`, `persisted: false`, `wsBroadcasted: false`).

---

## Feature Showcase

Every feature listed below is implemented in this repository and wired to real backend APIs/models. Status distinguishes full live capabilities from deployment-config notes.

| # | Feature | Route / Location | What It Actually Does | Status |
|---:|---|---|---|---|
| 1 | **Live Cricket Engine** | `/live`, `/centre` | Continuous `demo` match generating a persisted delivery every **2.8 s** (≤ 3 s). Pure rules engine handles runs, wickets, wides, no-balls, byes, leg-byes, legal overs, CRR/RRR, strike & bowler rotation, and monotonic `Counter` sequence IDs. | ✅ Live |
| 2 | **Real-Time WebSocket** | `/ws`, `/stream` | Native `ws` hub with `perMessageDeflate: false` and `TCP_NODELAY`. Race-safe reconnect protocol: buffer → ordered DB replay → deduplicate/flush → `sync_complete` → live. `/stream` shows live telemetry and an interactive **Test Reconnect Replay** button. | ✅ Live |
| 3 | **Admin Stage Director** | `/admin` | Admin-only one-time override (**FORCE SIX / FOUR / WICKET**) queued into the real simulator with MongoDB partial-unique-index `409` concurrency lock, crash-recovery lock cleanup, normal scoring/WS/AI pipeline, and audit history. | ✅ Live *(admin role)* |
| 4 | **Predictions Arena** | `/predictions` | Over-runs bucket predictions (`0-5`, `6-10`, `11+`), strictly one per user per over, locked at over start, automatic settlement (**10 pts exact / 3 pts adjacent**), model-vs-crowd distribution, streaks, and live leaderboard. | ✅ Live *(login to submit)* |
| 5 | **Chat (Fan Community & Lounge)** | `/chat` | Real-time WebSocket lounge with online fan count, emoji reactions, match polls, sliding-window rate limit (**5 msgs / 10 s** → `HTTP 429`), and AI/rule moderation blocking abuse (**`HTTP 422`**). Zero fake users or seeded messages. | ✅ Live *(login to post)* |
| 6 | **AI Commentary** | `/live`, `/centre` | Fire-and-forget async Gemini commentary attached via WebSocket `commentary_update` so AI latency never delays live ball delivery. Falls back gracefully to labeled factual commentary under free-tier API quota limits. | ✅ Live *(fallback-safe)* |
| 7 | **Ask AI ("Ask the Match")** | `/ask` | Computes match totals, partnerships, batter/bowler stats, and projections strictly from MongoDB on the backend; passes computed truth to Gemini with guardrails that refuse unsupported trivia. | ✅ Live |
| 8 | **What-If Lab v2.0** | `/what-if` | Paired **1,000 × 2** Monte Carlo counterfactual engine (`mulberry32` Common Random Numbers). Reconstructs pre-ball state strictly from immutable stored cycle balls; compares Actual vs Alternative distributions without modifying live match records. | ✅ Live |
| 9 | **Shareable What-If Links** | `/what-if?...` | Encodes `matchId`, `ballSeq`, `replacementEvent`, `seed`, `simulations`, and `simulationVersion` (`v2.0.0`) in the URL. Public rate-limited read-only endpoint recomputes results strictly server-side and rejects tampered outputs or unsupported versions (`HTTP 400`). | ✅ Live |
| 10 | **PNG Result Cards** | `/what-if` | Client-side `1200×630` PNG export (`html-to-image`) featuring branding, selected delivery, Actual vs Hypothetical medians, chart, seed, algorithm version, and **HYPOTHETICAL SIMULATION** disclaimer. | ✅ Live |
| 11 | **2FA ("Yes, it's me")** | `/auth`, `/auth/approve` | Cross-device sign-in confirmation alongside standard JWT login: creates a 3-min challenge with SHA-256 hashed secrets (`timingSafeEqual`), 2-digit number matching (`matchCode`), Resend email delivery when `RESEND_API_KEY` is configured (or direct on-screen QR/approval link otherwise), Approve/Deny UI, and one-time JWT claim. | ✅ Implemented *(email requires `RESEND_API_KEY`)* |
| 12 | **PWA Offline Scorecard** | `sw.js`, `manifest.webmanifest` | Installable manifest + service worker providing network-first offline cache for `/scorecard` and `/api/matches/:id`, cache-first `/assets/*`, and offline `/index.html` navigation fallback. | ✅ Live *(cached after 1st visit)* |
| 13 | **VAPID Web Push** | `/live`, `/api/notifications/*` | Permission-based closed-tab browser push notifications strictly for live wickets (`web-push`). | ⚠️ Live *(currently `persistent: false` on Render until static VAPID env vars are set)* |
| 14 | **Voice Ask AI** | `/ask` | Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) voice-to-question input plus `speechSynthesis` read-aloud toggle on AI answers (graceful message on unsupported browsers). | ✅ Live *(Chrome / Edge)* |

---

## Verify Every Rubric Item in 90 Seconds

> **Access legend:** `Public` = no login needed · `Fan Login` = sign up in 10s at `/auth` · `Admin` = requires server-seeded `admin` role account.

1. **`Public` — Open the Live Application** at [krikbuzz-live-kappa-three.vercel.app](https://krikbuzz-live-kappa-three.vercel.app) and click **ENTER KRIKBUZZ** (lands on `/centre` or `/live`).
2. **`Public` — Verify the Demo Scoreboard** at `/live`: confirm score, overs, CRR, legal ball count, and `seq #` advance every ~2.8 s. Compare against [`GET /api/health`](https://acciojob-2jbp.onrender.com/api/health) and `/scorecard`.
3. **`Public` — Inspect Ball-by-Ball & Replay**: on `/live`, verify ascending deliveries, toggle **REPLAY** mode to inspect any historical ball across synchronized scoreboard, field, and commentary, then return to **LIVE**.
4. **`Public` — Test Public WebSocket & Reconnect Replay**: open **Stream** (`/stream`) and click **Test Reconnect Replay**. Confirm `STRICTLY ASCENDING`, `Duplicates: 0`, and live `CLIENT #seq` tracking.
5. **`Admin` — Open Admin Stage Director**: navigate to `/admin` using an authorized admin account (fan accounts receive `HTTP 403`).
6. **`Admin` — Trigger `FORCE SIX` or `FORCE FOUR`**: observe status transition (`queued` → `processing` → `completed`), verify the real persisted ball increments `seq` and score, triggers celebration effects, and logs your admin identity in **History**.
7. **`Public` — Verify AI Commentary**: inspect the latest ball card on `/live` or `/centre` for `Gemini AI` or labeled `Factual Fallback` attached asynchronously via `commentary_update`.
8. **`Fan Login` — Submit a Prediction**: open **Predict** (`/predictions`), choose an open over and runs bucket (`0-5`, `6-10`, or `11+`), submit, and verify a duplicate submission for the same over is rejected.
9. **`Public` — Open the Leaderboard**: on **Predict** (`/predictions`), view ranked users, exact/adjacent hits, streaks, and accuracy percentages updated live on over completion.
10. **`Fan Login` — Send a Permitted Message**: open **Chat** (*Fan Community & Lounge*, `/chat`), post a normal cricket comment, and verify instant broadcast across connected tabs.
11. **`Fan Login` — Verify Moderation & Rate Limit**: in **Chat** (`/chat`), submit an abusive message (expect **`HTTP 422 Blocked`**) or send 6 messages within 10 s (expect **`HTTP 429 Rate Limit`**).
12. **`Public` — Ask a Match-Statistics Question**: open **Ask AI** (`/ask`), ask *"What is the current score and run rate?"* (then test the off-topic trivia refusal suggestion) and expand the backend evidence block.
13. **`Public` — Open What-If Lab**: open **What-If** (`/what-if`) on desktop (or `More → What-If` on mobile), select a completed ball, pick an alternative outcome, and run **Simulate 1,000 Futures**.
14. **`Public` — Recreate the Sample Simulation**: open the [Sample What-If Link](https://krikbuzz-live-kappa-three.vercel.app/what-if?matchId=demo&ballSeq=3050&replacementEvent=six&seed=424242&simulations=1000&simulationVersion=v2.0.0) in an incognito window and verify it automatically reconstructs **`actualMedian: 178`**, **`hypoMedian: 184`**, **`delta: +6`**.
15. **`Public` — Download the PNG Result Card**: after results appear in `/what-if`, click **Download Result Card** to save the `1200×630` PNG report.
16. **`Public` — Inspect PWA & Push Availability**: check DevTools → Application → Manifest/Service Worker (`sw.js`), click the wicket alert bell toggle on `/live` (requires browser permission), and try the **Mic** / **Listen** icons on `/ask` (Chrome/Edge).

---

## Screenshots (Captured from Live Running App)

| Centre Command Center (Particle Scatter Hero) | Interactive 3D Stadium (WebGL) |
|---|---|
| ![Centre Command Center](docs/screenshots/fx-particles-hero.png) | ![Interactive 3D Stadium](docs/screenshots/stadium-3d-desktop.png) |

| Blueprint Pitch CAD (Live Arena) | 3D Spiral Highlights Gallery |
|---|---|
| ![Blueprint Pitch CAD](docs/screenshots/fx-blueprint-pitch.png) | ![3D Spiral Highlights](docs/screenshots/fx-spiral-highlights.png) |

| What-If Lab v2.0 — 1,000×2 Paired Simulations | 3D Exploded Branching Timeline |
|---|---|
| ![What-If Lab v2.0 Results](docs/screenshots/whatif-results-desktop.png) | ![3D Exploded Timeline](docs/screenshots/fx-exploded-timeline.png) |

| Stream Observability & Live WS Replay Proof | Mobile What-If Lab (360×800) |
|---|---|
| ![Stream Observability](docs/screenshots/observability-desktop.png) | ![Mobile What-If Lab](docs/screenshots/whatif-mobile.png) |

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite + TypeScript (Vercel)"]
    UI["Pages: / /centre /live /predictions /chat /ask /what-if /stream /admin"]
    SW["Service Worker (PWA Cache + Web Push)"]
    WSClient["CricketWsClient (since cursor + dedupe)"]
  end

  subgraph Server["Node.js + Express + ws (Render)"]
    API["REST API (/api/*)"]
    Sim["DemoSimulator (2.8s loop) + Stage Director"]
    Engine["Pure Cricket Engine & What-If Monte Carlo v2.0"]
    Hub["CricketWsHub (/ws, perMessageDeflate: false, TCP_NODELAY)"]
    AI["Gemini AI Service (Async Commentary, Ask, Moderation, What-If)"]
  end

  DB[("MongoDB Atlas\n(10 collections)")]
  Push["Web Push (VAPID) / Resend Email"]

  UI -->|HTTPS REST + JWT| API
  WSClient <-->|WSS /ws?matchId=demo&since=N| Hub
  Sim --> Engine --> DB
  Sim -->|Persist-before-broadcast| Hub
  Sim -->|Fire-and-forget| AI --> Hub
  API --> DB
  API --> Engine
  API --> AI
  Sim -->|Wicket alert| Push --> SW
  API -->|2FA email| Push
```

### Core Stack
- **Frontend:** React 18, Vite 6, TypeScript, Tailwind CSS, Recharts, GSAP/ScrollTrigger, Lenis, Anime.js, Framer Motion, Three.js / React Three Fiber / Drei, `html-to-image`, `qrcode.react`.
- **Backend:** Node.js 20+, Express 4, native `ws` 8, Mongoose 8, Zod, Helmet, CORS, bcryptjs, JWT, `@google/genai`, `web-push`.
- **Database:** MongoDB Atlas (local dev optionally supports `USE_IN_MEMORY_DB=true`).

### MongoDB Collections (`backend/src/models/`)
`Match` · `Ball` (unique `seq`) · `Counter` (monotonic `global_ball_seq`) · `User` · `Prediction` (unique user+match+innings+over+cycle) · `ChatMessage` · `Poll` · `LoginApproval` (2FA TTL challenge) · `StageDirectorEvent` (partial unique `activeLock`) · `PushSubscription`

### Actual Navigation Routes
`/` (Public Homepage) · `/centre` (**Centre**) · `/live` (**Live**) · `/predictions` (**Predict**) · `/chat` (**Chat** — *Fan Community & Lounge*) · `/ask` (**Ask AI**) · `/what-if` (**What-If**) · `/stream` (**Stream**) · `/admin` (**Admin**, protected) · `/auth` (**Sign In / Sign Up**) · `/auth/approve` (**2FA Approval**)

---

## API & WebSocket Summary

Full request/response schemas live in [docs/API.md](docs/API.md).

| Group | Key Endpoints | Auth |
|---|---|---|
| **Health** | `GET /api/health` | Public |
| **Auth & 2FA** | `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/login/2fa/start`, `GET /api/auth/login/2fa/details`, `POST /api/auth/login/2fa/respond`, `POST /api/auth/login/2fa/claim` | Public / JWT |
| **Matches** | `GET /api/matches`, `GET /api/matches/:id`, `GET /api/matches/:id/balls?since=&limit=`, `GET /api/matches/:id/scorecard`, `GET /api/matches/:id/intelligence`, `GET /api/matches/:id/events/observability` | Public |
| **Simulate** | `POST /api/matches/:id/simulate` | Admin |
| **Predictions** | `POST /api/predictions`, `GET /api/predictions/me`, `GET /api/matches/:id/predictions/summary`, `GET /api/leaderboard` | Fan JWT / Public |
| **Chat & Polls** | `GET/POST /api/matches/:id/chat`, `POST /api/matches/:id/chat/:msgId/react`, `GET/POST /api/matches/:id/polls`, `POST /api/matches/:id/polls/:pollId/vote` | Public GET / Fan JWT POST |
| **AI & What-If** | `POST /api/matches/:id/ask`, `POST /api/matches/:id/what-if`, `GET /api/matches/:id/what-if/shared?ballSeq=&replacementEvent=&seed=&simulations=&simulationVersion=` | Public *(shared is rate-limited)* |
| **Web Push** | `GET /api/notifications/vapid-public-key`, `POST/DELETE /api/notifications/subscribe` | Public key / Fan |
| **Admin** | `GET /api/admin/overview`, `GET /api/admin/users`, `POST /api/admin/simulator/toggle`, `POST /api/admin/matches/:id/new-round`, `GET/POST /api/admin/matches/:id/stage-director` | Admin JWT |

### WebSocket Protocol (`/ws?matchId=demo&since=<lastSeq>`)
1. Server registers the socket in `buffering` mode **before** any async DB read.
2. Live balls arriving during replay are queued in `client.buffer`.
3. Server queries persisted balls strictly `seq > since` in ascending order (`limit(1000)` per catchup window; REST `/balls?since=` paginates older history).
4. Buffered live frames are sorted, deduplicated (`seq <= lastSentSeq`), and flushed.
5. Server emits `{ type: "sync_complete", matchId, since, highWaterMark, lastSeq, replayedCount, bufferedCount }` and switches client to `live`.
6. Events streamed: `ball`, `commentary_update`, `chat`, `chat_reaction`, `poll_update`, `predictions_settled`, `match_round_reset`, `stage_director_update`. Heartbeat ping/pong runs every 30 s.

### Security & Role Model
- Passwords hashed with `bcryptjs`; JWT signed with required production `JWT_SECRET`.
- Public signup **always** forces `role: "fan"` (ignores client-supplied `role` fields).
- Admin role checked server-side on every `/api/admin/*` and `/simulate` endpoint (`401` unauthenticated, `403` fan).
- Auth endpoints protected by sliding-window IP rate limiting (`HTTP 429`); Chat enforces `5 msgs / 10 s` + moderation (`HTTP 422`).
- Secrets stay server-side in environment variables — never bundled into frontend builds or committed to Git.

---

## Local Setup, Testing & Deployment

```bash
# 1. Install backend + frontend dependencies
npm run install:all

# 2. Configure environment (copy .env.example -> backend/.env)
cp .env.example backend/.env
# Required for production: MONGODB_URI, JWT_SECRET, CORS_ORIGIN, ADMIN_EMAIL, ADMIN_PASSWORD
# Optional: GEMINI_API_KEY, RESEND_API_KEY, EMAIL_FROM, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
# For local dev without MongoDB: set USE_IN_MEMORY_DB=true in backend/.env

# 3. Seed or update the admin account from env vars
npm run seed:admin

# 4. Run backend (:4000) and frontend (:5173)
npm run dev:backend
npm run dev:frontend
```

### Tests, Build & Load Test
```bash
npm run test:backend     # Vitest: 23 files, 106 tests
npm run test:frontend    # Vitest: 2 files, 10 tests
npm run build:frontend   # tsc -b && vite build
npm run loadtest:node    # 50-client WS load test (set WS_URL for remote wss://)
k6 run load-test/ws-50-clients.js
```

### Deployment
- **Frontend (Vercel):** root `frontend/`, config in [frontend/vercel.json](frontend/vercel.json). Set `VITE_API_BASE_URL` and `VITE_WS_URL` pointing to the backend.
- **Backend (Render):** blueprint in [render.yaml](render.yaml) (`rootDir: backend`, `healthCheckPath: /api/health`).
- **Detailed guides:** [DEPLOYMENT.md](docs/DEPLOYMENT.md) · [ARCHITECTURE.md](docs/ARCHITECTURE.md) · [API.md](docs/API.md) · [DEMO_GUIDE.md](docs/DEMO_GUIDE.md) · [TEST_EVIDENCE.md](docs/TEST_EVIDENCE.md)
