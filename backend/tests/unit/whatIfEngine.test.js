import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { Match } from '../../src/models/Match.js';
import { Ball } from '../../src/models/Ball.js';
import { wsHub } from '../../src/services/wsHub.js';
import { setAiClientFactory, resetAiClientFactory } from '../../src/services/aiService.js';
import { createDemoMatchDoc, applyDelivery, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';
import {
  reconstructStateBeforeBall,
  runBallForkWhatIf,
  runWhatIfSimulation,
} from '../../src/services/whatIfService.js';

function buildMatchAndBalls(events, maxOvers = 20) {
  let state = createDemoMatchDoc({ matchId: 'demo', maxOvers });
  const balls = [];
  events.forEach((evt, i) => {
    const res = applyDelivery(state, normalizeForcedOutcome(evt), i + 1);
    state = res.nextMatch;
    balls.push(res.ballPayload);
  });
  return { match: state, balls };
}

describe('Prompt 6: What-If Lab counterfactual engine', () => {
  afterEach(() => {
    resetAiClientFactory();
    vi.restoreAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('reconstructs exact pre-ball state from stored ball events (including extras & wickets)', () => {
    const { match, balls } = buildMatchAndBalls(['four', 'wide', 'wicket', 'six', 'dot']);
    // Before seq #4 ('six'): seq #1 four (4/0, 0.1), seq #2 wide (5/0, 0.1), seq #3 wicket (5/1, 0.2)
    const { stateBeforeBall, targetBall, replayedCount } = reconstructStateBeforeBall(match, balls, 4);

    expect(replayedCount).toBe(3);
    expect(targetBall.eventType).toBe('six');
    expect(stateBeforeBall.innings[0].runs).toBe(5);
    expect(stateBeforeBall.innings[0].wickets).toBe(1);
    expect(stateBeforeBall.innings[0].extras.wides).toBe(1);
    expect(stateBeforeBall.innings[0].legalBalls).toBe(2);
    expect(stateBeforeBall.innings[0].overs).toBe('0.2');
  });

  it('is strictly reproducible with identical seeds across 1,000 actual & 1,000 hypothetical trials', () => {
    const { match, balls } = buildMatchAndBalls(['four', 'single', 'dot', 'six', 'wicket', 'double']);
    const beforeMatch = structuredClone(match);
    const beforeBalls = structuredClone(balls);

    const runA = runBallForkWhatIf(match, balls, {
      targetSeq: 3, // 'dot'
      replacementEvent: 'six',
      iterations: 1000,
      seed: 98765,
    });
    const runB = runBallForkWhatIf(match, balls, {
      targetSeq: 3,
      replacementEvent: 'six',
      iterations: 1000,
      seed: 98765,
    });

    expect(runA).toEqual(runB); // byte-identical reproducibility!
    expect(match).toEqual(beforeMatch); // actual match untouched
    expect(balls).toEqual(beforeBalls); // stored balls untouched
    expect(runA.isHypothetical).toBe(true);
    expect(runA.disclaimer).toMatch(/HYPOTHETICAL/i);
    expect(runA.immutableProof.persisted).toBe(false);
    expect(runA.immutableProof.wsBroadcasted).toBe(false);
    expect(runA.actualHistogram.reduce((s, b) => s + b.count, 0)).toBe(1000);
    expect(runA.hypotheticalHistogram.reduce((s, b) => s + b.count, 0)).toBe(1000);
    // Replacing dot -> six raises projected median!
    expect(runA.hypotheticalSummary.median).toBeGreaterThan(runA.baselineSummary.median);
  });

  it('respects wicket rules and lowers median when replacing a six with a wicket', () => {
    const { match, balls } = buildMatchAndBalls(['four', 'six', 'single', 'double']);
    const fork = runBallForkWhatIf(match, balls, {
      targetSeq: 2, // 'six'
      replacementEvent: 'wicket',
      iterations: 1000,
      seed: 2026,
    });

    expect(fork.forkedBall.actualScoreAfter.runs).toBe(10);
    expect(fork.forkedBall.actualScoreAfter.wickets).toBe(0);
    expect(fork.forkedBall.hypotheticalScoreAfter.runs).toBe(4);
    expect(fork.forkedBall.hypotheticalScoreAfter.wickets).toBe(1);
    expect(fork.hypotheticalSummary.median).toBeLessThan(fork.baselineSummary.median);
    expect(fork.hypotheticalSummary.allOutProbability).toBeGreaterThanOrEqual(fork.baselineSummary.allOutProbability);
  });

  it('serves POST /api/matches/:id/what-if with zero DB writes, zero WS broadcasts, and grounded AI explanation', async () => {
    const { match, balls } = buildMatchAndBalls(['four', 'dot', 'single', 'six', 'dot', 'four']);
    vi.spyOn(Match, 'findOne').mockReturnValue({ lean: async () => match });
    vi.spyOn(Ball, 'findOne').mockReturnValue({
      lean: async () => balls.find((b) => b.seq === 2) || null,
    });
    vi.spyOn(Ball, 'find').mockReturnValue({ sort: () => ({ lean: async () => balls }) });

    const matchWriteSpy = vi.spyOn(Match, 'findOneAndUpdate');
    const ballCreateSpy = vi.spyOn(Ball, 'create');
    const wsBallSpy = vi.spyOn(wsHub, 'broadcastBall');
    const wsEventSpy = vi.spyOn(wsHub, 'broadcastEvent');

    let aiPrompt = '';
    setAiClientFactory(() => ({
      interactions: {
        create: async (args) => {
          aiPrompt = args.input;
          return { output_text: 'Hypothetical simulation only: replacing the dot ball with a four increases the projected median total.' };
        },
      },
    }));

    const app = createApp();
    const res = await request(app)
      .post('/api/matches/demo/what-if')
      .send({ targetSeq: 2, replacementEvent: 'four', iterations: 1000, seed: 777 });

    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('ball-fork');
    expect(res.body.isHypothetical).toBe(true);
    expect(res.body.explanationSource).toBe('gemini');
    expect(aiPrompt).toContain('"isHypothetical":true');
    expect(matchWriteSpy).not.toHaveBeenCalled();
    expect(ballCreateSpy).not.toHaveBeenCalled();
    expect(wsBallSpy).not.toHaveBeenCalled();
    expect(wsEventSpy).not.toHaveBeenCalled();
  });

  it('keeps slider scenario mode working immutably even at extreme max slider bounds', () => {
    const { match } = buildMatchAndBalls(['four', 'six']);
    const before = structuredClone(match);
    const res = runWhatIfSimulation(match, {
      label: 'Extreme Max Surge',
      iterations: 1000,
      aggressiveness: 1.8,
      wicketRisk: 2.0,
      boundaryBoost: 2.0,
      seed: 42,
    });
    expect(match).toEqual(before);
    expect(res.mode).toBe('scenario');
    expect(res.hypotheticalSummary.median).toBeGreaterThan(res.baselineSummary.median);
    expect(Number.isFinite(res.hypotheticalSummary.mean)).toBe(true);
    expect(res.hypotheticalHistogram.reduce((s, b) => s + b.count, 0)).toBe(1000);
  });

  it('orders all 6 replacement scenarios monotonically (wicket <= dot <= single <= double <= four <= six)', () => {
    const { match, balls } = buildMatchAndBalls(['four', 'single', 'dot', 'double', 'single', 'four']);
    const outcomes = ['wicket', 'dot', 'single', 'double', 'four', 'six'];
    const medians = {};

    for (const evt of outcomes) {
      const sim = runBallForkWhatIf(match, balls, {
        targetSeq: 3,
        replacementEvent: evt,
        iterations: 1000,
        seed: 4242,
      });
      medians[evt] = sim.hypotheticalSummary.median;
      expect(sim.actualHistogram.reduce((s, b) => s + b.count, 0)).toBe(1000);
      expect(sim.hypotheticalHistogram.reduce((s, b) => s + b.count, 0)).toBe(1000);
    }

    expect(medians.wicket).toBeLessThanOrEqual(medians.dot);
    expect(medians.dot).toBeLessThanOrEqual(medians.single);
    expect(medians.single).toBeLessThanOrEqual(medians.double);
    expect(medians.double).toBeLessThanOrEqual(medians.four);
    expect(medians.four).toBeLessThanOrEqual(medians.six);
  });

  it('enforces 10-wicket all-out cap and innings-2 target chase stop inside ball-fork simulations', () => {
    // 9 wickets already fallen in innings 1 -> replacing next ball with 'wicket' ends innings immediately!
    const allOutEvents = ['wicket', 'wicket', 'wicket', 'wicket', 'wicket', 'wicket', 'wicket', 'wicket', 'wicket', 'dot'];
    const { match: m1, balls: b1 } = buildMatchAndBalls(allOutEvents, 20);
    const forkAllOut = runBallForkWhatIf(m1, b1, {
      targetSeq: 10,
      replacementEvent: 'wicket',
      iterations: 1000,
      seed: 101,
    });
    expect(forkAllOut.forkedBall.hypotheticalScoreAfter.wickets).toBe(10);
    expect(forkAllOut.hypotheticalSummary.min).toBe(0);
    expect(forkAllOut.hypotheticalSummary.max).toBe(0);
    expect(forkAllOut.hypotheticalSummary.allOutProbability).toBe(100);

    // 1-over match, Innings 1 scores 6 (target 7). Innings 2 ball 1 is 'double' -> fork to 'six' (target reached next run or chase prob jumps!)
    const chaseEvents = ['single', 'single', 'single', 'single', 'single', 'single', 'dot', 'single'];
    const { match: m2, balls: b2 } = buildMatchAndBalls(chaseEvents, 1);
    const forkChase = runBallForkWhatIf(m2, b2, {
      targetSeq: 7,
      replacementEvent: 'six',
      iterations: 1000,
      seed: 202,
    });
    expect(forkChase.actualSnapshot.target).toBe(7);
    expect(forkChase.hypotheticalSummary.targetReachProbability).toBeGreaterThanOrEqual(
      forkChase.baselineSummary.targetReachProbability
    );
  });
});
