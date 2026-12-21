import { describe, expect, it } from 'vitest';
import {
  applyDelivery,
  calculateRequiredRunRate,
  calculateRunRate,
  createDemoMatchDoc,
  formatOvers,
  getMatchSummary,
  sampleDeliveryOutcome,
} from '../../src/services/cricketEngine.js';
import { DemoSimulator } from '../../src/services/simulatorService.js';

function seededRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Cricket Scoring Engine — Accounting Invariants & Law Audit', () => {
  it('maintains exact mathematical accounting invariants across a full 2-innings simulated match', () => {
    const rng = seededRng(2026);
    let state = createDemoMatchDoc({ matchId: 'audit-inv', maxOvers: 20 });
    const balls = [];
    let seq = 1;

    while (state.status !== 'completed' && seq < 400) {
      const inn = state.innings[state.currentInnings - 1];
      const delivery = sampleDeliveryOutcome({
        legalBalls: inn.legalBalls,
        maxOvers: state.maxOvers,
        wickets: inn.wickets,
        innings: inn.number,
        target: inn.target,
        runs: inn.runs,
        rng,
      });
      const res = applyDelivery(state, delivery, seq++);
      state = res.nextMatch;
      balls.push(res.ballPayload);
    }

    expect(state.status).toBe('completed');
    expect(state.resultText.length).toBeGreaterThan(5);

    // Check every single invariant on BOTH innings independently!
    for (const inn of state.innings) {
      const innBalls = balls.filter((b) => b.innings === inn.number);
      const sumBallRuns = innBalls.reduce((s, b) => s + b.totalRuns, 0);
      const sumOverRuns = inn.overRuns.reduce((s, r) => s + r, 0);
      const sumBatterRuns = inn.batterStats.reduce((s, b) => s + b.runs, 0);
      const sumBowlerRuns = inn.bowlerStats.reduce((s, b) => s + b.runsConceded, 0);
      const sumBowlerLegalBalls = inn.bowlerStats.reduce((s, b) => s + b.legalBalls, 0);
      const sumBowlerWickets = inn.bowlerStats.reduce((s, b) => s + b.wickets, 0);
      const runOuts = innBalls.filter((b) => b.isWicket && b.wicketKind === 'run out').length;
      const sumLegalBalls = innBalls.filter((b) => b.isLegal).length;

      expect(inn.runs).toBe(sumBallRuns);
      expect(inn.runs).toBe(sumOverRuns);
      expect(inn.runs).toBe(sumBatterRuns + inn.extras.total);
      expect(inn.runs).toBe(sumBowlerRuns + inn.extras.byes + inn.extras.legByes);
      expect(inn.extras.total).toBe(inn.extras.wides + inn.extras.noBalls + inn.extras.byes + inn.extras.legByes);
      expect(inn.legalBalls).toBe(sumLegalBalls);
      expect(inn.legalBalls).toBe(sumBowlerLegalBalls);
      expect(inn.wickets).toBe(inn.fallOfWickets.length);
      expect(inn.wickets).toBe(sumBowlerWickets + runOuts);
      expect(inn.overs).toBe(formatOvers(inn.legalBalls));
      expect(inn.runRate).toBe(calculateRunRate(inn.runs, inn.legalBalls));
    }
  });

  it('credits 4s and 6s hit off no-balls to both team and batter stats', () => {
    let state = createDemoMatchDoc({ matchId: 'nb-boundary', maxOvers: 2 });
    const striker = state.innings[0].striker;

    const r1 = applyDelivery(state, { eventType: 'noball', batRuns: 4, extraType: 'noball', extraRuns: 1, isLegal: false, isWicket: false }, 1);
    expect(r1.nextMatch.innings[0].runs).toBe(5);
    expect(r1.nextMatch.innings[0].fours).toBe(1);
    expect(r1.nextMatch.innings[0].extras.noBalls).toBe(1);
    expect(r1.nextMatch.innings[0].legalBalls).toBe(0);
    expect(r1.nextMatch.innings[0].batterStats.find((b) => b.name === striker).fours).toBe(1);

    const r2 = applyDelivery(r1.nextMatch, { eventType: 'noball', batRuns: 6, extraType: 'noball', extraRuns: 1, isLegal: false, isWicket: false }, 2);
    expect(r2.nextMatch.innings[0].runs).toBe(12);
    expect(r2.nextMatch.innings[0].sixes).toBe(1);
    expect(r2.nextMatch.innings[0].extras.noBalls).toBe(2);
    expect(r2.nextMatch.innings[0].legalBalls).toBe(0);
    expect(r2.nextMatch.innings[0].batterStats.find((b) => b.name === striker).sixes).toBe(1);
  });

  it('rotates strike on a 2-run wide (1 penalty + 1 ran) but NOT on a 1-run wide', () => {
    const state = createDemoMatchDoc({ matchId: 'wide-rot', maxOvers: 2 });
    const s0 = state.innings[0].striker;
    const ns0 = state.innings[0].nonStriker;

    const w1 = applyDelivery(state, { eventType: 'wide', batRuns: 0, extraType: 'wide', extraRuns: 1, isLegal: false, isWicket: false }, 1);
    expect(w1.nextMatch.innings[0].striker).toBe(s0);

    const w2 = applyDelivery(w1.nextMatch, { eventType: 'wide', batRuns: 0, extraType: 'wide', extraRuns: 2, isLegal: false, isWicket: false }, 2);
    expect(w2.nextMatch.innings[0].runs).toBe(3);
    expect(w2.nextMatch.innings[0].extras.wides).toBe(3);
    expect(w2.nextMatch.innings[0].striker).toBe(ns0);
  });

  it('computes required run rate safely without Infinity or NaN', () => {
    expect(calculateRequiredRunRate(null, 50, 60)).toBeNull();
    expect(calculateRequiredRunRate(100, 100, 12)).toBe(0);
    expect(calculateRequiredRunRate(100, 105, 0)).toBe(0); // target already chased
    expect(calculateRequiredRunRate(100, 88, 0)).toBeNull();
    expect(calculateRequiredRunRate(100, 88, 12)).toBe(6);

    const m = createDemoMatchDoc({ matchId: 'summary-check', maxOvers: 2 });
    const s = getMatchSummary(m);
    expect(s.activeInnings.runRate).toBe(0);
    expect(s.activeInnings.projectedScore).toBe(0);
  });

  it('clamps demo simulator interval to <= 3000ms even if configured higher', () => {
    const sim = new DemoSimulator();
    const status = sim.start({ matchId: 'demo', intervalMs: 15000, tickFn: async () => {} });
    expect(status.intervalMs).toBe(3000);
    const second = sim.start({ matchId: 'demo', intervalMs: 1000, tickFn: async () => {} });
    expect(second.intervalMs).toBe(3000); // did not spawn duplicate loop
    sim.stop();
  });
});
