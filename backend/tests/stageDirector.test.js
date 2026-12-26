import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Ball } from '../src/models/Ball.js';
import { StageDirectorEvent } from '../src/models/StageDirectorEvent.js';
import { signAuthToken } from '../src/middleware/auth.js';
import { ensureDemoMatchExists, recordSimulatedBall } from '../src/services/ballService.js';
import { releaseStaleStageDirectorLocks } from '../src/services/stageDirectorService.js';

describe('Admin Stage Director (RBAC, concurrency, persistence, scoring)', () => {
  let mongod;
  let app;
  let adminUser;
  let adminToken;
  let fanToken;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'stage-director-test-secret-32chars!';
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await StageDirectorEvent.init();
    await ensureDemoMatchExists('demo');

    adminUser = await User.create({
      username: 'DirectorAdmin',
      email: 'director.admin@example.com',
      passwordHash: 'hashed',
      role: 'admin',
    });
    const fanUser = await User.create({
      username: 'RegularFan',
      email: 'regular.fan@example.com',
      passwordHash: 'hashed',
      role: 'fan',
    });

    adminToken = signAuthToken(adminUser);
    fanToken = signAuthToken(fanUser);
    app = createApp();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });

  it('rejects unauthenticated (401) and fan role (403) requests', async () => {
    const noAuth = await request(app)
      .post('/api/admin/matches/demo/stage-director')
      .send({ event: 'six' });
    expect(noAuth.status).toBe(401);

    const asFan = await request(app)
      .post('/api/admin/matches/demo/stage-director')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ event: 'six' });
    expect(asFan.status).toBe(403);
  });

  it('rejects unsupported event types with HTTP 400', async () => {
    const bad = await request(app)
      .post('/api/admin/matches/demo/stage-director')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ event: 'eight' });
    expect(bad.status).toBe(400);
  });

  it('prevents concurrent conflicting triggers via unique partial index (one 202, one 409)', async () => {
    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/admin/matches/demo/stage-director')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ event: 'six' }),
      request(app)
        .post('/api/admin/matches/demo/stage-director')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ event: 'wicket' }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([202, 409]);

    const winner = r1.status === 202 ? r1.body : r2.body;
    expect(winner.active.status).toBe('queued');
    expect(winner.active.requestedBy.email).toBe('director.admin@example.com');

    // Clear queued override via real ball pipeline
    const res = await recordSimulatedBall('demo', { skipAi: true });
    expect(res.ball.eventType).toBe(winner.event.requestedEvent);
    const savedBall = await Ball.findOne({ seq: res.ball.seq }).lean();
    expect(savedBall).toBeTruthy();
    expect(savedBall.seq).toBe(res.ball.seq);
  });

  it('consumes FORCE SIX, FORCE FOUR, and FORCE WICKET exactly once with monotonic seq and full scoring', async () => {
    const before = await recordSimulatedBall('demo', { skipAi: true });
    let prevSeq = before.ball.seq;
    let prevRuns = before.match.activeInnings.runs;
    let prevWickets = before.match.activeInnings.wickets;

    for (const ev of ['six', 'four', 'wicket']) {
      const queueRes = await request(app)
        .post('/api/admin/matches/demo/stage-director')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ event: ev });
      expect(queueRes.status).toBe(202);
      expect(queueRes.body.event.status).toBe('queued');

      const delivered = await recordSimulatedBall('demo', { skipAi: true });
      expect(delivered.ball.eventType).toBe(ev);
      expect(delivered.ball.seq).toBe(prevSeq + 1);

      if (ev === 'six') {
        expect(delivered.match.activeInnings.runs).toBe(prevRuns + 6);
      } else if (ev === 'four') {
        expect(delivered.match.activeInnings.runs).toBe(prevRuns + 4);
      } else {
        expect(delivered.match.activeInnings.wickets).toBe(prevWickets + 1);
      }

      prevSeq = delivered.ball.seq;
      prevRuns = delivered.match.activeInnings.runs;
      prevWickets = delivered.match.activeInnings.wickets;

      const stateRes = await request(app)
        .get('/api/admin/matches/demo/stage-director')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(stateRes.status).toBe(200);
      expect(stateRes.body.active).toBeNull();
      expect(stateRes.body.history[0].status).toBe('completed');
      expect(stateRes.body.history[0].deliverySeq).toBe(prevSeq);
      expect(stateRes.body.history[0].requestedBy.username).toBe('DirectorAdmin');
    }
  });

  it('releases orphaned processing locks during restart recovery without clearing queued overrides', async () => {
    await StageDirectorEvent.create({
      matchId: 'demo',
      requestedEvent: 'four',
      status: 'processing',
      activeLock: true,
      requestedBy: {
        userId: adminUser._id.toString(),
        username: adminUser.username,
        email: adminUser.email,
      },
      processingStartedAt: new Date(Date.now() - 120_000),
    });

    const released = await releaseStaleStageDirectorLocks({ maxAgeMs: 0 });
    expect(released).toBe(1);

    // Queue succeeds immediately instead of staying wedged on HTTP 409
    const queueRes = await request(app)
      .post('/api/admin/matches/demo/stage-director')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ event: 'six' });
    expect(queueRes.status).toBe(202);
    expect(queueRes.body.active.status).toBe('queued');

    // Clean up via real delivery pipeline
    const delivered = await recordSimulatedBall('demo', { skipAi: true });
    expect(delivered.ball.eventType).toBe('six');
  });
});
