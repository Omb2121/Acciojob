# Krikbuzz Live — Hackathon Pitch & Judge Demo Guide

> **Core Identity:** *"Krikbuzz Live — Every Ball Persisted. Replayed. Simulated. Understood."*

---

## 30-Second Elevator Pitch

> "Most live cricket apps are brittle widgets showing ephemeral scores. **Krikbuzz Live** is an intelligent, broadcast-grade digital cricket stadium where **every single ball is persisted in MongoDB with a monotonic sequence number before it broadcasts over raw WebSockets**. Fans explore a real-time interactive **3D stadium**, lock over-by-over predictions scored automatically, chat safely behind fail-closed **Gemini moderation**, ask database-grounded questions with zero hallucinated stats, and fork any past ball into **1,000 paired Monte Carlo What-If simulations**—without ever touching live match data."

---

## Timed 2-Minute Live Demo Script

| Time | Screen / Action | What to Say |
|---|---|---|
| **0:00 – 0:20** | **Centre Page** (`/`) | Show the live command center, DB/WS health badge, innings progress bar, and live match momentum graph updating every 2.8s. |
| **0:20 – 0:45** | **Live Match Arena → Stadium 3D** (`/live`) | Click **Stadium 3D**. Orbit 360°, click a **3D player** to inspect real scorecard stats, toggle **Shots** (3D Wagon Wheel), switch **Night / Twilight / Day**, and note the jumbotron updating live from MongoDB. |
| **0:45 – 1:05** | **REPLAY Mode + Observability** (`/live` → `/observability`) | Switch to **REPLAY**, scrub back 5 balls (notice celebrations stay suppressed), then open **Observability** to prove monotonic `seq`, `0` gaps, `0` duplicates, and race-safe replay count. |
| **1:05 – 1:25** | **Predictions + Fan Chat** (`/predictions` & `/chat`) | Place an over bucket (`0-5`, `6-10`, `11+`), show duplicate/lock enforcement and streak badges on the leaderboard. Send a safe chat message, then try an abusive phrase to show live **HTTP 422** moderation blocking it. |
| **1:25 – 1:45** | **Ask Krikbuzz AI** (`/ask`) | Ask *"Who is the top scorer right now?"* (grounded backend math + evidence seq) and then an unsupported question like *"Who won the 2011 World Cup?"* (clean refusal, zero hallucination). |
| **1:45 – 2:00** | **What-If Lab** (`/what-if`) | Pick a past ball, flip it to a **Six** or **Wicket**, adjust pitch/bowling plan, run **1,000 × 2 simulations**, show actual vs hypothetical distribution curves, and point out `persisted: false` — live match untouched. |

---

## 5 Concrete Judge Demo Moments

1. **Reconnect Recovery Live**: Open DevTools or **Observability**, note `lastSeq`, disconnect/reconnect WS — watch missed balls replay in ascending `seq` order with zero duplicates before switching to live mode.
2. **Fail-Closed Moderation (`HTTP 422`)**: Submit an abusive phrase in Fan Chat; show the real HTTP `422` response and prove the message is never saved to MongoDB or broadcast to other tabs.
3. **Database-Grounded AI Guardrail**: Contrast a real-match question (exact numbers from MongoDB + cited `seq`) against an out-of-scope question (instant refusal without inventing stats).
4. **3D Stadium Real-Time Sync**: Show the live `CanvasTexture` jumbotron, dynamic fielder phase shifts (powerplay/middle/death), and **clearly labeled illustrative** 3D shot arcs.
5. **Immutable What-If Forking**: After running 1,000 × 2 simulations on a past wicket, jump back to **Live Match Arena** and show the real match score and `globalSeq` were completely unaffected.

---

## Likely Judge Questions & Honest Answers

- **Q: "Are the 3D shot arcs real ball-tracking coordinates?"**
  - **A:** No. Our engine persists outcome/runs/wickets, not Hawk-Eye 3D coordinates. The 3D arcs and fielder positions are explicitly labeled as **illustrative visualizations** seeded deterministically from real ball `seq` and `eventType`.
- **Q: "What happens if Gemini goes down or times out during the demo?"**
  - **A:** Balls still persist and broadcast immediately because commentary runs asynchronously (`setImmediate`). Ask the Match uses backend-computed stats with labeled deterministic fallback text. Chat moderation **fails closed (`503`)** rather than silently letting abuse through.
- **Q: "How do you prevent duplicate balls or sequence resets on restart?"**
  - **A:** Every delivery commits to MongoDB with a unique integer `seq` backed by an atomic `Counter` collection. On startup, `syncGlobalSequence()` applies `$max` against stored balls so `seq` never resets.
- **Q: "How do you prevent a fan from calling the admin simulator?"**
  - **A:** Public signup always forces `role: "fan"`. `POST /api/matches/:id/simulate` requires a valid JWT verified against the DB user with `role === "admin"`, returning `403` to fans.
- **Q: "Are those 50-client WS numbers from production or localhost?"**
  - **A:** Recorded clearly in `docs/TEST_EVIDENCE.md` with the exact target host (`127.0.0.1` local loopback vs deployed public `wss://` URL) so metrics are never misrepresented.

---

## Stage Fallback Plan

| Failure Scenario | Immediate Mitigation |
|---|---|
| **Venue Wi-Fi drops** | Run backend + Vite locally (`npm --prefix backend start` & `npm --prefix frontend run dev`) using `USE_IN_MEMORY_DB=true` — `/api/health` honestly labels `dbMode: "in-memory"`. |
| **Gemini API quota / timeout** | App stays 100% usable with clearly labeled deterministic fallbacks for commentary & Ask the Match; moderation stays fail-closed via rule filter + `503`. |
| **WebGL disabled on demo laptop** | `StadiumScene` automatically renders `StadiumFallback` with a one-click **Switch to 2D Stadium** button — zero broken screens. |
| **MongoDB Atlas cold start / IP block** | Verify Atlas IP allowlist ahead of demo; keep local fallback ready and state clearly which DB mode is active. |
