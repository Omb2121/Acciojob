/**
 * Krikbuzz Live — 50-Client WebSocket Load Test (Node.js built-in WebSocket)
 * Measures BOTH ordered replay sync AND live server-to-client ball delivery latency.
 *
 * Usage:
 *   node load-test/ws-50-node.mjs
 *   WS_URL=wss://your-render-app.onrender.com/ws CLIENTS=50 DURATION_MS=15000 node load-test/ws-50-node.mjs
 */
const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:4000/ws';
const MATCH_ID = process.env.MATCH_ID || 'demo';
const CLIENTS = Number.parseInt(process.env.CLIENTS || '50', 10);
const DURATION_MS = Number.parseInt(process.env.DURATION_MS || '12000', 10);
const SINCE_MODE = process.env.SINCE_MODE || '0'; // '0' for full cold replay, or integer cursor

function pct(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}

async function run() {
  console.log(`[LoadTest] Launching ${CLIENTS} concurrent WS clients -> ${WS_URL}?matchId=${MATCH_ID}&since=${SINCE_MODE} (${DURATION_MS}ms)`);

  const liveLatencies = [];
  const promises = Array.from({ length: CLIENTS }, (_, idx) => new Promise((resolve) => {
    const start = Date.now();
    let syncMs = null;
    let lastSeq = 0;
    let balls = 0;
    let liveBalls = 0;
    let orderViolations = 0;
    let errors = 0;
    let settled = false;
    const ws = new WebSocket(`${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}&since=${encodeURIComponent(SINCE_MODE)}`);

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch { /* ignore */ }
      resolve({ idx, syncMs, balls, liveBalls, lastSeq, orderViolations, errors });
    };

    const timer = setTimeout(finish, DURATION_MS);

    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.type === 'ball') {
          if (!Number.isInteger(msg.seq) || msg.seq <= lastSeq) {
            orderViolations += 1;
          } else {
            lastSeq = msg.seq;
          }
          balls += 1;
          if (msg.replayed === false && msg.broadcastAt) {
            const sentMs = typeof msg.broadcastAt === 'number' ? msg.broadcastAt : Date.parse(msg.broadcastAt);
            if (Number.isFinite(sentMs)) {
              const latency = Math.max(0, Date.now() - sentMs);
              liveLatencies.push(latency);
              liveBalls += 1;
            }
          }
        } else if (msg.type === 'sync_complete' && syncMs === null) {
          syncMs = Date.now() - start;
        }
      } catch {
        errors += 1;
      }
    });

    ws.addEventListener('error', () => {
      errors += 1;
    });

    ws.addEventListener('close', finish);
  }));

  const rows = await Promise.all(promises);
  const synced = rows.filter((r) => r.syncMs !== null);
  const syncTimes = synced.map((r) => r.syncMs).sort((a, b) => a - b);
  const sortedLat = liveLatencies.sort((a, b) => a - b);

  const summary = {
    target: WS_URL,
    clients: CLIENTS,
    syncedClients: synced.length,
    totalBallFrames: rows.reduce((s, r) => s + r.balls, 0),
    liveBallFrames: rows.reduce((s, r) => s + r.liveBalls, 0),
    orderViolations: rows.reduce((s, r) => s + r.orderViolations, 0),
    errors: rows.reduce((s, r) => s + r.errors, 0),
    p50SyncMs: pct(syncTimes, 0.5),
    p95SyncMs: pct(syncTimes, 0.95),
    liveLatencyMs: {
      samples: sortedLat.length,
      p50: pct(sortedLat, 0.5),
      p95: pct(sortedLat, 0.95),
      max: sortedLat.length ? sortedLat[sortedLat.length - 1] : null,
      under1000ms: sortedLat.length ? sortedLat.every((v) => v <= 1000) : null,
    },
    maxLastSeq: Math.max(...rows.map((r) => r.lastSeq), 0),
  };

  console.log('[LoadTest] Summary:', JSON.stringify(summary, null, 2));

  if (synced.length < CLIENTS || summary.orderViolations > 0) {
    process.exitCode = 1;
  }
}

run();
