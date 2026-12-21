import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';
import { Match } from '../../src/models/Match.js';
import { Ball } from '../../src/models/Ball.js';
import { Counter } from '../../src/models/Counter.js';
import { Prediction } from '../../src/models/Prediction.js';
import { ChatMessage } from '../../src/models/ChatMessage.js';
import { authRateLimiter, chatRateLimiter } from '../../src/services/rateLimiter.js';
import { wsHub } from '../../src/services/wsHub.js';
import { applyDelivery, createDemoMatchDoc, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';

describe('Complete Krikbuzz Live API Contract Matrix (All 10 Required Endpoints)', () => {
  let app;
  let seqCounter = 0;
  let matchesById = new Map();
  let ballsStore = [];
  let usersById = new Map();
  let predictionsStore = [];
  let chatStore = [];
  let userIdSeq = 1;
  let fanToken;
  let adminToken;

  function makeUserDoc(data) {
    const id = `507f1f77bcf86cd7994390${String(userIdSeq++).padStart(2, '0')}`;
    return {
      _id: id,
      id,
      username: data.username,
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash,
      role: data.role || 'fan',
      points: data.points || 0,
      predictionsCount: data.predictionsCount || 0,
      exactHits: data.exactHits || 0,
      adjacentHits: data.adjacentHits || 0,
      favoriteTeam: data.favoriteTeam || 'IND',
      createdAt: new Date(),
      toSafeJSON() {
        return {
          id: this._id,
          username: this.username,
          email: this.email,
          role: this.role,
          points: this.points,
          predictionsCount: this.predictionsCount,
          exactHits: this.exactHits,
          adjacentHits: this.adjacentHits,
          favoriteTeam: this.favoriteTeam,
          createdAt: this.createdAt,
        };
      },
    };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'contract-matrix-secret-at-least-32-chars';
    process.env.GEMINI_API_KEY = '';

    const adminHash = await bcrypt.hash('AdminMatrix!2026', 10);
    const admin = makeUserDoc({
      username: 'MatrixAdmin',
      email: 'admin@matrix.test',
      passwordHash: adminHash,
      role: 'admin',
    });
    usersById.set(admin._id, admin);

    vi.spyOn(User, 'findOne').mockImplementation((query) => {
      let found = null;
      for (const u of usersById.values()) {
        if (query.email && u.email === String(query.email).toLowerCase()) { found = u; break; }
        if (query.username?.$regex && query.username.$regex.test(u.username)) { found = u; break; }
      }
      const p = Promise.resolve(found);
      p.lean = async () => found;
      p.select = async () => found;
      return p;
    });
    vi.spyOn(User, 'findById').mockImplementation(async (id) => usersById.get(String(id)) || null);
    vi.spyOn(User, 'findByIdAndUpdate').mockImplementation(async (id, update) => {
      const u = usersById.get(String(id));
      if (u && update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) u[k] = (u[k] || 0) + v;
      }
      return u || null;
    });
    vi.spyOn(User, 'find').mockImplementation(() => ({
      sort: () => ({
        limit: (lim) => ({
          lean: async () =>
            Array.from(usersById.values())
              .sort((a, b) => b.points - a.points || b.exactHits - a.exactHits)
              .slice(0, lim),
        }),
      }),
    }));
    vi.spyOn(User, 'create').mockImplementation(async (data) => {
      const doc = makeUserDoc(data);
      usersById.set(doc._id, doc);
      return doc;
    });

    vi.spyOn(Counter, 'findOneAndUpdate').mockImplementation((_f, update) => ({
      lean: async () => {
        if (update.$inc?.value) seqCounter += update.$inc.value;
        return { _id: 'global_ball_seq', value: seqCounter };
      },
    }));

    vi.spyOn(Match, 'find').mockImplementation(() => ({
      sort: () => ({ lean: async () => Array.from(matchesById.values()) }),
    }));
    vi.spyOn(Match, 'findOne').mockImplementation((q) => ({
      lean: async () => matchesById.get(q.matchId) || null,
    }));
    vi.spyOn(Match, 'findOneAndUpdate').mockImplementation((q, update) => ({
      lean: async () => {
        const next = structuredClone(update.$set);
        matchesById.set(q.matchId, next);
        return next;
      },
    }));

    vi.spyOn(Ball, 'find').mockImplementation((q) => {
      const since = q?.seq?.$gt ?? 0;
      const filtered = ballsStore.filter((b) => b.matchId === q.matchId && (!since || b.seq > since));
      const chain = {
        sort: (sortObj) => {
          const sorted = filtered.slice().sort((a, b) => (sortObj.seq === -1 ? b.seq - a.seq : a.seq - b.seq));
          const afterSort = {
            limit: (lim) => ({ lean: async () => sorted.slice(0, lim) }),
            lean: async () => sorted,
          };
          return afterSort;
        },
      };
      return chain;
    });
    vi.spyOn(Ball, 'create').mockImplementation(async (doc) => {
      const saved = { ...doc, _id: `b${doc.seq}` };
      ballsStore.push(saved);
      return { toObject: () => saved };
    });
    vi.spyOn(Ball, 'updateOne').mockImplementation(async () => ({ acknowledged: true }));

    vi.spyOn(Prediction, 'findOne').mockImplementation((q) => ({
      lean: async () =>
        predictionsStore.find(
          (p) =>
            p.matchId === q.matchId &&
            p.cycle === q.cycle &&
            String(p.userId) === String(q.userId) &&
            p.innings === q.innings &&
            p.overNumber === q.overNumber
        ) || null,
    }));
    vi.spyOn(Prediction, 'find').mockImplementation((q) => ({
      lean: async () =>
        predictionsStore.filter(
          (p) =>
            p.matchId === q.matchId &&
            (q.cycle === undefined || p.cycle === q.cycle) &&
            p.innings === q.innings &&
            p.overNumber === q.overNumber &&
            p.status === q.status
        ),
    }));
    vi.spyOn(Prediction, 'create').mockImplementation(async (doc) => {
      const saved = { ...doc, _id: `p${predictionsStore.length + 1}`, createdAt: new Date() };
      predictionsStore.push(saved);
      return saved;
    });

    vi.spyOn(ChatMessage, 'create').mockImplementation(async (doc) => {
      const saved = { ...doc, _id: `c${chatStore.length + 1}`, createdAt: new Date() };
      chatStore.push(saved);
      return saved;
    });

    vi.spyOn(wsHub, 'broadcastBall').mockImplementation(() => 0);
    vi.spyOn(wsHub, 'broadcastEvent').mockImplementation(() => 0);

    app = createApp();

    // Seed demo match with 2 balls for initial checks
    let demo = createDemoMatchDoc({ matchId: 'demo', maxOvers: 20 });
    const b1 = applyDelivery(demo, normalizeForcedOutcome('four'), 1);
    const b2 = applyDelivery(b1.nextMatch, normalizeForcedOutcome('single'), 2);
    demo = b2.nextMatch;
    seqCounter = 2;
    matchesById.set('demo', demo);
    ballsStore = [b1.ballPayload, b2.ballPayload];
  });

  beforeEach(() => {
    authRateLimiter.reset();
    chatRateLimiter.reset();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('1. GET /api/health returns exact health structure', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: res.body.dbConnected ? 'ok' : 'degraded',
      service: 'krikbuzz-live-backend',
      dbConnected: expect.any(Boolean),
      dbMode: expect.any(String),
      aiConfigured: expect.any(Boolean),
      globalSeq: expect.any(Number),
      simulator: expect.any(Object),
      websocket: expect.any(Object),
    });
  });

  it('2. POST /api/auth/signup validates body, ignores role:"admin", and blocks duplicates', async () => {
    const invalid = await request(app).post('/api/auth/signup').send({ email: 'bad', password: '1' });
    expect(invalid.status).toBe(400);

    const ok = await request(app).post('/api/auth/signup').send({
      username: 'MatrixFan',
      email: 'fan@matrix.test',
      password: 'FanPassword!123',
      role: 'admin',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.token).toEqual(expect.any(String));
    expect(ok.body.user).toMatchObject({ username: 'MatrixFan', email: 'fan@matrix.test', role: 'fan' });
    expect(ok.body.user.passwordHash).toBeUndefined();
    fanToken = ok.body.token;

    const dup = await request(app).post('/api/auth/signup').send({
      username: 'Other',
      email: 'fan@matrix.test',
      password: 'FanPassword!123',
    });
    expect(dup.status).toBe(409);
  });

  it('3. POST /api/auth/login returns JWT for valid credentials and 401/400 otherwise', async () => {
    const bad = await request(app).post('/api/auth/login').send({ email: 'fan@matrix.test' });
    expect(bad.status).toBe(400);

    const wrong = await request(app).post('/api/auth/login').send({ email: 'fan@matrix.test', password: 'wrong' });
    expect(wrong.status).toBe(401);

    const adminRes = await request(app).post('/api/auth/login').send({ email: 'admin@matrix.test', password: 'AdminMatrix!2026' });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.user.role).toBe('admin');
    adminToken = adminRes.body.token;
  });

  it('4. GET /api/matches returns { matches: [...] } with live demo summary', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.matches)).toBe(true);
    expect(res.body.matches[0]).toMatchObject({
      matchId: 'demo',
      status: 'live',
      lastSeq: 2,
      activeInnings: expect.objectContaining({ runs: 5, wickets: 0, overs: '0.2' }),
    });
  });

  it('5. GET /api/matches/:id/balls?since= handles empty, 0, N, negative and NaN safely', async () => {
    const emptySince = await request(app).get('/api/matches/demo/balls?since=');
    expect(emptySince.status).toBe(200);
    expect(emptySince.body.balls.map((b) => b.seq)).toEqual([1, 2]);

    const after1 = await request(app).get('/api/matches/demo/balls?since=1');
    expect(after1.status).toBe(200);
    expect(after1.body.balls.map((b) => b.seq)).toEqual([2]);

    const clamped = await request(app).get('/api/matches/demo/balls?since=-5');
    expect(clamped.status).toBe(200);
    expect(clamped.body.balls.map((b) => b.seq)).toEqual([1, 2]);

    const nan = await request(app).get('/api/matches/demo/balls?since=abc');
    expect(nan.status).toBe(200);
    expect(nan.body.balls.map((b) => b.seq)).toEqual([1, 2]);
  });

  it('6. POST /api/matches/:id/predictions enforces auth, bucket validation, lock, and uniqueness', async () => {
    expect((await request(app).post('/api/matches/demo/predictions').send({ innings: 1, over: 2, bucket: '6-10' })).status).toBe(401);

    const badBucket = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '99+' });
    expect(badBucket.status).toBe(400);

    const unknownMatch = await request(app)
      .post('/api/matches/missing/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(unknownMatch.status).toBe(404);

    // Over 1 already started (0.2) -> 409 OVER_LOCKED
    const locked = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(locked.status).toBe(409);
    expect(locked.body.code).toBe('OVER_LOCKED');

    // Over 2 is open -> 201
    const ok = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(ok.status).toBe(201);
    expect(ok.body.prediction).toMatchObject({ matchId: 'demo', innings: 1, overNumber: 2, over: 2, bucket: '6-10', status: 'pending' });

    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '0-5' });
    expect(dup.status).toBe(409);
    expect(dup.body.code).toBe('DUPLICATE_PREDICTION');
  });

  it('7. GET /api/leaderboard returns exact ranked structure and scoring rules', async () => {
    const res = await request(app).get('/api/leaderboard');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.leaderboard)).toBe(true);
    expect(res.body.scoring).toEqual({ exact: 10, adjacent: 3, miss: 0, buckets: ['0-5', '6-10', '11+'] });
  });

  it('8. POST /api/matches/:id/chat enforces auth, validation, HTTP 422 moderation, and 5/10s rate limit', async () => {
    expect((await request(app).post('/api/matches/demo/chat').send({ text: 'hi' })).status).toBe(401);
    expect((await request(app).post('/api/matches/demo/chat').set('Authorization', `Bearer ${fanToken}`).send({ text: '' })).status).toBe(400);

    const abusive = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'you fucking idiot' });
    expect(abusive.status).toBe(422);
    expect(abusive.body.code).toBe('MODERATION_BLOCKED');

    chatRateLimiter.reset();
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Nice boundary #${i}` });
      expect(ok.status).toBe(201);
      expect(ok.body.message.text).toBe(`Nice boundary #${i}`);
    }
    const rl = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'One extra' });
    expect(rl.status).toBe(429);
    expect(rl.body.code).toBe('RATE_LIMITED');
  });

  it('9. POST /api/matches/:id/ask validates input, computes DB facts, and refuses unsupported questions', async () => {
    expect((await request(app).post('/api/matches/demo/ask').send({ question: 'a' })).status).toBe(400);

    const ok = await request(app).post('/api/matches/demo/ask').send({ question: 'What is the current score?' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({
      matchId: 'demo',
      supported: true,
      refused: false,
      answer: expect.any(String),
      facts: expect.objectContaining({ score: '5/0', overs: '0.2' }),
      evidence: expect.objectContaining({ totalBallsAnalyzed: 2 }),
      citations: expect.any(Array),
    });

    const refused = await request(app).post('/api/matches/demo/ask').send({ question: 'What is the weather tomorrow?' });
    expect(refused.status).toBe(200);
    expect(refused.body).toMatchObject({ supported: false, refused: true, facts: null, source: 'guardrail' });
  });

  it('10. POST /api/matches/:id/simulate is admin-only, validates input, and returns persisted ball & match', async () => {
    expect((await request(app).post('/api/matches/demo/simulate').send({ count: 1 })).status).toBe(401);
    expect((await request(app).post('/api/matches/demo/simulate').set('Authorization', `Bearer ${fanToken}`).send({ count: 1 })).status).toBe(403);

    const badCount = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 99 });
    expect(badCount.status).toBe(400);

    const unknown = await request(app)
      .post('/api/matches/does-not-exist/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 1, skipAi: true });
    expect(unknown.status).toBe(404);

    const ok = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 2, event: 'six', skipAi: true });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({
      matchId: 'demo',
      simulatedCount: 2,
      lastSeq: 4,
      balls: expect.any(Array),
      ball: expect.objectContaining({ seq: 4 }),
      match: expect.objectContaining({ matchId: 'demo', lastSeq: 4 }),
    });
  });

  it('11. Unknown routes and unsupported methods return clean 404 JSON', async () => {
    const unknown = await request(app).get('/api/does-not-exist');
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toMatch(/not found/i);

    const badMethod = await request(app).delete('/api/matches/demo/simulate');
    expect(badMethod.status).toBe(404);
    expect(badMethod.body.error).toMatch(/not found/i);
  });
});
