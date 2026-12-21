import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';
import { seedInitialState } from '../../src/seed.js';
import { wsHub } from '../../src/services/wsHub.js';
import { recordSimulatedBall } from '../../src/services/ballService.js';

function collectMessages(ws, stopPredicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const msgs = [];
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for WS messages (got ${msgs.length})`)), timeoutMs);

    ws.on('message', (raw) => {
      const parsed = JSON.parse(String(raw));
      msgs.push(parsed);
      if (stopPredicate(parsed, msgs)) {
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

describe('WebSocket ordered replay & race-safe recovery', () => {
  let server;
  let port;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.GEMINI_API_KEY = '';
    const externalUri = process.env.TEST_MONGODB_URI || '';
    await connectDB(externalUri ? { uri: externalUri } : { useInMemory: true });
    await seedInitialState();

    const app = createApp();
    server = http.createServer(app);
    wsHub.attach(server, { path: '/ws' });
    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;
  });

  afterAll(async () => {
    await wsHub.close();
    if (server) await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  });

  it('replays missed balls from since=0 with top-level type:"ball" and integer seq', async () => {
    await recordSimulatedBall('demo', { forcedEvent: 'single', skipAi: true });
    await recordSimulatedBall('demo', { forcedEvent: 'four', skipAi: true });
    await recordSimulatedBall('demo', { forcedEvent: 'six', skipAi: true });

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
    const msgs = await collectMessages(ws, (m) => m.type === 'sync_complete');
    ws.close();

    const balls = msgs.filter((m) => m.type === 'ball');
    expect(balls).toHaveLength(3);
    expect(balls.map((b) => b.seq)).toEqual([1, 2, 3]);
    for (const b of balls) {
      expect(b.type).toBe('ball');
      expect(Number.isInteger(b.seq)).toBe(true);
    }

    const sync = msgs.find((m) => m.type === 'sync_complete');
    expect(sync.lastSeq).toBe(3);
    expect(sync.replayedCount).toBe(3);
  });

  it('recovers missed deliveries on reconnect using since=2 without duplicates', async () => {
    await recordSimulatedBall('demo', { forcedEvent: 'dot', skipAi: true });
    await recordSimulatedBall('demo', { forcedEvent: 'wicket', skipAi: true });

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=2`);
    const msgs = await collectMessages(ws, (m) => m.type === 'sync_complete');

    const replayedBalls = msgs.filter((m) => m.type === 'ball');
    expect(replayedBalls.map((b) => b.seq)).toEqual([3, 4, 5]);

    // Now verify live delivery after sync_complete
    const livePromise = collectMessages(ws, (m) => m.type === 'ball' && m.seq === 6);
    await recordSimulatedBall('demo', { forcedEvent: 'four', skipAi: true });
    const liveMsgs = await livePromise;
    expect(liveMsgs[0].type).toBe('ball');
    expect(liveMsgs[0].seq).toBe(6);
    expect(liveMsgs[0].replayed).toBe(false);

    ws.close();
  });

  it('buffers and deduplicates concurrent broadcasts during replay without gaps or out-of-order seq', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);

    // Fire 3 concurrent broadcasts immediately as connection opens
    const waitAll = collectMessages(ws, (_m, all) => {
      const ballSeqs = all.filter((x) => x.type === 'ball').map((x) => x.seq);
      return ballSeqs.includes(9);
    }, 6000);

    await Promise.all([
      recordSimulatedBall('demo', { forcedEvent: 'single', skipAi: true }),
      recordSimulatedBall('demo', { forcedEvent: 'four', skipAi: true }),
      recordSimulatedBall('demo', { forcedEvent: 'six', skipAi: true }),
    ]);

    const msgs = await waitAll;
    ws.close();

    const seqs = msgs.filter((m) => m.type === 'ball').map((m) => m.seq);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});
