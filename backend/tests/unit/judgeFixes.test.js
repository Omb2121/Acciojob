import http from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../../src/app.js';
import { Match } from '../../src/models/Match.js';
import { Ball } from '../../src/models/Ball.js';
import { User } from '../../src/models/User.js';
import { CricketWsHub } from '../../src/services/wsHub.js';
import { authRateLimiter } from '../../src/services/rateLimiter.js';
import { resetAiClientFactory, setAiClientFactory } from '../../src/services/aiService.js';
import { applyDelivery, createDemoMatchDoc, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';

describe('Judge Evaluation Critical Fixes', () => {
  afterEach(() => {
    authRateLimiter.reset();
    resetAiClientFactory();
    vi.restoreAllMocks();
  });

  it('replays the LATEST 1,000 balls on since=0 (no live-edge gap on long-running matches)', async () => {
    const allBalls = Array.from({ length: 1050 }, (_, i) => ({
      seq: i + 1,
      matchId: 'demo',
      innings: 1,
      overNumber: 1,
      ballInOver: 1,
      overDisplay: '0.1',
      scoreSnapshot: { runs: i + 1, wickets: 0, overs: '0.1', legalBalls: 1, runRate: 6, target: null, innings: 1 },
    }));

    vi.spyOn(Ball, 'find').mockImplementation((query) => ({
      sort: (s) => ({
        limit: (lim) => ({
          lean: async () => {
            const rows = allBalls.filter((b) => (!query.seq?.$gt || b.seq > query.seq.$gt));
            rows.sort((a, b) => (s.seq === -1 ? b.seq - a.seq : a.seq - b.seq));
            return rows.slice(0, lim);
          },
        }),
      }),
    }));

    const hub = new CricketWsHub();
    const srv = http.createServer((_req, res) => { res.writeHead(200); res.end('ok'); });
    hub.attach(srv, { path: '/ws' });
    await new Promise((r) => srv.listen(0, r));
    const port = srv.address().port;

    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);
    const msgs = await new Promise((resolve, reject) => {
      const list = [];
      ws.on('message', (raw) => {
        const m = JSON.parse(String(raw));
        list.push(m);
        if (m.type === 'sync_complete') resolve(list);
      });
      ws.on('error', reject);
    });
    ws.close();
    await hub.close();
    await new Promise((r) => srv.close(r));

    const ballSeqs = msgs.filter((m) => m.type === 'ball').map((m) => m.seq);
    expect(ballSeqs).toHaveLength(1000);
    expect(ballSeqs[0]).toBe(51); // latest 1,000, NOT oldest 1..1000!
    expect(ballSeqs[999]).toBe(1050);
    expect(msgs.find((m) => m.type === 'sync_complete').highWaterMark).toBe(1050);
  });

  it('refuses unknown named player stats in Ask the Match without invoking AI or fabricating numbers', async () => {
    let state = createDemoMatchDoc({ matchId: 'demo', maxOvers: 20 });
    const r = applyDelivery(state, normalizeForcedOutcome('four'), 1);
    state = r.nextMatch;

    vi.spyOn(Match, 'findOne').mockReturnValue({ lean: async () => state });
    vi.spyOn(Ball, 'find').mockReturnValue({ sort: () => ({ lean: async () => [r.ballPayload] }) });
    const aiSpy = vi.fn();
    setAiClientFactory(() => ({ interactions: { create: aiSpy } }));

    const app = createApp();
    const res = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'How many runs did Sachin Tendulkar score?' });

    expect(res.status).toBe(200);
    expect(res.body.supported).toBe(false);
    expect(res.body.refused).toBe(true);
    expect(res.body.answer).toMatch(/Sachin Tendulkar/i);
    expect(aiSpy).not.toHaveBeenCalled();
  });

  it('rate-limits brute-force login attempts with HTTP 429', async () => {
    vi.spyOn(User, 'findOne').mockReturnValue({ select: async () => null });
    const app = createApp();

    for (let i = 0; i < 30; i += 1) {
      const r = await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrong' });
      expect(r.status).toBe(401);
    }
    const blocked = await request(app).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrong' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('AUTH_RATE_LIMITED');
  });
});
