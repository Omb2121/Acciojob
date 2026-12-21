import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { Ball } from '../../src/models/Ball.js';
import { CricketWsHub } from '../../src/services/wsHub.js';

function makeBall(seq, matchId = 'demo') {
  return {
    seq,
    matchId,
    innings: 1,
    overNumber: Math.floor((seq - 1) / 6) + 1,
    ballInOver: ((seq - 1) % 6) + 1,
    legalBallNumber: seq,
    overDisplay: `${Math.floor(seq / 6)}.${seq % 6}`,
    eventType: seq % 4 === 0 ? 'four' : 'single',
    totalRuns: seq % 4 === 0 ? 4 : 1,
    scoreSnapshot: { runs: seq * 2, wickets: 0, overs: `${Math.floor(seq / 6)}.${seq % 6}`, legalBalls: seq, runRate: 12, target: null, innings: 1 },
    summaryText: `Ball ${seq}`,
  };
}

function collectUntil(ws, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const msgs = [];
    const timer = setTimeout(() => reject(new Error(`WS timeout; got ${msgs.length} msgs`)), timeoutMs);
    ws.on('message', (raw) => {
      const m = JSON.parse(String(raw));
      msgs.push(m);
      if (predicate(m, msgs)) {
        clearTimeout(timer);
        resolve(msgs);
      }
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('CricketWsHub race-safe replay (live TCP/WS)', () => {
  let server;
  let port;
  let hub;
  let store = [];
  let replayDelayMs = 0;

  beforeAll(async () => {
    vi.spyOn(Ball, 'find').mockImplementation((query) => {
      const since = query?.seq?.$gt ?? 0;
      const matchId = query?.matchId ?? 'demo';
      const rows = store
        .filter((b) => b.matchId === matchId && b.seq > since)
        .sort((a, b) => a.seq - b.seq);
      return {
        sort: () => ({
          lean: async () => {
            if (replayDelayMs > 0) {
              await new Promise((r) => setTimeout(r, replayDelayMs));
            }
            return rows;
          },
        }),
      };
    });

    hub = new CricketWsHub();
    server = http.createServer((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });
    hub.attach(server, { path: '/ws' });
    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await hub.close();
    await new Promise((resolve) => server.close(resolve));
  });

  it('replays seq > since in ascending order with top-level type:"ball" and integer seq', async () => {
    replayDelayMs = 0;
    store = [makeBall(1), makeBall(2), makeBall(3), makeBall(4)];

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=1`);
    const msgs = await collectUntil(ws, (m) => m.type === 'sync_complete');
    ws.close();

    const balls = msgs.filter((m) => m.type === 'ball');
    expect(balls.map((b) => b.seq)).toEqual([2, 3, 4]);
    for (const b of balls) {
      expect(b.type).toBe('ball');
      expect(Number.isInteger(b.seq)).toBe(true);
    }
    const sync = msgs.find((m) => m.type === 'sync_complete');
    expect(sync.lastSeq).toBe(4);
    expect(sync.replayedCount).toBe(3);
  });

  it('buffers live balls during delayed replay, deduplicates overlap, and flushes in strict order', async () => {
    replayDelayMs = 120;
    store = [makeBall(1), makeBall(2), makeBall(3)];

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
    await new Promise((resolve) => ws.on('open', resolve));

    // Broadcast overlapping seq 3 + new live seq 4 and 5 WHILE DB replay is still awaiting!
    const waitSync = collectUntil(ws, (m) => m.type === 'sync_complete');
    hub.broadcastBall('demo', makeBall(3));
    hub.broadcastBall('demo', makeBall(5));
    hub.broadcastBall('demo', makeBall(4));

    const msgs = await waitSync;
    const balls = msgs.filter((m) => m.type === 'ball');
    expect(balls.map((b) => b.seq)).toEqual([1, 2, 3, 4, 5]); // strictly ordered, zero dupes!

    // Confirm live mode works after flush
    const livePromise = collectUntil(ws, (m) => m.type === 'ball' && m.seq === 6);
    hub.broadcastBall('demo', makeBall(6));
    const liveMsgs = await livePromise;
    expect(liveMsgs[0].seq).toBe(6);
    expect(liveMsgs[0].replayed).toBe(false);
    ws.close();
  });

  it('handles 50 concurrent WS clients with <1s live delivery latency, zero gaps, and zero duplicates', async () => {
    replayDelayMs = 20;
    store = [makeBall(1), makeBall(2), makeBall(3)];

    const clients = Array.from({ length: 50 }, () => new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`));
    const syncPromises = clients.map((ws) => collectUntil(ws, (m) => m.type === 'sync_complete', 6000));
    const syncResults = await Promise.all(syncPromises);

    for (const msgs of syncResults) {
      const sync = msgs.find((m) => m.type === 'sync_complete');
      expect(sync.highWaterMark).toBe(3);
      const seqs = msgs.filter((m) => m.type === 'ball').map((m) => m.seq);
      expect(seqs).toEqual([1, 2, 3]);
    }

    // Now broadcast live seq 4 and 5 and measure worst-case delivery latency across all 50 clients
    const sentAt = Date.now();
    const livePromises = clients.map((ws) => collectUntil(ws, (m) => m.type === 'ball' && m.seq === 5, 4000));
    hub.broadcastBall('demo', makeBall(4));
    hub.broadcastBall('demo', makeBall(5));
    const liveResults = await Promise.all(livePromises);
    const maxLatencyMs = Date.now() - sentAt;

    expect(maxLatencyMs).toBeLessThan(1000);
    for (const msgs of liveResults) {
      const liveSeqs = msgs.filter((m) => m.type === 'ball').map((m) => m.seq);
      expect(liveSeqs).toEqual([4, 5]);
      for (const m of msgs) {
        expect(m.replayed).toBe(false);
        expect(typeof m.broadcastAt).toBe('number');
      }
    }

    for (const ws of clients) ws.close();
  });

  it('recovers missed balls on reconnect before live delivery and answers ping with pong', async () => {
    replayDelayMs = 0;
    store = [makeBall(1), makeBall(2), makeBall(3), makeBall(4), makeBall(5), makeBall(6)];

    // Client previously saw up to seq 3, disconnects, reconnects with since=3
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=3`);
    const replayMsgs = await collectUntil(ws, (m) => m.type === 'sync_complete', 4000);
    const replayedSeqs = replayMsgs.filter((m) => m.type === 'ball').map((m) => m.seq);
    expect(replayedSeqs).toEqual([4, 5, 6]);

    // Verify JSON ping/pong heartbeat
    const pongPromise = collectUntil(ws, (m) => m.type === 'pong', 2000);
    ws.send(JSON.stringify({ type: 'ping' }));
    const pongMsgs = await pongPromise;
    expect(pongMsgs[0].type).toBe('pong');
    expect(typeof pongMsgs[0].ts).toBe('number');

    // Verify next live ball arrives cleanly after replay
    const livePromise = collectUntil(ws, (m) => m.type === 'ball' && m.seq === 7, 2000);
    hub.broadcastBall('demo', makeBall(7));
    const liveMsgs = await livePromise;
    expect(liveMsgs[0].seq).toBe(7);
    expect(liveMsgs[0].replayed).toBe(false);

    // Verify invalid/non-integer seq is strictly rejected before broadcast
    expect(() => hub.broadcastBall('demo', { seq: 1.5 })).toThrow(/Invalid ball seq/);
    expect(() => hub.broadcastBall('demo', { seq: NaN })).toThrow(/Invalid ball seq/);
    expect(() => hub.broadcastBall('demo', {})).toThrow(/Invalid ball seq/);

    ws.close();
  });
});
