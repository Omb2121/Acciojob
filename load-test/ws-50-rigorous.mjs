/**
 * Rigorous 50-Client Independent WebSocket Audit & Recovery Test (Node.js)
 *
 * Tests the ACTUAL `CricketWsHub` over real TCP WebSocket sockets:
 *  - 50 simultaneous independent clients connecting at /ws?matchId=demo&since=0
 *  - Pre-seeded history (10 balls) replayed strictly ascending
 *  - Continuous live broadcasts (15 more balls, seq 11..25)
 *  - Forced mid-stream disconnects on 15 clients at seq=15, followed by automatic
 *    reconnection with ?since=15 while balls 16..20 broadcast concurrently during replay delay
 *  - Verifies top-level type==="ball", integer seq, zero gaps, zero duplicates,
 *    ping/pong heartbeat, delivery latency < 1000ms, and 100% recovery rate.
 *
 * Usage:
 *   node load-test/ws-50-rigorous.mjs
 */
import http from 'node:http';
import { WebSocket } from '../backend/node_modules/ws/wrapper.mjs';
import { CricketWsHub } from '../backend/src/services/wsHub.js';
import { Ball } from '../backend/src/models/Ball.js';

const TOTAL_CLIENTS = 50;
const INITIAL_HISTORY = 10;
const LIVE_BALLS_AFTER = 15; // total balls = 25 (seq 1..25)
const TOTAL_BALLS = INITIAL_HISTORY + LIVE_BALLS_AFTER;
const DISCONNECT_COUNT = 15; // clients 0..14 forcibly dropped at seq 15
const DISCONNECT_AT_SEQ = 15;
const RECONNECT_AFTER_SEQ = 20;

const persistedBalls = [];
let simulatedDbDelayMs = 25;

function makeBall(seq) {
  const legal = seq;
  const ov = `${Math.floor(legal / 6)}.${legal % 6}`;
  return {
    seq,
    matchId: 'demo',
    seasonRound: 1,
    cycle: 1,
    innings: 1,
    overNumber: Math.floor((legal - 1) / 6) + 1,
    over: Math.floor((legal - 1) / 6) + 1,
    ballInOver: ((legal - 1) % 6) + 1,
    ball: ((legal - 1) % 6) + 1,
    legalBallNumber: legal,
    overDisplay: ov,
    eventType: seq % 6 === 0 ? 'six' : seq % 4 === 0 ? 'four' : 'single',
    totalRuns: seq % 6 === 0 ? 6 : seq % 4 === 0 ? 4 : 1,
    runs: seq % 6 === 0 ? 6 : seq % 4 === 0 ? 4 : 1,
    extras: 0,
    isLegal: true,
    isWicket: false,
    scoreSnapshot: { runs: seq * 2, wickets: 0, overs: ov, legalBalls: legal, runRate: 12, target: null, innings: 1 },
    summaryText: `Delivery #${seq}`,
  };
}

// Seed initial persisted history (1..10)
for (let i = 1; i <= INITIAL_HISTORY; i += 1) {
  persistedBalls.push(makeBall(i));
}

