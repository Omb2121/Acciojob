# Krikbuzz Live — The Intelligent Digital Cricket Stadium

A full-stack, real-time cricket platform built with **React + Vite + TypeScript + Tailwind CSS**, **Node.js + Express**, **MongoDB + Mongoose**, **native WebSockets (`ws`)**, **JWT + bcrypt**, and **Gemini API (`@google/genai`)**.

demo link : https://krikbuzz-live-kappa-three.vercel.app/

## Key Features
- **Always-running Demo Match (`demo`)** generating a persisted delivery every **2.8s** (guaranteed ≤ 3s).
- **Monotonic Persistent Sequence Numbers** backed by MongoDB `Counter` + startup `max(seq)` sync.
- **Race-Safe WebSocket Replay** at `/ws?matchId=demo&since=0` (buffer → replay → deduplicate/flush → live).
- **Accurate Cricket Rules Engine**: runs, wickets, wides, no-balls, byes, leg-byes, legal overs, CRR/RRR, strike rotation, bowler rotation, fall of wickets.
- **Over Predictions & Live Leaderboard**: buckets `0-5`, `6-10`, `11+`, unique per user/over, locked at over start, **10 pts exact / 3 pts adjacent**.
- **Realtime Fan Chat**: sliding-window rate limit (**5 msgs / 10s**) + AI/rule moderation blocking abuse with **HTTP 422**.
- **Asynchronous AI Commentary**: broadcast fires immediately; commentary attaches via `commentary_update`.
- **Ask Krikbuzz AI**: computes all stats in backend from MongoDB and refuses unsupported questions.
- **Admin Dashboard**: protected `POST /api/matches/:id/simulate`, auto-sim toggle, round rollover without resetting `seq`, and system telemetry.
- **What-If Lab (Bonus)**: 1,000 immutable Monte Carlo innings simulations, actual vs hypothetical distribution chart, and AI analyst explanation.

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

| Stream Observability & Live WS Replay Proof | Mobile Centre & What-If (360×800) |
|---|---|
| ![Stream Observability](docs/screenshots/observability-desktop.png) | ![Mobile What-If Lab](docs/screenshots/whatif-mobile.png) |

## Quick Start (Local)

### 1. Environment Variables
Copy `.env.example` to `backend/.env` and update values:
```bash
cp .env.example backend/.env
```
If you do not have a local MongoDB daemon running during development, you can set `USE_IN_MEMORY_DB=true` in `backend/.env` (clearly surfaced in `/api/health` and the UI header — leave `false` in production with MongoDB Atlas).

If `GEMINI_API_KEY` is left blank, deterministic grounded fallbacks run and are explicitly labeled as fallbacks.

### 2. Install & Run
```bash
# Install dependencies
npm run install:all

# Seed or rotate the admin account securely via env vars
npm run seed:admin

# Start backend (port 4000)
npm run dev:backend

# Start frontend (port 5173, proxies /api and /ws to :4000)
npm run dev:frontend
```

### 3. Tests & Load Testing
```bash
# Unit + API integration + WebSocket race-safe replay tests
npm run test:backend

# Build production frontend bundle
npm run build:frontend

# 50-client WebSocket load test (k6)
k6 run load-test/ws-50-clients.js

# 50-client WebSocket load test (built-in Node.js runner)
npm run loadtest:node
```

## Deployment
- **Frontend (Vercel)**: Deploy `frontend/` using `frontend/vercel.json`. Set `VITE_API_BASE_URL` and `VITE_WS_URL` pointing to your Render backend.
- **Backend (Render)**: Deploy using `render.yaml`. Set `MONGODB_URI`, `CORS_ORIGIN`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `GEMINI_API_KEY`.
- **Database (MongoDB Atlas)**: Standard Atlas SRV connection string with `USE_IN_MEMORY_DB=false`.

## Documentation
- [Hackathon Pitch & 2-Minute Demo Guide](docs/DEMO_GUIDE.md)
- [Production Deployment Guide (Atlas + Render + Vercel)](docs/DEPLOYMENT.md)
- [API & WebSocket Reference](docs/API.md)
- [Architecture & Engineering Invariants](docs/ARCHITECTURE.md)
- [Test & 50-Client Load-Test Evidence](docs/TEST_EVIDENCE.md)
