# Krikbuzz Live — Architecture & Database Schema

## System Architecture

```mermaid
flowchart LR
    User["Fan / Admin Browser"] --> FE["React + Vite + TS + Tailwind (Vercel)"]
    FE -->|"HTTPS REST + JWT"| API["Express.js API (Render)"]
    FE <-->|"Raw WebSocket /ws?matchId=demo&since=N"| WS["ws Hub (ws package)"]
    API --> Sim["Demo Simulator (<= 3s, single loop)"]
    API --> Engine["Cricket Rules Engine"]
    API --> WhatIf["What-If Lab (1,000x2 Paired CRN)"]
    API --> RL["Sliding Window Rate Limiter (5/10s)"]
    API --> AI["Gemini Service (@google/genai)"]
    Sim --> BallSvc["Persist-Before-Broadcast Pipeline"]
    Engine --> BallSvc
    BallSvc --> DB[("MongoDB Atlas")]
    BallSvc --> WS
    BallSvc -.->|"setImmediate (non-blocking)"| AI
    AI -->|"commentary_update"| WS
    API --> DB
    WhatIf -.->|"Read-only snapshot (persisted: false)"| DB
```

## Race-Safe WebSocket Replay Protocol

```mermaid
sequenceDiagram
    participant C as Client
    participant H as CricketWsHub (/ws)
    participant DB as MongoDB (Ball)
    C->>H: Connect /ws?matchId=demo&since=10
    Note over H: Register mode="buffering" BEFORE any await
    H-->>H: Buffer concurrent live ball #12 & #13
    H->>DB: find({ matchId: "demo", seq: { $gt: 10 } }).sort({ seq: 1 })
    DB-->>H: Balls #11, #12 (highWaterMark=12)
    H->>C: Send ball #11 (replayed: true)
    H->>C: Send ball #12 (replayed: true)
    Note over H: Flush buffer sorted asc; dedupe seq <= 12
    H->>C: Send ball #13 (replayed: false, broadcastAt)
    H->>C: Send sync_complete { since: 10, highWaterMark: 12, lastSeq: 13 }
    Note over H: Switch mode="live"
    H->>C: Live ball #14 (replayed: false, broadcastAt)
```

## Database Schema & Indexes (MongoDB + Mongoose)

### 1. `users` (`User.js`)
| Field | Type | Notes / Indexes |
|---|---|---|
| `username` | String (2–32) | Unique index (case-insensitive collation `en`, strength 2) |
| `email` | String | Unique index, lowercase, trimmed |
| `passwordHash` | String | `select: false`, bcrypt hashed (10 rounds signup, 12 admin seed) |
| `role` | `"fan" \| "admin"` | Server-enforced; public signup ALWAYS assigns `"fan"` |
| `points` | Number | Indexed; sorted `{ points: -1, exactHits: -1, createdAt: 1 }` |
| `predictionsCount` | Number | Incremented only after successful prediction insert |
| `exactHits` / `adjacentHits` | Number | Updated atomically during over settlement |
| `favoriteTeam` | String | Optional preference |

### 2. `counters` (`Counter.js`)
| Field | Type | Notes |
|---|---|---|
| `_id` | String | `"global_ball_seq"` |
| `value` | Number | Monotonic counter incremented atomically via `$inc`, synced via `$max` on startup |

### 3. `matches` (`Match.js`)
| Field | Type | Notes / Indexes |
|---|---|---|
| `matchId` | String | Unique index (always-running demo match is `"demo"`) |
| `format` / `maxOvers` | String / Number | T20 (20), T10 (10), ODI |
| `status` | `"scheduled" \| "live" \| "completed"` | Indexed |
| `isDemo` / `seasonRound` | Boolean / Number | Demo rollover increments `seasonRound` without resetting `seq` |
| `currentInnings` / `lastSeq` | Number | Active innings pointer and latest persisted sequence |
| `innings[]` | Embedded Subdoc | `runs`, `wickets`, `legalBalls`, `overs`, `runRate`, `extras`, `overRuns[]`, `batterStats[]`, `bowlerStats[]`, `fallOfWickets[]`, `target` |

