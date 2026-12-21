import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { Match } from '../../src/models/Match.js';
import { Ball } from '../../src/models/Ball.js';
import { Counter } from '../../src/models/Counter.js';
import { createDemoMatchDoc, applyDelivery, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';
import { DemoSimulator } from '../../src/services/simulatorService.js';
import { syncGlobalSequence } from '../../src/services/sequenceService.js';

describe('Prompt 2: Match API contracts, simulator guard & sequence continuity', () => {
  let app;
  let demoMatch;
  let ballsStore = [];

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    demoMatch = createDemoMatchDoc({ matchId: 'demo', maxOvers: 20 });
    const r1 = applyDelivery(demoMatch, normalizeForcedOutcome('four'), 1);
    const r2 = applyDelivery(r1.nextMatch, normalizeForcedOutcome('six'), 2);
    const r3 = applyDelivery(r2.nextMatch, normalizeForcedOutcome('wide'), 3);
    demoMatch = r3.nextMatch;
    ballsStore = [r1.ballPayload, r2.ballPayload, r3.ballPayload];

    vi.spyOn(Match, 'find').mockImplementation(() => ({
      sort: () => ({
        lean: async () => [demoMatch],
      }),
    }));

    vi.spyOn(Ball, 'find').mockImplementation((query) => {
      const since = query?.seq?.$gt ?? 0;
      const filtered = ballsStore.filter((b) => b.matchId === query.matchId && b.seq > since);
      return {
        sort: (sortObj) => ({
          limit: (lim) => ({
            lean: async () =>
              filtered
                .slice()
                .sort((a, b) => (sortObj.seq === -1 ? b.seq - a.seq : a.seq - b.seq))
                .slice(0, lim),
          }),
        }),
      };
    });

    app = createApp();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/matches returns demo match with live persisted state', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
    expect(res.body.matches[0].matchId).toBe('demo');
    expect(res.body.matches[0].activeInnings.runs).toBe(11);
    expect(res.body.matches[0].activeInnings.overs).toBe('0.2');
    expect(res.body.matches[0].lastSeq).toBe(3);
  });

  it('GET /api/matches/:id/balls?since=0 returns { balls: [...] } strictly ordered by seq', async () => {
    const allRes = await request(app).get('/api/matches/demo/balls?since=0');
    expect(allRes.status).toBe(200);
    expect(Array.isArray(allRes.body.balls)).toBe(true);
    expect(allRes.body.balls.map((b) => b.seq)).toEqual([1, 2, 3]);
    expect(allRes.body.balls[0]).toMatchObject({
      seq: 1,
      innings: 1,
      cycle: 1,
      over: 1,
      ball: 1,
      runs: 4,
      extras: 0,
      isLegal: true,
    });

    const sinceRes = await request(app).get('/api/matches/demo/balls?since=1');
    expect(sinceRes.status).toBe(200);
    expect(sinceRes.body.balls.map((b) => b.seq)).toEqual([2, 3]);
  });

  it('prevents duplicate simulator loops on repeated start() calls and cleans up timers on stop()', () => {
    const sim = new DemoSimulator();
    const s1 = sim.start({ matchId: 'demo', intervalMs: 2800, tickFn: async () => {} });
    const firstTimer = sim.timer;
    const s2 = sim.start({ matchId: 'demo', intervalMs: 1000, tickFn: async () => {} });

    expect(s1.running).toBe(true);
    expect(s2.running).toBe(true);
    expect(sim.timer).toBe(firstTimer); // exact same timer — no duplicate loop!
    expect(sim.intervalMs).toBeLessThanOrEqual(3000);

    const stopped = sim.stop();
    expect(stopped.running).toBe(false);
    expect(stopped.hasActiveTimer).toBe(false);
    expect(sim.bootTimer).toBeNull();
  });

  it('syncGlobalSequence preserves monotonic continuity after restart using max(seq)', async () => {
    let counterValue = 0;
    vi.spyOn(Ball, 'findOne').mockReturnValue({
      sort: () => ({
        lean: async () => ({ seq: 157 }),
      }),
    });
    vi.spyOn(Counter, 'findOneAndUpdate').mockImplementation((_filter, update) => ({
      lean: async () => {
        counterValue = Math.max(counterValue, update.$max.value);
        return { _id: 'global_ball_seq', value: counterValue };
      },
    }));

    const synced = await syncGlobalSequence();
    expect(synced).toBe(157);
  });
});
