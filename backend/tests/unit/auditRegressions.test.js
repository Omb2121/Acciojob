import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { Match } from '../../src/models/Match.js';
import { Ball } from '../../src/models/Ball.js';
import { computeMatchFacts } from '../../src/services/askMatchService.js';
import { applyDelivery, createDemoMatchDoc, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';

describe('Repository Audit Regression Tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Ask the Match isolates current cycle/round balls and ignores previous demo rounds', async () => {
    // Round 1 had 20 runs from prior balls (should be IGNORED in Round 2!)
    const round1Ball = {
      seq: 1,
      matchId: 'demo',
      seasonRound: 1,
      cycle: 1,
      innings: 1,
      overNumber: 1,
      overDisplay: '0.1',
      eventType: 'six',
      totalRuns: 6,
      batRuns: 6,
      extraType: 'none',
      extraRuns: 0,
      isLegal: true,
      isWicket: false,
      summaryText: 'Old round six',
    };

    let round2Match = createDemoMatchDoc({ matchId: 'demo', seasonRound: 2, maxOvers: 20 });
    const r2b1 = applyDelivery(round2Match, normalizeForcedOutcome('four'), 2);
    round2Match = r2b1.nextMatch;

    vi.spyOn(Match, 'findOne').mockReturnValue({ lean: async () => round2Match });
    vi.spyOn(Ball, 'find').mockReturnValue({
      sort: () => ({ lean: async () => [round1Ball, r2b1.ballPayload] }),
    });

    const facts = await computeMatchFacts('demo');
    expect(facts.runs).toBe(4); // NOT 10!
    expect(facts.legalBalls).toBe(1); // NOT 2!
    expect(facts.sixes).toBe(0);
    expect(facts.fours).toBe(1);
    expect(facts.totalBallsRecorded).toBe(2); // total DB rows, filtered correctly for active cycle!
  });

  it('does not swap strike or rotate bowler on the final ball of a completed innings', () => {
    let state = createDemoMatchDoc({ matchId: 'final-ball-test', maxOvers: 1 });
    for (let i = 1; i <= 5; i += 1) {
      state = applyDelivery(state, normalizeForcedOutcome('dot'), i).nextMatch;
    }
    const bowlerBefore6 = state.innings[0].currentBowler;
    const strikerBefore6 = state.innings[0].striker;
    const final = applyDelivery(state, normalizeForcedOutcome('dot'), 6);
    expect(final.inningsCompleted).toBe(true);
    expect(final.nextMatch.innings[0].currentBowler).toBe(bowlerBefore6);
    expect(final.nextMatch.innings[0].striker).toBe(strikerBefore6);
  });

  it('returns 403 (not 500) on blocked CORS origins in production and reports dbConnected on /api/health', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    process.env.CORS_ORIGIN = 'https://allowed.krikbuzz.live';
    const app = createApp();

    const blocked = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);

    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'https://allowed.krikbuzz.live');
    expect(allowed.status).toBe(200);
    expect(typeof allowed.body.dbConnected).toBe('boolean');

    process.env.NODE_ENV = prevEnv;
  });
});
