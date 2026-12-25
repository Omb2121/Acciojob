import {
  applyDelivery,
  calculateRunRate,
  createDemoMatchDoc,
  formatOvers,
  normalizeForcedOutcome,
} from './cricketEngine.js';

export const WHAT_IF_SIMULATION_VERSION = 'v2.0.0';
export const SUPPORTED_SIMULATION_VERSIONS = [WHAT_IF_SIMULATION_VERSION];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(sortedArr, p) {
  if (!sortedArr.length) return 0;
  const idx = (p / 100) * (sortedArr.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedArr[lo];
  return Number((sortedArr[lo] + (sortedArr[hi] - sortedArr[lo]) * (idx - lo)).toFixed(1));
}

function simulateSingleInnings({
  startRuns,
  startWickets,
  startLegalBalls,
  maxLegalBalls,
  target,
  aggressiveness,
  wicketRisk,
  boundaryBoost,
  rng,
}) {
  let runs = startRuns;
  let wickets = startWickets;
  let legalBalls = startLegalBalls;
  const overCheckpoints = {};

  while (legalBalls < maxLegalBalls && wickets < 10) {
    if (target !== null && runs >= target) break;

    const overProgress = legalBalls / maxLegalBalls;
    const isDeath = overProgress >= 0.75;
    const wicketDamp = wickets >= 7 ? 0.75 : 1;

    // Raw phase-aware weights normalized strictly to sum to 1.0 (never overflows even at max sliders)
    const wDot = Math.max(0.05, 0.31 / Math.max(0.6, aggressiveness));
    const wFour = Math.max(0.01, 0.13 * aggressiveness * boundaryBoost * wicketDamp);
    const wSix = Math.max(0.01, (isDeath ? 0.11 : 0.055) * aggressiveness * boundaryBoost * wicketDamp);
    const wWicket = Math.max(0.01, (isDeath ? 0.075 : 0.042) * wicketRisk * (0.85 + aggressiveness * 0.25));
    const wExtra = 0.035;
    const wTwo = 0.095;
    const wSingle = Math.max(0.08, 1 - (wDot + wWicket + wExtra + wSix + wFour + wTwo));
    const totalW = wDot + wWicket + wExtra + wSix + wFour + wTwo + wSingle;

    const pDot = wDot / totalW;
    const pWicket = wWicket / totalW;
    const pExtra = wExtra / totalW;
    const pSix = wSix / totalW;
    const pFour = wFour / totalW;
    const pTwo = wTwo / totalW;

    const r = rng();
    if (r < pDot) {
      legalBalls += 1;
    } else if (r < pDot + pWicket) {
      wickets += 1;
      legalBalls += 1;
    } else if (r < pDot + pWicket + pExtra) {
      runs += 1; // wide / noball adds extra run without consuming a legal ball
      if (rng() < 0.08) runs += 1;
    } else if (r < pDot + pWicket + pExtra + pSix) {
      runs += 6;
      legalBalls += 1;
    } else if (r < pDot + pWicket + pExtra + pSix + pFour) {
      runs += 4;
      legalBalls += 1;
    } else if (r < pDot + pWicket + pExtra + pSix + pFour + pTwo) {
      runs += 2;
      legalBalls += 1;
    } else {
      runs += 1;
      legalBalls += 1;
    }

    if (legalBalls % 6 === 0) {
      const ov = Math.floor(legalBalls / 6);
      overCheckpoints[ov] = runs;
    }
  }

  return { finalRuns: runs, finalWickets: wickets, overCheckpoints };
}

function summarizeBatch(scores, allOutCount, target, baselineMedian = null, wicketsList = null) {
  const sorted = scores.slice().sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / n;
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const median = percentile(sorted, 50);

  let meanWickets = null;
  let medianWickets = null;
  if (Array.isArray(wicketsList) && wicketsList.length === n) {
    const sortedW = wicketsList.slice().sort((a, b) => a - b);
    meanWickets = Number((wicketsList.reduce((acc, v) => acc + v, 0) / n).toFixed(1));
    medianWickets = percentile(sortedW, 50);
  }

  let targetReachProbability = null;
  if (target !== null) {
    const reached = sorted.filter((s) => s >= target).length;
    targetReachProbability = Number(((reached / n) * 100).toFixed(1));
  }

  let beatBaselineProbability = null;
  if (baselineMedian !== null) {
    const beat = sorted.filter((s) => s > baselineMedian).length;
    beatBaselineProbability = Number(((beat / n) * 100).toFixed(1));
  }

  return {
    mean: Number(mean.toFixed(1)),
    median: Number(median.toFixed(1)),
    min: sorted[0],
    max: sorted[n - 1],
    p10: percentile(sorted, 10),
    p25: percentile(sorted, 25),
    p75: percentile(sorted, 75),
    p90: percentile(sorted, 90),
    lower: percentile(sorted, 10),
    upper: percentile(sorted, 90),
    stdDev: Number(stdDev.toFixed(1)),
    meanWickets,
    medianWickets,
    allOutProbability: Number(((allOutCount / n) * 100).toFixed(1)),
    score150PlusProbability: Number(((sorted.filter((s) => s >= 150).length / n) * 100).toFixed(1)),
    score180PlusProbability: Number(((sorted.filter((s) => s >= 180).length / n) * 100).toFixed(1)),
    targetReachProbability,
    beatBaselineProbability,
  };
}

function buildHistogram(scores, binsCount = 12, fixedMin = null, fixedMax = null) {
  const min = fixedMin !== null ? fixedMin : Math.min(...scores);
  const max = fixedMax !== null ? fixedMax : Math.max(...scores);
  if (min === max) {
    return [{ range: `${min}`, start: min, end: max, count: scores.length }];
  }
  const width = Math.max(1, Math.ceil((max - min + 1) / binsCount));
  const bins = [];
  for (let start = min; start <= max; start += width) {
    bins.push({
      range: `${start}-${start + width - 1}`,
      start,
      end: start + width - 1,
      count: 0,
    });
  }
  for (const s of scores) {
    const idx = Math.min(bins.length - 1, Math.max(0, Math.floor((s - min) / width)));
    bins[idx].count += 1;
  }
  return bins;
}

function storedBallToDelivery(ball) {
  return {
    eventType: ball.eventType,
    batRuns: ball.batRuns ?? (ball.extraType === 'none' ? (ball.totalRuns ?? ball.runs ?? 0) : 0),
    extraType: ball.extraType || 'none',
    extraRuns: ball.extraRuns ?? ball.extras ?? 0,
    isLegal: typeof ball.isLegal === 'boolean' ? ball.isLegal : true,
    isWicket: Boolean(ball.isWicket),
    wicketKind: ball.wicketKind || '',
  };
}

/**
 * Reconstructs the exact immutable match state strictly BEFORE `targetSeq`
 * by replaying all persisted ball events from the same cycle with `seq < targetSeq`.
 */
export function reconstructStateBeforeBall(matchSnapshot, storedBalls, targetSeq) {
  const targetBall = storedBalls.find((b) => b.seq === targetSeq);
  if (!targetBall) {
    const err = new Error(`Ball with seq #${targetSeq} was not found for this match.`);
    err.statusCode = 404;
    throw err;
  }

  const targetCycle = targetBall.cycle ?? targetBall.seasonRound ?? matchSnapshot.seasonRound ?? 1;
  const maxOvers = matchSnapshot.maxOvers || 20;

  let state = createDemoMatchDoc({
    matchId: matchSnapshot.matchId,
    seasonRound: targetCycle,
    maxOvers,
  });

  // Preserve real match team definitions & toss if customized
  if (matchSnapshot.teams?.home && matchSnapshot.teams?.away) {
    state.teams = structuredClone(matchSnapshot.teams);
  }
  if (matchSnapshot.toss) {
    state.toss = structuredClone(matchSnapshot.toss);
  }

  const priorBalls = storedBalls
    .filter((b) => (b.cycle ?? b.seasonRound ?? targetCycle) === targetCycle && b.seq < targetSeq)
    .sort((a, b) => a.seq - b.seq);

  for (const ball of priorBalls) {
    if (state.status === 'completed') break;
    state = applyDelivery(state, storedBallToDelivery(ball), ball.seq).nextMatch;
  }

  return {
    stateBeforeBall: state,
    targetBall: structuredClone(targetBall),
    replayedCount: priorBalls.length,
  };
}

/**
 * Signature Ball-Fork What-If Engine.
 * Reconstructs exact pre-ball state from stored events, forks TWO independent branches
 * (actual vs replaced hypothetical outcome), and runs 1,000 comparable Monte Carlo simulations
 * per branch using Common Random Numbers (same seed per trial `i`) for reproducible low-variance deltas.
 *
 * NEVER mutates actual match history, scorecard, counters, or WebSocket feeds.
 */
export function runBallForkWhatIf(matchSnapshot, storedBalls, params = {}) {
  const frozenMatch = structuredClone(matchSnapshot);
  const frozenBalls = structuredClone(storedBalls);

  const targetSeq = Number.parseInt(String(params.targetSeq), 10);
  if (!Number.isFinite(targetSeq) || targetSeq < 1) {
    const err = new Error('A valid positive integer targetSeq is required to fork a delivery.');
    err.statusCode = 400;
    throw err;
  }

  const allowedReplacements = ['dot', 'single', 'double', 'four', 'six', 'wicket'];
  const replacementEvent = String(params.replacementEvent || '').toLowerCase();
  if (!allowedReplacements.includes(replacementEvent)) {
    const err = new Error(`replacementEvent must be one of: ${allowedReplacements.join(', ')}.`);
    err.statusCode = 400;
    throw err;
  }

  const iterations = Math.min(5000, Math.max(100, Number.parseInt(params.iterations ?? 1000, 10) || 1000));
  const seed = Number.isFinite(Number(params.seed)) && params.seed !== '' && params.seed !== undefined
    ? Number.parseInt(String(params.seed), 10)
    : targetSeq * 2654435761 % 2147483647;

  const { stateBeforeBall, targetBall, replayedCount } = reconstructStateBeforeBall(
    frozenMatch,
    frozenBalls,
    targetSeq
  );

  const inningsNum = targetBall.innings || stateBeforeBall.currentInnings;
  const innBefore = stateBeforeBall.innings[inningsNum - 1];
  const maxOvers = stateBeforeBall.maxOvers || 20;
  const maxLegalBalls = maxOvers * 6;

  // Apply BOTH branches independently from the exact same pre-ball state
  const actualBranchInit = applyDelivery(
    stateBeforeBall,
    storedBallToDelivery(targetBall),
    targetSeq
  );
  const hypotheticalDelivery = normalizeForcedOutcome(replacementEvent, mulberry32(seed + 17));
  const hypoBranchInit = applyDelivery(
    stateBeforeBall,
    hypotheticalDelivery,
    targetSeq
  );

  const actualInnAfter = actualBranchInit.nextMatch.innings[inningsNum - 1];
  const hypoInnAfter = hypoBranchInit.nextMatch.innings[inningsNum - 1];
  const target = innBefore.target ?? null;

  // Paired Common Random Numbers: trial i uses identical RNG sequence for actual vs hypothetical
  const actualScores = [];
  const hypoScores = [];
  const actualWickets = [];
  const hypoWickets = [];
  const actualOverMap = new Map();
  const hypoOverMap = new Map();
  let actualAllOuts = 0;
  let hypoAllOuts = 0;

  for (let i = 0; i < iterations; i += 1) {
    const trialSeed = (seed + i * 7919) >>> 0;

    // Actual continuation
    const aRes = actualInnAfter.status === 'completed'
      ? { finalRuns: actualInnAfter.runs, finalWickets: actualInnAfter.wickets, overCheckpoints: {} }
      : simulateSingleInnings({
          startRuns: actualInnAfter.runs,
          startWickets: actualInnAfter.wickets,
          startLegalBalls: actualInnAfter.legalBalls,
          maxLegalBalls,
          target,
          aggressiveness: 1.0,
          wicketRisk: 1.0,
          boundaryBoost: 1.0,
          rng: mulberry32(trialSeed),
        });

    // Hypothetical continuation (same trialSeed!)
    const hRes = hypoInnAfter.status === 'completed'
      ? { finalRuns: hypoInnAfter.runs, finalWickets: hypoInnAfter.wickets, overCheckpoints: {} }
      : simulateSingleInnings({
          startRuns: hypoInnAfter.runs,
          startWickets: hypoInnAfter.wickets,
          startLegalBalls: hypoInnAfter.legalBalls,
          maxLegalBalls,
          target,
          aggressiveness: 1.0,
          wicketRisk: 1.0,
          boundaryBoost: 1.0,
          rng: mulberry32(trialSeed),
        });

    actualScores.push(aRes.finalRuns);
    hypoScores.push(hRes.finalRuns);
    actualWickets.push(aRes.finalWickets);
    hypoWickets.push(hRes.finalWickets);
    if (aRes.finalWickets >= 10) actualAllOuts += 1;
    if (hRes.finalWickets >= 10) hypoAllOuts += 1;

    for (const [ovStr, ovRuns] of Object.entries(aRes.overCheckpoints)) {
      const ov = Number(ovStr);
      if (!actualOverMap.has(ov)) actualOverMap.set(ov, []);
      actualOverMap.get(ov).push(ovRuns);
    }
    for (const [ovStr, ovRuns] of Object.entries(hRes.overCheckpoints)) {
      const ov = Number(ovStr);
      if (!hypoOverMap.has(ov)) hypoOverMap.set(ov, []);
      hypoOverMap.get(ov).push(ovRuns);
    }
  }

  const actualBranch = summarizeBatch(actualScores, actualAllOuts, target, null, actualWickets);
  const hypotheticalBranch = summarizeBatch(hypoScores, hypoAllOuts, target, actualBranch.median, hypoWickets);

  // Align histograms on identical min/max bins for clean dual-series charting
  const globalMin = Math.min(actualBranch.min, hypotheticalBranch.min);
  const globalMax = Math.max(actualBranch.max, hypotheticalBranch.max);
  const actualHistogram = buildHistogram(actualScores, 12, globalMin, globalMax);
  const hypotheticalHistogram = buildHistogram(hypoScores, 12, globalMin, globalMax);

  const overByOverComparison = [];
  const startCompletedOvers = Math.floor(innBefore.legalBalls / 6);
  for (let ov = 1; ov <= maxOvers; ov += 1) {
    if (ov <= startCompletedOvers) {
      const cumRuns = innBefore.overRuns.slice(0, ov).reduce((s, v) => s + v, 0);
      overByOverComparison.push({
        over: ov,
        historyRuns: cumRuns,
        actualP10: cumRuns,
        actualP50: cumRuns,
        actualP90: cumRuns,
        hypoP10: cumRuns,
        hypoP50: cumRuns,
        hypoP90: cumRuns,
      });
    } else {
      const aVals = (actualOverMap.get(ov) || []).sort((a, b) => a - b);
      const hVals = (hypoOverMap.get(ov) || []).sort((a, b) => a - b);
      overByOverComparison.push({
        over: ov,
        historyRuns: null,
        actualP10: aVals.length ? percentile(aVals, 10) : actualInnAfter.runs,
        actualP50: aVals.length ? percentile(aVals, 50) : actualInnAfter.runs,
        actualP90: aVals.length ? percentile(aVals, 90) : actualInnAfter.runs,
        hypoP10: hVals.length ? percentile(hVals, 10) : hypoInnAfter.runs,
        hypoP50: hVals.length ? percentile(hVals, 50) : hypoInnAfter.runs,
        hypoP90: hVals.length ? percentile(hVals, 90) : hypoInnAfter.runs,
      });
    }
  }

  return {
    mode: 'ball-fork',
    isHypothetical: true,
    disclaimer: 'HYPOTHETICAL COUNTERFACTUAL SIMULATION — NOT A REAL PREDICTION. Real match data, scorecard, and WebSocket feeds are untouched.',
    matchId: frozenMatch.matchId,
    scenarioLabel: `Ball #${targetSeq} (Ov ${targetBall.overDisplay}): ${targetBall.eventType.toUpperCase()} → ${replacementEvent.toUpperCase()}`,
    forkedBall: {
      seq: targetBall.seq,
      innings: inningsNum,
      overDisplay: targetBall.overDisplay,
      batter: targetBall.batter || targetBall.striker,
      bowler: targetBall.bowler,
      replayedPriorBalls: replayedCount,
      scoreBefore: {
        runs: innBefore.runs,
        wickets: innBefore.wickets,
        overs: formatOvers(innBefore.legalBalls),
      },
      actualEventType: targetBall.eventType,
      actualTotalRuns: targetBall.totalRuns ?? targetBall.runs ?? 0,
      actualIsWicket: Boolean(targetBall.isWicket),
      actualScoreAfter: {
        runs: actualInnAfter.runs,
        wickets: actualInnAfter.wickets,
        overs: formatOvers(actualInnAfter.legalBalls),
      },
      hypotheticalEventType: replacementEvent,
      hypotheticalTotalRuns: hypoBranchInit.ballPayload.totalRuns,
      hypotheticalIsWicket: Boolean(hypoBranchInit.ballPayload.isWicket),
      hypotheticalScoreAfter: {
        runs: hypoInnAfter.runs,
        wickets: hypoInnAfter.wickets,
        overs: formatOvers(hypoInnAfter.legalBalls),
      },
    },
    parameters: {
      iterations,
      replacementEvent,
      targetSeq,
    },
    reproducibility: {
      seed,
      iterations,
      simulationVersion: WHAT_IF_SIMULATION_VERSION,
      commonRandomNumbers: true,
    },
    simulationVersion: WHAT_IF_SIMULATION_VERSION,
    actualSnapshot: {
      innings: inningsNum,
      battingTeam: innBefore.battingTeam,
      bowlingTeam: innBefore.bowlingTeam,
      runs: actualInnAfter.runs,
      wickets: actualInnAfter.wickets,
      overs: formatOvers(actualInnAfter.legalBalls),
      legalBalls: actualInnAfter.legalBalls,
      ballsRemaining: Math.max(0, maxLegalBalls - actualInnAfter.legalBalls),
      runRate: calculateRunRate(actualInnAfter.runs, actualInnAfter.legalBalls),
      target,
      linearProjection:
        actualInnAfter.legalBalls > 0
          ? Math.round((actualInnAfter.runs / actualInnAfter.legalBalls) * maxLegalBalls)
          : Math.round(actualBranch.median),
      sourceMatchSeq: frozenMatch.lastSeq,
    },
    baselineSummary: actualBranch,
    hypotheticalSummary: hypotheticalBranch,
    deltaVsBaseline: {
      meanRuns: Number((hypotheticalBranch.mean - actualBranch.mean).toFixed(1)),
      medianRuns: Number((hypotheticalBranch.median - actualBranch.median).toFixed(1)),
      lowerRuns: Number((hypotheticalBranch.p10 - actualBranch.p10).toFixed(1)),
      upperRuns: Number((hypotheticalBranch.p90 - actualBranch.p90).toFixed(1)),
      meanWickets:
        actualBranch.meanWickets !== null && hypotheticalBranch.meanWickets !== null
          ? Number((hypotheticalBranch.meanWickets - actualBranch.meanWickets).toFixed(1))
          : null,
      allOutProbDelta: Number((hypotheticalBranch.allOutProbability - actualBranch.allOutProbability).toFixed(1)),
      targetProbDelta:
        target !== null
          ? Number(((hypotheticalBranch.targetReachProbability || 0) - (actualBranch.targetReachProbability || 0)).toFixed(1))
          : null,
    },
    histogram: hypotheticalHistogram,
    actualHistogram,
    hypotheticalHistogram,
    overByOverComparison,
    overByOverPercentiles: overByOverComparison.map((row) => ({
      over: row.over,
      actual: row.historyRuns,
      p10: row.hypoP10,
      p50: row.hypoP50,
      p90: row.hypoP90,
    })),
    immutableProof: {
      persisted: false,
      wsBroadcasted: false,
      sourceMatchSeq: frozenMatch.lastSeq,
      note: 'Independent simulation branch — real match history, scorecard, and WebSocket events were never modified.',
    },
  };
}

/**
 * Slider-based scenario What-If Monte Carlo Engine (kept for full backward compatibility).
 * Works ONLY on a cloned immutable snapshot — NEVER touches MongoDB or live match state.
 */
const PITCH_MODIFIERS = {
  balanced: { agg: 1.0, wkt: 1.0, bnd: 1.0, label: 'Balanced Deck' },
  batting: { agg: 1.14, wkt: 0.84, bnd: 1.24, label: 'Flat Batting Track' },
  bowling: { agg: 0.88, wkt: 1.26, bnd: 0.82, label: 'Green Seamer' },
  spin: { agg: 0.86, wkt: 1.18, bnd: 0.78, label: 'Dry Turning Pitch' },
};

const BOWLING_MODIFIERS = {
  balanced: { agg: 1.0, wkt: 1.0, bnd: 1.0, label: 'Standard Rotation' },
  yorkers: { agg: 0.84, wkt: 1.14, bnd: 0.76, label: 'Death Yorkers' },
  bouncers: { agg: 1.08, wkt: 1.28, bnd: 1.14, label: 'Short / Hard Lengths' },
  'spin-choke': { agg: 0.82, wkt: 1.1, bnd: 0.72, label: 'Spin Choke' },
};

export function runWhatIfSimulation(matchSnapshot, params = {}) {
  const frozen = structuredClone(matchSnapshot);
  const inn = frozen.innings[frozen.currentInnings - 1] || frozen.innings[0];
  const maxOvers = frozen.maxOvers || 20;
  const maxLegalBalls = maxOvers * 6;

  const pitchKey = PITCH_MODIFIERS[params.pitchCondition] ? params.pitchCondition : 'balanced';
  const bowlKey = BOWLING_MODIFIERS[params.bowlingPlan] ? params.bowlingPlan : 'balanced';
  const pitch = PITCH_MODIFIERS[pitchKey];
  const bowl = BOWLING_MODIFIERS[bowlKey];

  const iterations = Math.min(5000, Math.max(100, Number.parseInt(params.iterations ?? 1000, 10) || 1000));
  const aggressiveness = Math.min(1.8, Math.max(0.5, Number(params.aggressiveness ?? 1.15)));
  const wicketRisk = Math.min(2.0, Math.max(0.5, Number(params.wicketRisk ?? 1.0)));
  const boundaryBoost = Math.min(2.0, Math.max(0.5, Number(params.boundaryBoost ?? 1.0)));
  const extraWickets = Math.min(8, Math.max(0, Number.parseInt(params.extraWickets ?? 0, 10) || 0));
  const runsDelta = Math.min(80, Math.max(-40, Number.parseInt(params.runsDelta ?? 0, 10) || 0));

  const effectiveAgg = Math.min(2.2, Math.max(0.45, aggressiveness * pitch.agg * bowl.agg));
  const effectiveWkt = Math.min(2.4, Math.max(0.45, wicketRisk * pitch.wkt * bowl.wkt));
  const effectiveBnd = Math.min(2.4, Math.max(0.45, boundaryBoost * pitch.bnd * bowl.bnd));

  // Optional custom remaining overs horizon (clamped safely to 1..maxOvers)
  const customRemOvers =
    Number.isFinite(Number(params.remainingOvers)) && params.remainingOvers > 0
      ? Math.min(maxOvers, Math.max(1, Number.parseInt(String(params.remainingOvers), 10)))
      : null;
  const simMaxLegalBalls =
    customRemOvers !== null
      ? Math.min(maxLegalBalls, inn.legalBalls + customRemOvers * 6)
      : maxLegalBalls;

  const startRuns = Math.max(0, inn.runs + runsDelta);
  const startWickets = Math.min(10, inn.wickets + extraWickets);
  const startLegalBalls = inn.legalBalls;
  const target = inn.target ?? null;

  const baseSeed = Number.parseInt(params.seed, 10) || (frozen.lastSeq + 1) * 7919 + iterations;

  const baselineScores = [];
  const baselineWickets = [];
  let baselineAllOuts = 0;
  for (let i = 0; i < iterations; i += 1) {
    const res = simulateSingleInnings({
      startRuns: inn.runs,
      startWickets: inn.wickets,
      startLegalBalls,
      maxLegalBalls: simMaxLegalBalls,
      target,
      aggressiveness: 1.0,
      wicketRisk: 1.0,
      boundaryBoost: 1.0,
      rng: mulberry32((baseSeed + i * 7919) >>> 0),
    });
    baselineScores.push(res.finalRuns);
    baselineWickets.push(res.finalWickets);
    if (res.finalWickets >= 10) baselineAllOuts += 1;
  }
  const baselineSummary = summarizeBatch(baselineScores, baselineAllOuts, target, null, baselineWickets);

  const scenarioScores = [];
  const scenarioWickets = [];
  const overBuckets = new Map();
  let allOutCount = 0;

  for (let i = 0; i < iterations; i += 1) {
    const res = simulateSingleInnings({
      startRuns,
      startWickets,
      startLegalBalls,
      maxLegalBalls: simMaxLegalBalls,
      target,
      aggressiveness: effectiveAgg,
      wicketRisk: effectiveWkt,
      boundaryBoost: effectiveBnd,
      rng: mulberry32((baseSeed + i * 7919) >>> 0),
    });
    scenarioScores.push(res.finalRuns);
    scenarioWickets.push(res.finalWickets);
    if (res.finalWickets >= 10) allOutCount += 1;

    for (const [ovStr, ovRuns] of Object.entries(res.overCheckpoints)) {
      const ov = Number(ovStr);
      if (!overBuckets.has(ov)) overBuckets.set(ov, []);
      overBuckets.get(ov).push(ovRuns);
    }
  }

  const hypotheticalSummary = summarizeBatch(scenarioScores, allOutCount, target, baselineSummary.median, scenarioWickets);
  const globalMin = Math.min(baselineSummary.min, hypotheticalSummary.min);
  const globalMax = Math.max(baselineSummary.max, hypotheticalSummary.max);
  const actualHistogram = buildHistogram(baselineScores, 12, globalMin, globalMax);
  const hypotheticalHistogram = buildHistogram(scenarioScores, 12, globalMin, globalMax);

  const overByOverPercentiles = [];
  for (let ov = 1; ov <= maxOvers; ov += 1) {
    if (ov <= Math.floor(startLegalBalls / 6)) {
      overByOverPercentiles.push({
        over: ov,
        actual: inn.overRuns.slice(0, ov).reduce((a, b) => a + b, 0),
        p10: null,
        p50: null,
        p90: null,
      });
    } else if (overBuckets.has(ov)) {
      const vals = overBuckets.get(ov).sort((a, b) => a - b);
      overByOverPercentiles.push({
        over: ov,
        actual: null,
        p10: percentile(vals, 10),
        p50: percentile(vals, 50),
        p90: percentile(vals, 90),
      });
    }
  }

  const currentProjected =
    inn.legalBalls > 0 ? Math.round((inn.runs / inn.legalBalls) * maxLegalBalls) : Math.round(baselineSummary.median);

  return {
    mode: 'scenario',
    isHypothetical: true,
    disclaimer: 'HYPOTHETICAL SCENARIO SIMULATION — NOT A REAL PREDICTION. Real match data is untouched.',
    matchId: frozen.matchId,
    scenarioLabel: params.label || 'Custom What-If Scenario',
    parameters: {
      iterations,
      aggressiveness,
      wicketRisk,
      boundaryBoost,
      extraWickets,
      runsDelta,
      pitchCondition: pitchKey,
      bowlingPlan: bowlKey,
      remainingOvers: customRemOvers,
    },
    reproducibility: {
      seed: baseSeed,
      iterations,
      simulationVersion: WHAT_IF_SIMULATION_VERSION,
      commonRandomNumbers: true,
    },
    simulationVersion: WHAT_IF_SIMULATION_VERSION,
    actualSnapshot: {
      innings: inn.number,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: formatOvers(inn.legalBalls),
      legalBalls: inn.legalBalls,
      ballsRemaining: Math.max(0, maxLegalBalls - inn.legalBalls),
      runRate: calculateRunRate(inn.runs, inn.legalBalls),
      target,
      linearProjection: currentProjected,
      sourceMatchSeq: frozen.lastSeq,
    },
    baselineSummary,
    hypotheticalSummary,
    deltaVsBaseline: {
      meanRuns: Number((hypotheticalSummary.mean - baselineSummary.mean).toFixed(1)),
      medianRuns: Number((hypotheticalSummary.median - baselineSummary.median).toFixed(1)),
      lowerRuns: Number((hypotheticalSummary.p10 - baselineSummary.p10).toFixed(1)),
      upperRuns: Number((hypotheticalSummary.p90 - baselineSummary.p90).toFixed(1)),
      meanWickets:
        baselineSummary.meanWickets !== null && hypotheticalSummary.meanWickets !== null
          ? Number((hypotheticalSummary.meanWickets - baselineSummary.meanWickets).toFixed(1))
          : null,
      allOutProbDelta: Number((hypotheticalSummary.allOutProbability - baselineSummary.allOutProbability).toFixed(1)),
      targetProbDelta:
        target !== null
          ? Number(((hypotheticalSummary.targetReachProbability || 0) - (baselineSummary.targetReachProbability || 0)).toFixed(1))
          : null,
    },
    histogram: hypotheticalHistogram,
    actualHistogram,
    hypotheticalHistogram,
    overByOverPercentiles,
    immutableProof: {
      persisted: false,
      wsBroadcasted: false,
      sourceMatchSeq: frozen.lastSeq,
      note: 'Real match state and sequence counters were never modified.',
    },
  };
}