// Wire Ball.find directly to the live in-memory persisted array (simulates MongoDB query latency)
Ball.find = (query) => ({
  sort: (sortObj) => ({
    limit: (lim) => ({
      lean: async () => {
        if (simulatedDbDelayMs > 0) {
          await new Promise((r) => setTimeout(r, simulatedDbDelayMs));
        }
        const since = query?.seq?.$gt ?? 0;
        const rows = persistedBalls
          .filter((b) => b.matchId === query.matchId && (!since || b.seq > since));
        rows.sort((a, b) => (sortObj.seq === -1 ? b.seq - a.seq : a.seq - b.seq));
        return rows.slice(0, lim);
      },
    }),
  }),
});

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function run() {
  const hub = new CricketWsHub();
  const server = http.createServer((_req, res) => {
    res.writeHead(200);
    res.end('ok');
  });
  hub.attach(server, { path: '/ws' });
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;

  const stats = {
    totalFrames: 0,
    contractViolations: 0,
    orderViolations: 0,
    duplicateViolations: 0,
    pongReceived: 0,
    disconnectsExecuted: 0,
    recoveryAttempts: 0,
    recoverySuccesses: 0,
    liveLatenciesMs: [],
    replaySyncMs: [],
    reconnectSyncMs: [],
    wsErrors: 0,
  };

  const clients = Array.from({ length: TOTAL_CLIENTS }, (_, id) => ({
    id,
    ws: null,
    seenSeqs: [],
    lastSeq: 0,
    seenSet: new Set(),
    willDisconnect: id < DISCONNECT_COUNT,
    disconnectedOnce: false,
    reconnected: false,
    pongOk: false,
    initialSynced: false,
    donePromise: null,
    resolveDone: null,
    rejectDone: null,
  }));

  function attachClient(c, since, isReconnect = false) {
    const connectStarted = Date.now();
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=${since}`);
    c.ws = ws;

    ws.on('error', () => {
      stats.wsErrors += 1;
    });

    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'ping' }));
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        stats.contractViolations += 1;
        return;
      }

      if (msg.type === 'pong') {
        if (!c.pongOk) {
          c.pongOk = true;
          stats.pongReceived += 1;
        }
        return;
      }

      if (msg.type === 'sync_complete') {
        const elapsed = Date.now() - connectStarted;
        if (!isReconnect) {
          c.initialSynced = true;
          stats.replaySyncMs.push(elapsed);
        } else {
          c.reconnected = true;
          stats.reconnectSyncMs.push(elapsed);
        }
        return;
      }

      if (msg.type === 'ball') {
        stats.totalFrames += 1;

        // Verify strict top-level contract
        if (msg.type !== 'ball' || !Number.isInteger(msg.seq)) {
          stats.contractViolations += 1;
        }
        if (c.seenSet.has(msg.seq)) {
          stats.duplicateViolations += 1;
        }
        if (msg.seq <= c.lastSeq) {
          stats.orderViolations += 1;
        } else {
          c.lastSeq = msg.seq;
        }
        c.seenSet.add(msg.seq);
        c.seenSeqs.push(msg.seq);

        if (msg.replayed === false && typeof msg.broadcastAt === 'number') {
          stats.liveLatenciesMs.push(Math.max(0, Date.now() - msg.broadcastAt));
        }

        // Forced mid-stream disconnect on subset of clients at seq=15
        if (c.willDisconnect && !c.disconnectedOnce && msg.seq === DISCONNECT_AT_SEQ) {
          c.disconnectedOnce = true;
          stats.disconnectsExecuted += 1;
          ws.close();
          return;
        }

        if (msg.seq === TOTAL_BALLS) {
          c.resolveDone();
        }
      }
    });
  }

  for (const c of clients) {
    c.donePromise = new Promise((resolve, reject) => {
      c.resolveDone = resolve;
      c.rejectDone = reject;
    });
    attachClient(c, 0, false);
  }

  // Wait for all 50 clients to finish initial replay sync (1..10)
  await new Promise((resolve, reject) => {
    const start = Date.now();
    const poll = setInterval(() => {
      if (clients.every((c) => c.initialSynced)) {
        clearInterval(poll);
        resolve();
      } else if (Date.now() - start > 5000) {
        clearInterval(poll);
        reject(new Error('Initial 50-client replay timed out'));
      }
    }, 15);
  });

  // Broadcast live balls 11..25 (with reconnects firing concurrently at seq=20!)
  const waitTimeout = setTimeout(() => {
    for (const c of clients) {
      if (c.seenSeqs.length < TOTAL_BALLS) {
        c.rejectDone(new Error(`Client ${c.id} only got ${c.seenSeqs.length}/${TOTAL_BALLS} balls`));
      }
    }
  }, 8000);

  for (let seq = INITIAL_HISTORY + 1; seq <= TOTAL_BALLS; seq += 1) {
    const ball = makeBall(seq);
    persistedBalls.push(ball);
    hub.broadcastBall('demo', ball);

    // At seq=20, trigger reconnect on all 15 disconnected clients WHILE ball 21 & 22 also fire!
    if (seq === RECONNECT_AFTER_SEQ) {
      simulatedDbDelayMs = 40; // force overlap window so buffering + dedupe is genuinely stressed!
      for (const c of clients.filter((x) => x.willDisconnect)) {
        stats.recoveryAttempts += 1;
        attachClient(c, c.lastSeq, true);
      }
      // Fire next ball right away while reconnect DB replay is still in flight
      await new Promise((r) => setTimeout(r, 10));
    } else {
      await new Promise((r) => setTimeout(r, 35));
    }
  }

  await Promise.all(clients.map((c) => c.donePromise));
  clearTimeout(waitTimeout);

  // Verify every single client received exact sequence [1..25] with zero gaps & zero dupes
  let gapViolations = 0;
  for (const c of clients) {
    const exactMatch =
      c.seenSeqs.length === TOTAL_BALLS &&
      c.seenSeqs.every((seq, idx) => seq === idx + 1);
    if (!exactMatch) {
      gapViolations += 1;
    } else if (c.willDisconnect && c.reconnected) {
      stats.recoverySuccesses += 1;
    }
  }

  for (const c of clients) {
    try { c.ws?.close(); } catch { /* ignore */ }
  }
  await hub.close();
  await new Promise((r) => server.close(r));

  stats.liveLatenciesMs.sort((a, b) => a - b);
  stats.replaySyncMs.sort((a, b) => a - b);
  stats.reconnectSyncMs.sort((a, b) => a - b);

  const report = {
    environment: 'local-loopback-tcp (real CricketWsHub + 50 real ws clients)',
    clients: TOTAL_CLIENTS,
    totalBallsPerClient: TOTAL_BALLS,
    expectedTotalFrames: TOTAL_CLIENTS * TOTAL_BALLS,
    receivedTotalFrames: stats.totalFrames,
    contractViolations: stats.contractViolations,
    orderViolations: stats.orderViolations,
    duplicateViolations: stats.duplicateViolations,
    gapViolations,
    pongVerifiedClients: stats.pongReceived,
    wsErrors: stats.wsErrors,
    disconnectsExecuted: stats.disconnectsExecuted,
    recoveryAttempts: stats.recoveryAttempts,
    recoverySuccesses: stats.recoverySuccesses,
    recoveryRatePct: stats.recoveryAttempts
      ? Number(((stats.recoverySuccesses / stats.recoveryAttempts) * 100).toFixed(1))
      : 100,
    liveLatencyMs: {
      min: stats.liveLatenciesMs[0] ?? 0,
      p50: percentile(stats.liveLatenciesMs, 50),
      p95: percentile(stats.liveLatenciesMs, 95),
      max: stats.liveLatenciesMs[stats.liveLatenciesMs.length - 1] ?? 0,
      samples: stats.liveLatenciesMs.length,
    },
    initialReplaySyncMs: {
      p50: percentile(stats.replaySyncMs, 50),
      p95: percentile(stats.replaySyncMs, 95),
      max: stats.replaySyncMs[stats.replaySyncMs.length - 1] ?? 0,
    },
    reconnectReplaySyncMs: {
      p50: percentile(stats.reconnectSyncMs, 50),
      p95: percentile(stats.reconnectSyncMs, 95),
      max: stats.reconnectSyncMs[stats.reconnectSyncMs.length - 1] ?? 0,
    },
    passAllChecks:
      stats.contractViolations === 0 &&
      stats.orderViolations === 0 &&
      stats.duplicateViolations === 0 &&
      gapViolations === 0 &&
      stats.wsErrors === 0 &&
      stats.pongReceived === TOTAL_CLIENTS &&
      stats.recoverySuccesses === stats.recoveryAttempts &&
      (stats.liveLatenciesMs[stats.liveLatenciesMs.length - 1] ?? 0) < 1000,
  };

  console.log(JSON.stringify(report, null, 2));
  if (!report.passAllChecks) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('[ws-50-rigorous] FAILED:', err);
  process.exit(1);
});
