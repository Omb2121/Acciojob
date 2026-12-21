import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { connectDB, disconnectDB } from '../../src/config/db.js';
import { createApp } from '../../src/app.js';
import { seedInitialState } from '../../src/seed.js';
import { syncGlobalSequence, nextGlobalSeq } from '../../src/services/sequenceService.js';
import { chatRateLimiter } from '../../src/services/rateLimiter.js';
import { Ball } from '../../src/models/Ball.js';
import { Match } from '../../src/models/Match.js';

describe('Krikbuzz Live API integration', () => {
  let app;
  let adminToken;
  let fanToken;
  let fanUser;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
    process.env.ADMIN_EMAIL = 'admin@test.krikbuzz.live';
    process.env.ADMIN_PASSWORD = 'AdminPassword!123';
    process.env.GEMINI_API_KEY = '';

    const externalUri = process.env.TEST_MONGODB_URI || '';
    await connectDB(externalUri ? { uri: externalUri } : { useInMemory: true });
    await seedInitialState();
    app = createApp();
  });

  afterAll(async () => {
    await disconnectDB();
  });

  it('prevents public signup from self-assigning admin role', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        username: 'SneakyFan',
        email: 'fan@test.krikbuzz.live',
        password: 'Password123!',
        role: 'admin', // attempted privilege escalation
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('fan');
    expect(res.body.token).toBeTruthy();
    fanToken = res.body.token;
    fanUser = res.body.user;
  });

  it('logs in seeded admin account', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'admin@test.krikbuzz.live',
        password: 'AdminPassword!123',
      });

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
    adminToken = res.body.token;
  });

  it('enforces admin-only RBAC on POST /api/matches/:id/simulate', async () => {
    const unauth = await request(app).post('/api/matches/demo/simulate').send({ count: 1 });
    expect(unauth.status).toBe(401);

    const fanAttempt = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ count: 1 });
    expect(fanAttempt.status).toBe(403);
  });

  it('handles predictions: one per over, locks on over start, settles exact=10 on over completion', async () => {
    // Before any ball is bowled, over 1 is open
    const predRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ overNumber: 1, innings: 1, bucket: '6-10' });

    expect(predRes.status).toBe(201);
    expect(predRes.body.prediction.bucket).toBe('6-10');

    // Duplicate prediction for same over is rejected with 409
    const dupRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ overNumber: 1, innings: 1, bucket: '0-5' });
    expect(dupRes.status).toBe(409);

    // Admin simulates 1st ball of over 1 (four = 4 runs)
    const sim1 = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 1, event: 'four', skipAi: true });
    expect(sim1.status).toBe(201);
    expect(sim1.body.ball.seq).toBe(1);

    // Another user tries to predict over 1 AFTER it started -> locked (409)
    const lateUser = await request(app).post('/api/auth/signup').send({
      username: 'LateFan',
      email: 'late@test.krikbuzz.live',
      password: 'Password123!',
    });
    const latePred = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${lateUser.body.token}`)
      .send({ overNumber: 1, innings: 1, bucket: '6-10' });
    expect(latePred.status).toBe(409);
    expect(latePred.body.code).toBe('OVER_LOCKED');

    // Finish over 1 with 1 four (total 8 runs -> bucket 6-10 -> EXACT 10 pts!) + 4 dots
    await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 1, event: 'four', skipAi: true });
    await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 4, event: 'dot', forceAll: true, skipAi: true });

    const myPreds = await request(app)
      .get('/api/matches/demo/predictions/me')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(myPreds.status).toBe(200);
    expect(myPreds.body.predictions[0].status).toBe('settled');
    expect(myPreds.body.predictions[0].actualRuns).toBe(8);
    expect(myPreds.body.predictions[0].pointsAwarded).toBe(10);

    const lb = await request(app).get('/api/leaderboard');
    expect(lb.status).toBe(200);
    expect(lb.body.leaderboard[0].username).toBe(fanUser.username);
    expect(lb.body.leaderboard[0].points).toBe(10);
  });

  it('blocks abusive chat with HTTP 422 and enforces 5 msgs / 10s rate limit', async () => {
    chatRateLimiter.reset();

    // Abusive message -> 422
    const bad = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You are a fucking idiot go kill yourself' });
    expect(bad.status).toBe(422);
    expect(bad.body.code).toBe('MODERATION_BLOCKED');

    // Fresh user sends 5 valid messages, 6th gets 429
    const chatFan = await request(app).post('/api/auth/signup').send({
      username: 'ChattyFan',
      email: 'chatty@test.krikbuzz.live',
      password: 'Password123!',
    });
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${chatFan.body.token}`)
        .send({ text: `Great shot number ${i}!` });
      expect(ok.status).toBe(201);
    }
    const limited = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${chatFan.body.token}`)
      .send({ text: 'One message too fast!' });
    expect(limited.status).toBe(429);
  });

  it('grounds Ask the Match in MongoDB facts and refuses unsupported questions', async () => {
    const supported = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the current score and run rate?' });
    expect(supported.status).toBe(200);
    expect(supported.body.supported).toBe(true);
    expect(supported.body.refused).toBe(false);
    expect(supported.body.facts.score).toBe('8/0');
    expect(supported.body.facts.overs).toBe('1.0');

    const unsupported = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather forecast tomorrow and Virat Kohli net worth?' });
    expect(unsupported.status).toBe(200);
    expect(unsupported.body.supported).toBe(false);
    expect(unsupported.body.refused).toBe(true);
  });

  it('runs 1,000 What-If simulations without mutating the real match in MongoDB', async () => {
    const beforeMatch = await Match.findOne({ matchId: 'demo' }).lean();
    const beforeBallsCount = await Ball.countDocuments({ matchId: 'demo' });

    const res = await request(app)
      .post('/api/matches/demo/what-if')
      .send({ label: 'Powerplay Blast', iterations: 1000, aggressiveness: 1.4, boundaryBoost: 1.3 });
    expect(res.status).toBe(200);
    expect(res.body.parameters.iterations).toBe(1000);
    expect(res.body.immutableProof.persisted).toBe(false);
    expect(res.body.aiExplanation).toBeTruthy();

    const afterMatch = await Match.findOne({ matchId: 'demo' }).lean();
    const afterBallsCount = await Ball.countDocuments({ matchId: 'demo' });
    expect(afterMatch.innings[0].runs).toBe(beforeMatch.innings[0].runs);
    expect(afterMatch.lastSeq).toBe(beforeMatch.lastSeq);
    expect(afterBallsCount).toBe(beforeBallsCount);
  });

  it('preserves globally increasing seq across simulated restart / counter sync', async () => {
    const maxBefore = (await Ball.findOne().sort({ seq: -1 }).lean()).seq;
    // Re-sync counter as startup does after a restart
    const synced = await syncGlobalSequence();
    expect(synced).toBeGreaterThanOrEqual(maxBefore);

    const next = await nextGlobalSeq();
    expect(next).toBe(synced + 1);
  });
});
