import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { Match } from '../../src/models/Match.js';
import { User } from '../../src/models/User.js';
import { Prediction } from '../../src/models/Prediction.js';
import { ChatMessage } from '../../src/models/ChatMessage.js';
import { createDemoMatchDoc, applyDelivery, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';
import { settlePredictionsForOver, isOverLocked } from '../../src/services/predictionService.js';
import { chatRateLimiter } from '../../src/services/rateLimiter.js';
import { wsHub } from '../../src/services/wsHub.js';

describe('Prompt 4: Predictions, Leaderboard & Fan Chat (Supertest)', () => {
  let app;
  let matchState;
  let users = new Map();
  let predictions = [];
  let chats = [];
  let broadcastSpy;
  let fanToken;
  let fan2Token;

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'prompt4-test-secret-minimum-32-chars!!';
    process.env.GEMINI_API_KEY = '';

    users.set('u1', {
      _id: 'u1',
      username: 'Alice',
      email: 'alice@test.com',
      role: 'fan',
      points: 0,
      predictionsCount: 0,
      exactHits: 0,
      adjacentHits: 0,
      favoriteTeam: 'IND',
      createdAt: new Date(1000),
    });
    users.set('u2', {
      _id: 'u2',
      username: 'Bob',
      email: 'bob@test.com',
      role: 'fan',
      points: 0,
      predictionsCount: 0,
      exactHits: 0,
      adjacentHits: 0,
      favoriteTeam: 'AUS',
      createdAt: new Date(2000),
    });

    fanToken = jwt.sign({ sub: 'u1', role: 'fan' }, process.env.JWT_SECRET);
    fan2Token = jwt.sign({ sub: 'u2', role: 'fan' }, process.env.JWT_SECRET);

    vi.spyOn(User, 'findById').mockImplementation(async (id) => users.get(String(id)) || null);
    vi.spyOn(User, 'findByIdAndUpdate').mockImplementation(async (id, update) => {
      const u = users.get(String(id));
      if (!u) return null;
      if (update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          u[k] = (u[k] || 0) + v;
        }
      }
      return u;
    });
    vi.spyOn(User, 'find').mockImplementation(() => ({
      sort: () => ({
        limit: (lim) => ({
          lean: async () =>
            Array.from(users.values())
              .sort((a, b) => b.points - a.points || b.exactHits - a.exactHits || a.createdAt - b.createdAt)
              .slice(0, lim),
        }),
      }),
    }));

    vi.spyOn(Match, 'findOne').mockImplementation(() => ({
      lean: async () => matchState,
    }));

    vi.spyOn(Prediction, 'findOne').mockImplementation((query) => ({
      lean: async () =>
        predictions.find(
          (p) =>
            p.matchId === query.matchId &&
            String(p.userId) === String(query.userId) &&
            p.innings === query.innings &&
            p.overNumber === query.overNumber
        ) || null,
    }));

    vi.spyOn(Prediction, 'find').mockImplementation((query) => ({
      lean: async () =>
        predictions.filter(
          (p) =>
            p.matchId === query.matchId &&
            p.innings === query.innings &&
            p.overNumber === query.overNumber &&
            p.status === query.status
        ),
    }));

    vi.spyOn(Prediction, 'create').mockImplementation(async (doc) => {
      const dup = predictions.find(
        (p) =>
          p.matchId === doc.matchId &&
          String(p.userId) === String(doc.userId) &&
          p.innings === doc.innings &&
          p.overNumber === doc.overNumber
      );
      if (dup) {
        const err = new Error('E11000 duplicate key error');
        err.code = 11000;
        throw err;
      }
      const saved = { ...doc, _id: `p${predictions.length + 1}`, createdAt: new Date() };
      predictions.push(saved);
      return saved;
    });

    vi.spyOn(Prediction, 'findOneAndUpdate').mockImplementation((filter, update) => ({
      lean: async () => {
        const idx = predictions.findIndex((p) => p._id === filter._id && p.status === filter.status);
        if (idx === -1) return null;
        predictions[idx] = { ...predictions[idx], ...update.$set };
        return predictions[idx];
      },
    }));

    vi.spyOn(ChatMessage, 'create').mockImplementation(async (doc) => {
      const saved = { ...doc, _id: `c${chats.length + 1}`, createdAt: new Date() };
      chats.push(saved);
      return saved;
    });

    vi.spyOn(ChatMessage, 'find').mockImplementation((query) => ({
      sort: () => ({
        limit: (lim) => ({
          lean: async () => chats.filter((c) => c.matchId === query.matchId).slice(-lim).reverse(),
        }),
      }),
    }));

    broadcastSpy = vi.spyOn(wsHub, 'broadcastEvent').mockImplementation(() => 1);

    app = createApp();
  });

  beforeEach(() => {
    matchState = createDemoMatchDoc({ matchId: 'demo', maxOvers: 20 });
    predictions = [];
    chats = [];
    chatRateLimiter.reset();
    broadcastSpy.mockClear();
    users.get('u1').points = 0;
    users.get('u1').predictionsCount = 0;
    users.get('u1').exactHits = 0;
    users.get('u1').adjacentHits = 0;
    users.get('u2').points = 0;
    users.get('u2').predictionsCount = 0;
    users.get('u2').exactHits = 0;
    users.get('u2').adjacentHits = 0;
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('accepts { innings, over, bucket } and rejects invalid buckets (400)', async () => {
    const ok = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(ok.status).toBe(201);
    expect(ok.body.prediction.over).toBe(1);
    expect(ok.body.prediction.bucket).toBe('6-10');

    const bad = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '100+' });
    expect(bad.status).toBe(400);
  });

  it('prevents duplicate predictions including concurrent 11000 races without double-counting', async () => {
    const r1 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(r1.status).toBe(201);

    // Second request hits explicit check -> 409 DUPLICATE_PREDICTION
    const r2 = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(r2.status).toBe(409);
    expect(r2.body.code).toBe('DUPLICATE_PREDICTION');
    expect(users.get('u1').predictionsCount).toBe(1);

    // Simulate concurrent race bypassing findOne and triggering Mongo unique index 11000
    const origFindOne = Prediction.findOne.getMockImplementation();
    Prediction.findOne.mockImplementationOnce(() => ({ lean: async () => null }));
    const raceRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    Prediction.findOne.mockImplementation(origFindOne);
    expect(raceRes.status).toBe(409);
    expect(raceRes.body.code).toBe('DUPLICATE_PREDICTION');
    expect(users.get('u1').predictionsCount).toBe(1);
  });

  it('locks predictions at the very first delivery even when it is an illegal wide ball', async () => {
    expect(isOverLocked(matchState, 1, 1)).toBe(false);

    // Bowl a wide on ball 1 (legalBalls is STILL 0, but over 1 has started!)
    matchState = applyDelivery(matchState, normalizeForcedOutcome('wide'), 1).nextMatch;
    expect(matchState.innings[0].legalBalls).toBe(0);
    expect(isOverLocked(matchState, 1, 1)).toBe(true);
    expect(isOverLocked(matchState, 1, 2)).toBe(false);

    const lockedRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(lockedRes.status).toBe(409);
    expect(lockedRes.body.code).toBe('OVER_LOCKED');

    const nextOpen = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '11+' });
    expect(nextOpen.status).toBe(201);
  });

  it('scores completed overs (10 exact, 3 adjacent, 0 miss), stays idempotent, and serves GET /api/leaderboard', async () => {
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' }); // exact for 8 runs -> +10
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 1, bucket: '11+' }); // adjacent for 8 runs -> +3

    await settlePredictionsForOver({ matchId: 'demo', innings: 1, overNumber: 1, actualRuns: 8 });
    // Calling again must NOT double-award points
    await settlePredictionsForOver({ matchId: 'demo', innings: 1, overNumber: 1, actualRuns: 8 });

    const lb = await request(app).get('/api/leaderboard');
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard[0].username).toBe('Alice');
    expect(lb.body.leaderboard[0].points).toBe(10);
    expect(lb.body.leaderboard[1].username).toBe('Bob');
    expect(lb.body.leaderboard[1].points).toBe(3);
  });

  it('blocks abusive chat with HTTP 422 before storage/broadcast, enforces 5/10s rate limit, and broadcasts approved msgs', async () => {
    const unauth = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello' });
    expect(unauth.status).toBe(401);

    const abusive = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You are a fucking loser kill yourself' });
    expect(abusive.status).toBe(422);
    expect(abusive.body.code).toBe('MODERATION_BLOCKED');
    expect(chats).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();

    // Send 5 approved messages (4 remaining since abusive hit rate limit window first — use Bob!)
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fan2Token}`)
        .send({ text: `Go team! Shot #${i}` });
      expect(ok.status).toBe(201);
    }
    expect(chats).toHaveLength(5);
    expect(broadcastSpy).toHaveBeenCalledTimes(5);
    expect(broadcastSpy.mock.calls[0][1].type).toBe('chat');

    // 6th message within 10s -> 429
    const limited = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'Too fast!' });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');

    // Chat history returns persisted messages
    const history = await request(app).get('/api/matches/demo/chat');
    expect(history.status).toBe(200);
    expect(history.body.messages).toHaveLength(5);
  });
});