### 4. `balls` (`Ball.js`)
| Field | Type | Notes / Indexes |
|---|---|---|
| `seq` | Number (int) | **Unique index**, globally increasing across restarts and rounds |
| `matchId` | String | Compound index `{ matchId: 1, seq: 1 }` and `{ matchId: 1, innings: 1, overNumber: 1 }` |
| `cycle` / `seasonRound` | Number | Cycle/round counter |
| `innings` / `over` / `ball` | Number | 1-based identifiers (also mirrored as `overNumber`, `ballInOver`) |
| `legalBallNumber` / `overDisplay` | Number / String | Legal count and cricket over notation (`e.g. 2.4`, `2.4x` for extras) |
| `batter` / `striker` / `nonStriker` / `bowler` | String | Actors for the delivery |
| `eventType` | Enum | `dot \| run \| four \| six \| wicket \| wide \| noball \| bye \| legbye` |
| `batRuns` / `extraRuns` / `extras` / `totalRuns` / `runs` | Number | Full run & extra breakdown |
| `extraType` | Enum | `none \| wide \| noball \| bye \| legbye` |
| `isLegal` / `isWicket` / `wicketKind` | Boolean / String | Scoring flags & dismissal info |
| `scoreSnapshot` | Embedded | Runs, wickets, overs, legalBalls, runRate, target, innings |
| `commentary` / `commentarySource` / `aiStatus` | String / Enum | Async AI slot (`pending \| completed \| failed`) |

### 5. `predictions` (`Prediction.js`)
| Field | Type | Notes / Indexes |
|---|---|---|
| `matchId`, `userId`, `innings`, `overNumber` | Mixed | **Unique compound index** enforcing 1 prediction per user per over per innings |
| `bucket` | `"0-5" \| "6-10" \| "11+"` | Allowed run buckets |
| `status` | `"pending" \| "settled"` | Conditional update prevents double-scoring |
| `actualRuns`, `actualBucket`, `outcome`, `pointsAwarded` | Mixed | `exact = 10`, `adjacent = 3`, `miss = 0` |

### 6. `chatmessages` (`ChatMessage.js`)
| Field | Type | Notes / Indexes |
|---|---|---|
| `matchId` | String | Compound index `{ matchId: 1, createdAt: -1 }` |
| `userId`, `username`, `role` | Mixed | Authenticated sender metadata |
| `text` | String (max 400) | Only stored if moderation passes |
| `moderation` | Embedded | `{ allowed, source, confidence }` |

### 7. `polls` (`Poll.js`)
| Field | Type | Notes / Indexes |
|---|---|---|
| `matchId` | String | Indexed; active match fan polls |
| `question` | String | Poll prompt |
| `options[]` | Embedded | `{ id, label, votes }` |
| `voterIds[]` | ObjectId[] | Prevents duplicate voting per user |
| `status` | `"open" \| "closed"` | Admin-closable |

## Interactive 3D Stadium Architecture (`frontend/src/components/Stadium3D/`)
- **Lazy-loaded chunk** (`React.lazy` + `Suspense`) keeping main entry bundle fast (`three-vendor` split via `vite.config.ts`).
- **Procedural stadium geometry**: oval mowed turf, pitch & creases, animated zing bails, LED perimeter boards, 3 seating tiers, `InstancedMesh` seats & crowd, cantilevered roof + 28 radial trusses, 6 floodlight towers with `Night / Twilight / Day` lighting presets.
- **Live data sync**: `CanvasTexture` jumbotron painted from live `MatchSummary`, clickable `FieldPlayers3D` (powerplay/middle/death tactical formations) reading real stats from `ScorecardData`, toggleable illustrative `WagonWheel3D`, `DeliveryEffect` shot trail, and `CelebrationFX3D` firework burst (strictly suppressed in `REPLAY` mode).
- **Performance & safety**: dynamic DPR, `IntersectionObserver` frameloop pause when offscreen, `TubeGeometry` & `CanvasTexture` disposal, `CanvasErrorBoundary`, WebGL detection with `StadiumFallback` to 2D view, and reduced-motion-aware GSAP camera preset transitions.

## Leaderboard Streaks
`getLeaderboard()` computes `streak` (current consecutive `exact` or `adjacent` settled hits) and `accuracyPct` directly from settled MongoDB `Prediction` records alongside existing `points`, `exactHits`, `adjacentHits`, and `predictionsCount` fields.

## Core Engineering Invariants
1. **Persist before broadcast:** Every ball commits to MongoDB before `wsHub.broadcastBall()` executes.
2. **Global sequence never resets:** Startup `syncGlobalSequence()` applies `$max` from `Ball` onto `Counter`.
3. **Fail-closed chat moderation:** Rule filter blocks explicit abuse with `422`; when Gemini is configured and fails/returns invalid JSON after retries, the API fails closed with `503` (never silently bypassing).
4. **Immutable What-If Lab:** `reconstructStateBeforeBall()` + paired Common Random Numbers (`1,000 × 2` trials) run exclusively on cloned in-memory snapshots (`persisted: false`, `wsBroadcasted: false`).
5. **Grounded Ask the Match:** All totals, over stats, and batter/bowler figures are computed in backend Node.js code from MongoDB; off-topic and unbowled-over questions are refused without calling Gemini.
