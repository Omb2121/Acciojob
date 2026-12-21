/**
 * Krikbuzz Live — 50-Client WebSocket Load Test (Node.js built-in WebSocket)
 * Fallback runner when `k6` binary is not installed locally.
 *
 * Usage:
 *   node load-test/ws-50-node.mjs
 *   WS_URL=ws://localhost:4000/ws CLIENTS=50 DURATION_MS=10000 node load-test/ws-50-node.mjs
 */
const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:4000/ws';
const MATCH_ID = process.env.MATCH_ID || 'demo';
const CLIENTS = Number.parseInt(process.env.CLIENTS || '50', 10);
const DURATION_MS = Number.parseInt(process.env.DURATION_MS || '10000', 10);

async function run() {
  console.log(`[LoadTest] Launching ${CLIENTS} concurrent WS clients -> ${WS_URL}?matchId=${MATCH_ID}&since=0`);
  const results = [];

  const promises = Array.from({ length: CLIENTS }, (_, idx) => new Promise((resolve) => {
    const start = Date.now();
    let syncMs = null;
    let lastSeq = 0;
    let balls = 0;
    let orderViolations = 0;
    let errors = 0;
    const ws = new WebSocket(`${WS_URL}?matchId=${encodeURIComponent(MATCH_ID)}&since=0`);

    const finish = () => {
      try { ws.close(); } catch { /* ignore */ }
      resolve({ idx, syncMs, balls, lastSeq, orderViolations, errors });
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

    ws.addEventListener('close', () => {
      clearTimeout(timer);
      resolve({ idx, syncMs, balls, lastSeq, orderViolations, errors });
    });
  }));

  const rows = await Promise.all(promises);
  const synced = rows.filter((r) => r.syncMs !== null);
  const syncTimes = synced.map((r) => r.syncMs).sort((a, b) => a - b);
  const p95 = syncTimes.length ? syncTimes[Math.floor(syncTimes.length * 0.95)] : null;
  const totalBalls = rows.reduce((s, r) => s + r.balls, 0);
  const totalViolations = rows.reduce((s, r) => s + r.orderViolations, 0);
  const totalErrors = rows.reduce((s, r) => s + r.errors, 0);

  console.log('[LoadTest] Summary:', JSON.stringify({
    clients: CLIENTS,
    syncedClients: synced.length,
    totalBallFrames: totalBalls,
    orderViolations: totalViolations,
    errors: totalErrors,
    p95SyncMs: p95,
    maxLastSeq: Math.max(...rows.map((r) => r.lastSeq), 0),
  }, null, 2));

  if (synced.length < CLIENTS || totalViolations > 0) {
    process.exitCode = 1;
  }
}

run();
