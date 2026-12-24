# Krikbuzz Live — Production Deployment Guide

Target architecture: **Vercel (Frontend)** + **Render Always-On Web Service (Backend + WSS)** + **MongoDB Atlas (Database)**.

---

## 1. MongoDB Atlas Setup
1. Create a free/shared or dedicated cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a database user with `readWrite` privileges on `krikbuzz_live`.
3. Under **Network Access**, allow Render's outbound IPs (or `0.0.0.0/0` strictly during hackathon evaluation).
4. Copy the SRV connection string:
   ```
   mongodb+srv://<USER>:<PASSWORD>@<CLUSTER>.mongodb.net/krikbuzz_live?retryWrites=true&w=majority
   ```
5. Verify the full DB-backed test suite against a separate test database:
   ```powershell
   $env:TEST_MONGODB_URI="mongodb+srv://<USER>:<PASSWORD>@<CLUSTER>.mongodb.net/krikbuzz_test?retryWrites=true&w=majority"
   npm --prefix backend test
   ```

---

## 2. Render Backend Deployment (Always-On with Working `wss://`)
1. Connect this Git repository in [Render](https://render.com) → **New Blueprint** (uses [render.yaml](../render.yaml)).
2. Choose an **always-on** instance plan (Starter or higher) so the continuous `demo` simulator (`2800ms` interval) never sleeps during judging.
3. Configure these environment variables in Render Dashboard:
   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `PORT` | `4000` (Render may override; server binds `env.port`) |
   | `USE_IN_MEMORY_DB` | `false` |
   | `MONGODB_URI` | Your Atlas SRV URI |
   | `JWT_SECRET` | Auto-generated 32+ char random secret |
   | `CORS_ORIGIN` | `https://<your-vercel-app>.vercel.app` (comma-separated if multiple) |
   | `ADMIN_EMAIL` | Your admin email |
   | `ADMIN_PASSWORD` | Strong password (≥10 chars, NOT `ChangeMeAdmin!2026`) |
   | `ADMIN_USERNAME` | `StadiumAdmin` |
   | `DEMO_MATCH_ID` | `demo` |
   | `DEMO_BALL_INTERVAL_MS` | `2800` |
   | `DEMO_SIMULATOR_ENABLED` | `true` |
   | `GEMINI_API_KEY` | Your Google Gemini API key (server-side ONLY) |
   | `GEMINI_MODEL_FAST` | `gemini-3.1-flash-lite` |
   | `GEMINI_MODEL_REASONING` | `gemini-3.1-flash-lite` |
4. Health check path is configured to `/api/health` (returns immediately with `dbConnected: true`).
5. Render terminates TLS automatically, exposing:
   - REST: `https://<your-render-app>.onrender.com`
   - WebSocket: `wss://<your-render-app>.onrender.com/ws?matchId=demo&since=0`
6. Run the secure admin seed script once from Render Shell (or locally pointing at Atlas):
   ```bash
   npm run seed:admin
   ```

---

## 3. Vercel Frontend Deployment
1. Import this repository in [Vercel](https://vercel.com) with **Root Directory** set to `frontend`.
2. Vercel detects Vite (`npm run build`, output `dist`) and SPA routing via [frontend/vercel.json](../frontend/vercel.json).
3. Add **Environment Variables** in Vercel:
   - `VITE_API_BASE_URL=https://<your-render-app>.onrender.com`
   - `VITE_WS_URL=wss://<your-render-app>.onrender.com/ws`
4. Deploy and copy your public URL (`https://<your-vercel-app>.vercel.app`).
5. Ensure that exact URL is set inside Render's `CORS_ORIGIN` (no trailing slash).

---

## 4. Post-Deployment Public Verification Checklist
```bash
# 1. Health check
curl https://<your-render-app>.onrender.com/api/health

# 2. Live match & persisted balls
curl https://<your-render-app>.onrender.com/api/matches
curl "https://<your-render-app>.onrender.com/api/matches/demo/balls?since=0"

# 3. 50-client public WSS load test (k6)
k6 run -e WS_URL=wss://<your-render-app>.onrender.com/ws -e MATCH_ID=demo load-test/ws-50-clients.js

# Or zero-dependency Node fallback:
WS_URL=wss://<your-render-app>.onrender.com/ws CLIENTS=50 DURATION_MS=15000 node load-test/ws-50-node.mjs
```
Then smoke-test on the public Vercel URL:
1. Signup as fan (confirm role badge says `FAN`, `/admin` blocked).
2. Confirm `/live` scoreboard updates every ≤3s with `LIVE #<seq>` badge and async AI commentary.
3. Submit an over prediction (`0-5`, `6-10`, `11+`), verify duplicate returns `409`, wait for over end and verify leaderboard update.
4. Post a clean chat message (`201`), an abusive message (`422`), and 6 rapid messages (`429`).
5. Ask Krikbuzz AI *"What is the current score and run rate?"* (grounded answer) and *"What is tomorrow's weather?"* (refusal).
6. Fork a real ball in **What-If Lab** (confirm `HYPOTHETICAL` banner, dual-series histogram, and live score untouched).
7. Log in as seeded admin on `/admin` and verify `POST /api/matches/demo/simulate` + simulator toggle.
8. Capture screenshots at `375px`, `768px`, `1024px`, and `1440px` for your submission deck.
