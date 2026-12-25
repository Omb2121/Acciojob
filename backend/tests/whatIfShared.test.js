import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { Ball } from '../src/models/Ball.js';
import { ensureDemoMatchExists, recordSimulatedBall } from '../src/services/ballService.js';
import { WHAT_IF_SIMULATION_VERSION } from '../src/services/whatIfService.js';
import { setAiClientFactory, resetAiClientFactory } from '../src/services/aiService.js';

describe('Shareable What-If Simulation (reproducibility, versioning, validation)', () => {
  let mongod;
  let app;
  let targetSeq;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'shared-whatif-test-secret-32chars!';
    setAiClientFactory(() => ({
      interactions: {
        create: async () => ({ output_text: 'Hypothetical deterministic test explanation.' }),
      },
    }));
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await ensureDemoMatchExists('demo');

    // Persist 5 real deliveries
    for (let i = 0; i < 5; i += 1) {
      const r = await recordSimulatedBall('demo', { forcedEvent: i === 2 ? 'dot' : 'single', skipAi: true });
      if (i === 2) targetSeq = r.ball.seq;
    }

    app = createApp();
  });

  afterAll(async () => {
    resetAiClientFactory();
    await mongoose.disconnect();
    await mongod?.stop();
  });

  it('reproduces identical results publicly without auth and ignores client-supplied fake totals', async () => {
    const ballsBefore = await Ball.countDocuments();
    const qs = `ballSeq=${targetSeq}&replacementEvent=six&seed=133742&simulations=1000&simulationVersion=${WHAT_IF_SIMULATION_VERSION}`;

    const r1 = await request(app).get(`/api/matches/demo/what-if/shared?${qs}`);
    const r2 = await request(app).get(
      `/api/matches/demo/what-if/shared?${qs}&hypotheticalMedian=9999&actualMedian=1`
    );

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.shared).toBe(true);
    expect(r1.body.simulationVersion).toBe(WHAT_IF_SIMULATION_VERSION);
    expect(r1.body.shareParams).toMatchObject({
      matchId: 'demo',
      ballSeq: targetSeq,
      replacementEvent: 'six',
      seed: 133742,
      simulations: 1000,
      simulationVersion: WHAT_IF_SIMULATION_VERSION,
    });

    // Exact deterministic match — tampered query values ignored completely
    expect(r1.body.baselineSummary).toEqual(r2.body.baselineSummary);
    expect(r1.body.hypotheticalSummary).toEqual(r2.body.hypotheticalSummary);
    expect(r1.body.deltaVsBaseline).toEqual(r2.body.deltaVsBaseline);
    expect(r1.body.hypotheticalSummary.median).not.toBe(9999);

    // Real match data stayed untouched
    const ballsAfter = await Ball.countDocuments();
    expect(ballsAfter).toBe(ballsBefore);
  });

  it('rejects unsupported simulationVersion with HTTP 400', async () => {
    const res = await request(app).get(
      `/api/matches/demo/what-if/shared?ballSeq=${targetSeq}&replacementEvent=four&seed=42&simulations=1000&simulationVersion=v99.0.0`
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/simulationVersion/i);
  });

  it('rejects invalid URL parameters with HTTP 400', async () => {
    const badEvent = await request(app).get(
      `/api/matches/demo/what-if/shared?ballSeq=${targetSeq}&replacementEvent=eight&seed=42`
    );
    expect(badEvent.status).toBe(400);

    const badSeq = await request(app).get(
      '/api/matches/demo/what-if/shared?ballSeq=-5&replacementEvent=six&seed=42'
    );
    expect(badSeq.status).toBe(400);

    const badSims = await request(app).get(
      `/api/matches/demo/what-if/shared?ballSeq=${targetSeq}&replacementEvent=six&seed=42&simulations=99999`
    );
    expect(badSims.status).toBe(400);
  });

  it('returns HTTP 404 for unknown match or missing delivery sequence', async () => {
    const unknownMatch = await request(app).get(
      '/api/matches/nonexistent-match/what-if/shared?ballSeq=1&replacementEvent=six&seed=42'
    );
    expect(unknownMatch.status).toBe(404);

    const missingSeq = await request(app).get(
      '/api/matches/demo/what-if/shared?ballSeq=99999&replacementEvent=six&seed=42'
    );
    expect(missingSeq.status).toBe(404);
  });
});
