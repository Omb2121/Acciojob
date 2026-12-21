import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { Match } from '../../src/models/Match.js';
import { User } from '../../src/models/User.js';
import { Prediction } from '../../src/models/Prediction.js';
import { ChatMessage } from '../../src/models/ChatMessage.js';
import { createDemoMatchDoc, applyDelivery, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';
import { settlePredictionsForOver } from '../../src/services/predictionService.js';
import { chatRateLimiter } from '../../src/services/rateLimiter.js';
import { wsHub } from '../../src/services/wsHub.js';

describe('Concurrency Stress: Predictions, Scoring, Leaderboard & Fan Chat', () => {
  let app;
  let matchState;
  const users = new Map();
  let predictions = [];
  let chats = [];
  let broadcastSpy;
  const tokens = {};

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'concurrency-test-secret-minimum-32-chars!';
    process.env.GEMINI_API_KEY = '';

    const seedUsers = [
      { _id: 'c1', username: 'Priya', points: 0, predictionsCount: 0, exactHits: 0, adjacentHits: 0, createdAt: new Date(1000) },
      { _id: 'c2', username: 'Kabir', points: 0, predictionsCount: 0, exactHits: 0, adjacentHits: 0, createdAt: new Date(2000) },
      { _id: 'c3', username: 'Meera', points: 0, predictionsCount: 0, exactHits: 0, adjacentHits: 0, createdAt: new Date(3000) },
      { _id: 'c4', username: 'Dev', points: 0, predictionsCount: 0, exactHits: 0, adjacentHits: 0, createdAt: new Date(4000) },
    ];
    for (const u of seedUsers) {
      users.set(u._id, { ...u, email: `${u.username.toLowerCase()}@test.com`, role: 'fan', favoriteTeam: 'IND' });
      tokens[u._id] = jwt.sign({ sub: u._id, role: 'fan' }, process.env.JWT_SECRET);
    }

    vi.spyOn(User, 'findById').mockImplementation(async (id) => users.get(String(id)) || null);
    vi.spyOn(User, 'findByIdAndUpdate').mockImplementation(async (id, update) => {
      const u = users.get(String(id));
      if (u && update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) u[k] = (u[k] || 0) + v;
      }
      return u || null;
    });
    vi.spyOn(User, 'find').mockImplementation(() => ({
      sort: () => ({
        limit: (lim) => ({
          lean: async () =>
            Array.from(users.values())
              .sort((a, b) => b.points - a.points || b.exactHits - a.exactHits || b.adjacentHits - a.adjacentHits || a.createdAt - b.createdAt)
              .slice(0, lim),
        }),
      }),
    }));

    vi.spyOn(Match, 'findOne').mockImplementation(() => ({
      lean: async () => matchState,
    }));

    // Simulate MongoDB unique compound index { matchId, cycle, userId, innings, overNumber }
    vi.spyOn(Prediction, 'findOne').mockImplementation((q) => ({
      lean: async () => {
        // Yield a microtask so concurrent requests actually race past findOne into create()!
        await Promise.resolve();
        return (
          predictions.find(
            (p) =>
              p.matchId === q.matchId &&
              p.cycle === q.cycle &&
              String(p.userId) === String(q.userId) &&
              p.innings === q.innings &&
              p.overNumber === q.overNumber
          ) || null
        );
      },
    }));
    vi.spyOn(Prediction, 'create').mockImplementation(async (doc) => {
      const dup = predictions.find(
        (p) =>
          p.matchId === doc.matchId &&
          p.cycle === doc.cycle &&
          String(p.userId) === String(doc.userId) &&
          p.innings === doc.innings &&
          p.overNumber === doc.overNumber
      );
      if (dup) {
        const err = new Error('E11000 duplicate key error collection: predictions');
        err.code = 11000;
        throw err;
      }
      const saved = { ...doc, _id: `pred_${predictions.length + 1}`, createdAt: new Date() };
      predictions.push(saved);
      return saved;
    });
    vi.spyOn(Prediction, 'find').mockImplementation((q) => ({
      lean: async () =>
        predictions.filter(
          (p) =>
            p.matchId === q.matchId &&
            (q.cycle === undefined || p.cycle === q.cycle) &&
            p.innings === q.innings &&
            p.overNumber === q.overNumber &&
            p.status === q.status
        ),
    }));
    vi.spyOn(Prediction, 'findOneAndUpdate').mockImplementation((filter, update) => ({
      lean: async () => {
        // Atomic conditional update matching { _id, status: 'pending' }
        const idx = predictions.findIndex((p) => p._id === filter._id && p.status === filter.status);
        if (idx === -1) return null;
        predictions[idx] = { ...predictions[idx], ...update.$set };
        return predictions[idx];
      },
    }));

    vi.spyOn(ChatMessage, 'create').mockImplementation(async (doc) => {
      const saved = { ...doc, _id: `chat_${chats.length + 1}`, createdAt: new Date() };
      chats.push(saved);
      return saved;
    });
    vi.spyOn(ChatMessage, 'find').mockImplementation((q) => ({
      sort: () => ({
        limit: (lim) => ({
          lean: async () => chats.filter((c) => c.matchId === q.matchId).slice(-lim).reverse(),
        }),
      }),
    }));

    broadcastSpy = vi.spyOn(wsHub, 'broadcastEvent').mockImplementation(() => 1);
    app = createApp();
  });

  beforeEach(() => {
    matchState = createDemoMatchDoc({ matchId: 'demo', seasonRound: 1, maxOvers: 20 });
    predictions = [];
    chats = [];
    chatRateLimiter.reset();
    broadcastSpy.mockClear();
    for (const u of users.values()) {
      u.points = 0;
      u.predictionsCount = 0;
      u.exactHits = 0;
      u.adjacentHits = 0;
    }
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('has unique compound index on Prediction schema including cycle', () => {
    const indexes = Prediction.schema.indexes();
    const hasUnique = indexes.some(
      ([spec, opts]) =>
        opts?.unique === true &&
        spec.matchId === 1 &&
        spec.cycle === 1 &&
        spec.userId === 1 &&
        spec.innings === 1 &&
        spec.overNumber === 1
    );
    expect(hasUnique).toBe(true);
  });

  it('allows exactly 1 of 10 simultaneous duplicate predictions for the same user & over', async () => {
    const burst = Array.from({ length: 10 }, () =>
      request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${tokens.c1}`)
        .send({ innings: 1, over: 1, bucket: '6-10' })
    );
    const results = await Promise.all(burst);
    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409 && r.body.code === 'DUPLICATE_PREDICTION');

    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(9);
    expect(predictions).toHaveLength(1);
    expect(users.get('c1').predictionsCount).toBe(1);
  });

  it('allows fresh predictions after demo rollover to Round 2 (cycle isolation)', async () => {
    const r1 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${tokens.c1}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(r1.status).toBe(201);

    // Rollover demo match to Round 2
    matchState = createDemoMatchDoc({ matchId: 'demo', seasonRound: 2, maxOvers: 20 });
    const r2 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${tokens.c1}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(r2.status).toBe(201);
    expect(predictions).toHaveLength(2);
  });

  it('settles concurrent over scoring calls atomically (exact=10, adjacent=3, miss=0) with accurate leaderboard tie-breaking', async () => {
    // Actual over 1 runs = 13 -> bucket "11+"
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${tokens.c1}`).send({ innings: 1, over: 1, bucket: '11+' }); // exact -> 10
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${tokens.c2}`).send({ innings: 1, over: 1, bucket: '6-10' }); // adj -> 3
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${tokens.c3}`).send({ innings: 1, over: 1, bucket: '0-5' }); // miss -> 0
    await request(app).post('/api/matches/demo/predictions').set('Authorization', `Bearer ${tokens.c4}`).send({ innings: 1, over: 1, bucket: '11+' }); // exact -> 10

    // Fire 3 concurrent settlement passes for the exact same over!
    await Promise.all([
      settlePredictionsForOver({ matchId: 'demo', innings: 1, overNumber: 1, actualRuns: 13, cycle: 1 }),
      settlePredictionsForOver({ matchId: 'demo', innings: 1, overNumber: 1, actualRuns: 13, cycle: 1 }),
      settlePredictionsForOver({ matchId: 'demo', innings: 1, overNumber: 1, actualRuns: 13, cycle: 1 }),
    ]);

    const lb = await request(app).get('/api/leaderboard');
    expect(lb.status).toBe(200);
    // Priya & Dev tied at 10 (1 exact); Priya createdAt < Dev createdAt -> Priya ranks #1
    expect(lb.body.leaderboard.map((r) => [r.username, r.points])).toEqual([
      ['Priya', 10],
      ['Dev', 10],
      ['Kabir', 3],
      ['Meera', 0],
    ]);
  });

  it('locks predictions immediately after the first delivery (even a no-ball)', async () => {
    matchState = applyDelivery(matchState, normalizeForcedOutcome('noball'), 1).nextMatch;
    const res = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${tokens.c1}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('OVER_LOCKED');
  });

  it('enforces 5 msgs / 10s under a simultaneous 10-message burst and blocks abuse with HTTP 422', async () => {
    const burst = Array.from({ length: 10 }, (_, i) =>
      request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${tokens.c2}`)
        .send({ text: `Burst cheer #${i + 1}` })
    );
    const results = await Promise.all(burst);
    const allowed = results.filter((r) => r.status === 201);
    const limited = results.filter((r) => r.status === 429 && r.body.code === 'RATE_LIMITED');

    expect(allowed).toHaveLength(5);
    expect(limited).toHaveLength(5);
    expect(chats).toHaveLength(5);
    expect(broadcastSpy).toHaveBeenCalledTimes(5);

    // Separate user posts abusive + clean concurrently
    const [abuseRes, cleanRes] = await Promise.all([
      request(app).post('/api/matches/demo/chat').set('Authorization', `Bearer ${tokens.c3}`).send({ text: 'shut up asshole go die' }),
      request(app).post('/api/matches/demo/chat').set('Authorization', `Bearer ${tokens.c4}`).send({ text: 'What a cover drive!' }),
    ]);
    expect(abuseRes.status).toBe(422);
    expect(abuseRes.body.code).toBe('MODERATION_BLOCKED');
    expect(cleanRes.status).toBe(201);
    expect(chats).toHaveLength(6); // abusive message NEVER persisted
    expect(broadcastSpy).toHaveBeenCalledTimes(6); // abusive message NEVER broadcast
  });
});
