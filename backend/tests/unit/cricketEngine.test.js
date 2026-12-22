import { describe, expect, it } from 'vitest';
import {
  applyDelivery,
  calculateRunRate,
  createDemoMatchDoc,
  formatOvers,
  normalizeForcedOutcome,
} from '../../src/services/cricketEngine.js';

describe('cricketEngine', () => {
  it('formats legal overs accurately', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(17)).toBe('2.5');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('calculates run rate safely without division by zero', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(45, 30)).toBe(9);
  });

  it('tracks runs, extras, legal balls, wickets, and does not mutate input match', () => {
    const match = createDemoMatchDoc({ matchId: 'unit-1', maxOvers: 2 });
    const snapshot = structuredClone(match);

    // Wide: +1 extra, legalBalls stays 0
    const r1 = applyDelivery(match, normalizeForcedOutcome('wide'), 1);
    expect(match).toEqual(snapshot); // immutability
    expect(r1.nextMatch.innings[0].runs).toBe(1);
    expect(r1.nextMatch.innings[0].extras.wides).toBe(1);
    expect(r1.nextMatch.innings[0].legalBalls).toBe(0);
    expect(r1.nextMatch.innings[0].overs).toBe('0.0');
    expect(r1.ballPayload.isLegal).toBe(false);

    // Four: +4 runs, legalBalls becomes 1
    const r2 = applyDelivery(r1.nextMatch, normalizeForcedOutcome('four'), 2);
    expect(r2.nextMatch.innings[0].runs).toBe(5);
    expect(r2.nextMatch.innings[0].fours).toBe(1);
    expect(r2.nextMatch.innings[0].legalBalls).toBe(1);
    expect(r2.nextMatch.innings[0].overs).toBe('0.1');

    // Wicket: +1 wicket, legalBalls becomes 2, next batter comes in
    const r3 = applyDelivery(r2.nextMatch, normalizeForcedOutcome('wicket'), 3);
    expect(r3.nextMatch.innings[0].wickets).toBe(1);
    expect(r3.nextMatch.innings[0].legalBalls).toBe(2);
    expect(r3.nextMatch.innings[0].striker).toBe('V. Kohli');
    expect(r3.nextMatch.innings[0].fallOfWickets).toHaveLength(1);
  });

  it('rotates bowler and detects completed over after 6 legal balls', () => {
    let state = createDemoMatchDoc({ matchId: 'unit-2', maxOvers: 2 });
    const openingBowler = state.innings[0].currentBowler;

    // 1 wide + 6 dots = 7 deliveries, 1 completed over
    state = applyDelivery(state, normalizeForcedOutcome('wide'), 1).nextMatch;
    let last;
    for (let i = 0; i < 6; i += 1) {
      last = applyDelivery(state, normalizeForcedOutcome('dot'), 2 + i);
      state = last.nextMatch;
    }

    expect(last.completedOver).toEqual({ innings: 1, overNumber: 1, runs: 1 });
    expect(state.innings[0].overs).toBe('1.0');
    expect(state.innings[0].currentBowler).not.toBe(openingBowler);
  });

  it('transitions to innings 2 after maxOvers and completes match on successful chase', () => {
    let state = createDemoMatchDoc({ matchId: 'unit-3', maxOvers: 1 });
    let seq = 1;
    // Innings 1: 6 singles -> 6/0 (target 7)
    for (let i = 0; i < 6; i += 1) {
      state = applyDelivery(state, normalizeForcedOutcome('single'), seq++).nextMatch;
    }
    expect(state.currentInnings).toBe(2);
    expect(state.innings[1].target).toBe(7);

    // Innings 2: 2 fours -> 8/0 chases target 7
    state = applyDelivery(state, normalizeForcedOutcome('four'), seq++).nextMatch;
    const final = applyDelivery(state, normalizeForcedOutcome('four'), seq++);
    expect(final.matchCompleted).toBe(true);
    expect(final.nextMatch.status).toBe('completed');
    expect(final.nextMatch.resultText).toMatch(/won by 10 wickets/i);
  });

  it('persists all required Prompt 2 ball fields', () => {
    const match = createDemoMatchDoc({ matchId: 'demo', seasonRound: 3, maxOvers: 20 });
    const { ballPayload } = applyDelivery(match, normalizeForcedOutcome('six'), 42);

    expect(ballPayload.seq).toBe(42);
    expect(ballPayload.innings).toBe(1);
    expect(ballPayload.cycle).toBe(3);
    expect(ballPayload.over).toBe(1);
    expect(ballPayload.ball).toBe(1);
    expect(ballPayload.batter).toBe(match.innings[0].striker);
    expect(ballPayload.bowler).toBe(match.innings[0].currentBowler);
    expect(ballPayload.runs).toBe(6);
    expect(ballPayload.extras).toBe(0);
    expect(ballPayload.isLegal).toBe(true);
    expect(ballPayload.isWicket).toBe(false);
  });

  it('handles noball with and without bat runs accurately (illegal ball, strike rotation on odd bat runs only)', () => {
    const match = createDemoMatchDoc({ matchId: 'nb-test', maxOvers: 2 });
    const s0 = match.innings[0].striker;
    const ns0 = match.innings[0].nonStriker;

    // Noball with 0 bat runs: +1 extra, illegal, striker stays on strike
    const r1 = applyDelivery(match, { eventType: 'noball', batRuns: 0, extraType: 'noball', extraRuns: 1, isLegal: false, isWicket: false }, 1);
    expect(r1.nextMatch.innings[0].runs).toBe(1);
    expect(r1.nextMatch.innings[0].extras.noBalls).toBe(1);
    expect(r1.nextMatch.innings[0].legalBalls).toBe(0);
    expect(r1.nextMatch.innings[0].striker).toBe(s0);

    // Noball with 1 bat run: +2 total, illegal, batter faces 1 ball, strike rotates
    const r2 = applyDelivery(r1.nextMatch, { eventType: 'noball', batRuns: 1, extraType: 'noball', extraRuns: 1, isLegal: false, isWicket: false }, 2);
    expect(r2.nextMatch.innings[0].runs).toBe(3);
    expect(r2.nextMatch.innings[0].extras.noBalls).toBe(2);
    expect(r2.nextMatch.innings[0].legalBalls).toBe(0);
    expect(r2.nextMatch.innings[0].striker).toBe(ns0);
  });

  it('handles wide without charging batter a ball faced', () => {
    const match = createDemoMatchDoc({ matchId: 'wd-test', maxOvers: 2 });
    const striker = match.innings[0].striker;
    const res = applyDelivery(match, { eventType: 'wide', batRuns: 0, extraType: 'wide', extraRuns: 1, isLegal: false, isWicket: false }, 1);
    const batterStat = res.nextMatch.innings[0].batterStats.find((b) => b.name === striker);
    const bowlerStat = res.nextMatch.innings[0].bowlerStats[0];

    expect(batterStat.balls).toBe(0);
    expect(batterStat.runs).toBe(0);
    expect(bowlerStat.wides).toBe(1);
    expect(bowlerStat.runsConceded).toBe(1);
    expect(bowlerStat.legalBalls).toBe(0);
    expect(res.nextMatch.innings[0].striker).toBe(striker);
  });

  it('handles bye and legbye as legal balls NOT charged to bowler, rotating strike on odd runs', () => {
    const match = createDemoMatchDoc({ matchId: 'blb-test', maxOvers: 2 });
    const s0 = match.innings[0].striker;
    const ns0 = match.innings[0].nonStriker;

    const r1 = applyDelivery(match, { eventType: 'bye', batRuns: 0, extraType: 'bye', extraRuns: 1, isLegal: true, isWicket: false }, 1);
    expect(r1.nextMatch.innings[0].extras.byes).toBe(1);
    expect(r1.nextMatch.innings[0].legalBalls).toBe(1);
    expect(r1.nextMatch.innings[0].bowlerStats[0].runsConceded).toBe(0);
    expect(r1.nextMatch.innings[0].striker).toBe(ns0);

    const r2 = applyDelivery(r1.nextMatch, { eventType: 'legbye', batRuns: 0, extraType: 'legbye', extraRuns: 2, isLegal: true, isWicket: false }, 2);
    expect(r2.nextMatch.innings[0].extras.legByes).toBe(2);
    expect(r2.nextMatch.innings[0].runs).toBe(3);
    expect(r2.nextMatch.innings[0].legalBalls).toBe(2);
    expect(r2.nextMatch.innings[0].bowlerStats[0].runsConceded).toBe(0);
    expect(r2.nextMatch.innings[0].striker).toBe(ns0); // 2 legbyes keeps strike
    expect(r2.nextMatch.innings[0].nonStriker).toBe(s0);
  });

  it('transitions innings on 10 wickets (all out) and computes tie/run-margin wins correctly', () => {
    let state = createDemoMatchDoc({ matchId: 'allout-test', maxOvers: 20 });
    let seq = 1;
    // 10 wickets in innings 1 with 0 runs
    for (let i = 0; i < 10; i += 1) {
      state = applyDelivery(state, normalizeForcedOutcome('wicket'), seq++).nextMatch;
    }
    expect(state.innings[0].status).toBe('completed');
    expect(state.innings[0].wickets).toBe(10);
    expect(state.currentInnings).toBe(2);
    expect(state.innings[1].target).toBe(1);

    // Tied match scenario (1-over game)
    let tieState = createDemoMatchDoc({ matchId: 'tie-test', maxOvers: 1 });
    seq = 1;
    for (let i = 0; i < 6; i += 1) tieState = applyDelivery(tieState, normalizeForcedOutcome('single'), seq++).nextMatch;
    for (let i = 0; i < 6; i += 1) tieState = applyDelivery(tieState, normalizeForcedOutcome('single'), seq++).nextMatch;
    expect(tieState.status).toBe('completed');
    expect(tieState.resultText).toMatch(/Match tied at 6/i);

    // Bowling team wins by runs
    let bowlWin = createDemoMatchDoc({ matchId: 'bowl-win', maxOvers: 1 });
    seq = 1;
    for (let i = 0; i < 6; i += 1) bowlWin = applyDelivery(bowlWin, normalizeForcedOutcome('double'), seq++).nextMatch;
    for (let i = 0; i < 6; i += 1) bowlWin = applyDelivery(bowlWin, normalizeForcedOutcome('single'), seq++).nextMatch;
    expect(bowlWin.status).toBe('completed');
    expect(bowlWin.resultText).toMatch(/won by 6 runs/i);
  });

  it('strips MongoDB immutable metadata fields (_id, __v, createdAt, updatedAt) before cloning', () => {
    const match = {
      ...createDemoMatchDoc({ matchId: 'bson-safe', maxOvers: 2 }),
      _id: { buffer: new Uint8Array(12) },
      __v: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const res = applyDelivery(match, normalizeForcedOutcome('four'), 1);
    expect(res.nextMatch._id).toBeUndefined();
    expect(res.nextMatch.__v).toBeUndefined();
    expect(res.nextMatch.createdAt).toBeUndefined();
    expect(res.nextMatch.updatedAt).toBeUndefined();
    expect(res.nextMatch.innings[0].runs).toBe(4);
  });
});
