import { formatOvers } from './cricketEngine.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function logistic(x) {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Computes transparent, model-based win probability strictly from live match state.
 * Clearly labeled as a statistical estimate (not guaranteed outcome).
 */
export function computeWinProbability(match) {
  const inn = match?.innings?.[match.currentInnings - 1] || match?.innings?.[0];
  if (!inn) {
    return { battingTeam: '', bowlingTeam: '', battingWinPct: 50, bowlingWinPct: 50, basis: 'No active innings' };
  }

  const maxLegalBalls = (match.maxOvers || 20) * 6;
  const ballsRem = Math.max(0, maxLegalBalls - (inn.legalBalls || 0));
  const wktsInHand = Math.max(0, 10 - (inn.wickets || 0));
  const resourceFactor = (ballsRem / maxLegalBalls) * 0.65 + (wktsInHand / 10) * 0.35;

  if (match.status === 'completed') {
    const first = match.innings[0];
    const chased = inn.runs >= (inn.target ?? (first?.runs || 0) + 1);
    const tied = inn.runs === first?.runs;
    const batPct = tied ? 50 : chased ? 100 : 0;
    return {
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      battingWinPct: batPct,
      bowlingWinPct: 100 - batPct,
      parScore: inn.target ?? first?.runs ?? 0,
      basis: 'Match completed (final result)',
    };
  }

  if (inn.number === 2 && inn.target !== null) {
    const runsNeeded = Math.max(0, inn.target - inn.runs);
    if (runsNeeded === 0) {
      return {
        battingTeam: inn.battingTeam,
        bowlingTeam: inn.bowlingTeam,
        battingWinPct: 100,
        bowlingWinPct: 0,
        parScore: inn.target,
        basis: 'Target chased',
      };
    }
    if (ballsRem === 0 || wktsInHand === 0) {
      return {
        battingTeam: inn.battingTeam,
        bowlingTeam: inn.bowlingTeam,
        battingWinPct: 0,
        bowlingWinPct: 100,
        parScore: inn.target,
        basis: 'Innings exhausted',
      };
    }

    const rrr = (runsNeeded * 6) / ballsRem;
    const crr = inn.legalBalls > 0 ? (inn.runs * 6) / inn.legalBalls : 7.5;
    // Resource-adjusted chase advantage model
    const x = (wktsInHand - 4.2) * 0.28 + (8.8 - rrr) * 0.42 + (crr - rrr) * 0.12 + (resourceFactor - 0.35) * 0.8;
    const batPct = Math.round(clamp(logistic(x) * 100, 3, 97));
    return {
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      battingWinPct: batPct,
      bowlingWinPct: 100 - batPct,
      parScore: inn.target,
      requiredRunRate: Number(rrr.toFixed(2)),
      basis: 'Chase resource logistic model (target, balls remaining, wickets in hand, RRR)',
    };
  }

  // First innings: compare current projected pace & wickets against T20 par (~8.5 rpo)
  const parRpo = match.format === 'T10' ? 9.8 : match.format === 'ODI' ? 5.6 : 8.5;
  const parTotal = Math.round(parRpo * (match.maxOvers || 20));
  const crr = inn.legalBalls > 0 ? (inn.runs * 6) / inn.legalBalls : parRpo;
  const expectedFinal = inn.legalBalls > 0
    ? inn.runs + (ballsRem / 6) * (0.45 * crr + 0.55 * parRpo) * (0.72 + (wktsInHand / 10) * 0.32)
    : parTotal;
  const deltaVsPar = expectedFinal - parTotal;
  const batPct = Math.round(clamp(logistic(deltaVsPar / 22) * 100, 12, 88));

  return {
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    battingWinPct: batPct,
    bowlingWinPct: 100 - batPct,
    parScore: parTotal,
    projectedScore: Math.round(expectedFinal),
    basis: `1st innings par-resource model (par ${parTotal} at ${parRpo} rpo)`,
  };
}

/**
 * Estimates next-over bucket probabilities (0-5, 6-10, 11+) and wicket probability
 * using phase-aware weights blended with real recent match tempo.
 */
export function computeNextOverForecast(match, currentRoundBalls = []) {
  const inn = match?.innings?.[match.currentInnings - 1] || match?.innings?.[0];
  if (!inn) return null;

  const maxOvers = match.maxOvers || 20;
  const completedOvers = Math.floor((inn.legalBalls || 0) / 6);
  const nextOver = Math.min(maxOvers, completedOvers + 1);
  const progress = nextOver / maxOvers;
  const isPowerplay = nextOver <= Math.min(6, Math.ceil(maxOvers * 0.3));
  const isDeath = progress >= 0.78;

  // Base phase probabilities derived from the simulator's scoring dynamics
  let expectedPerOver = isDeath ? 10.6 : isPowerplay ? 8.4 : 7.8;
  let wicketProb = isDeath ? 29 : isPowerplay ? 18 : 16;

  // Blend in real current-innings recent tempo if enough balls exist
  const innBalls = currentRoundBalls.filter((b) => b.innings === inn.number && b.isLegal);
  if (innBalls.length >= 6) {
    const recent12 = innBalls.slice(-12);
    const recentRuns = recent12.reduce((s, b) => s + (b.totalRuns ?? b.runs ?? 0), 0);
    const recentRpo = (recentRuns * 6) / recent12.length;
    expectedPerOver = expectedPerOver * 0.55 + recentRpo * 0.45;
  }

  // Soft wicket pressure adjustment
  if (inn.wickets >= 7) {
    expectedPerOver *= 0.84;
    wicketProb += 8;
  } else if (inn.wickets <= 2 && isDeath) {
    expectedPerOver += 1.4;
  }

  // Bucket probabilities via smooth shifted logistic around thresholds 5.5 and 10.5
  const spread = 2.6;
  const pLow = clamp(logistic((5.5 - expectedPerOver) / spread), 0.08, 0.78);
  const pHigh = clamp(logistic((expectedPerOver - 10.5) / spread), 0.08, 0.78);
  const rawMid = Math.max(0.14, 1 - pLow - pHigh);
  const norm = pLow + rawMid + pHigh;

  const pct05 = Math.round((pLow / norm) * 100);
  const pct11 = Math.round((pHigh / norm) * 100);
  const pct610 = Math.max(0, 100 - pct05 - pct11);

  // Projected final score range (p20 - p50 - p80)
  const ballsRem = Math.max(0, maxOvers * 6 - (inn.legalBalls || 0));
  const oversRem = ballsRem / 6;
  const wktsInHand = Math.max(0, 10 - (inn.wickets || 0));
  const staminaFactor = 0.65 + (wktsInHand / 10) * 0.38;
  const expectedAdd = oversRem * expectedPerOver * staminaFactor;
  const spreadRuns = Math.sqrt(Math.max(1, oversRem)) * 6.8;

  const mid = Math.round(inn.runs + expectedAdd);
  const low = Math.max(inn.runs, Math.round(mid - spreadRuns));
  const high = Math.round(mid + spreadRuns);

  return {
    innings: inn.number,
    targetOver: inn.openPredictionOver ?? nextOver,
    phase: isDeath ? 'Death Overs' : isPowerplay ? 'Powerplay' : 'Middle Overs',
    expectedRuns: Number(expectedPerOver.toFixed(1)),
    wicketProbabilityPct: Math.round(clamp(wicketProb, 5, 55)),
    buckets: [
      { bucket: '0-5', label: '0–5 Runs', probabilityPct: pct05 },
      { bucket: '6-10', label: '6–10 Runs', probabilityPct: pct610 },
      { bucket: '11+', label: '11+ Runs', probabilityPct: pct11 },
    ],
    projectedRange: {
      low,
      expected: mid,
      high,
    },
    modelNote: 'Estimated from phase-aware scoring weights blended with real recent-over run rate.',
  };
}

/**
 * Computes real Player Impact leaderboard (batters + bowlers) from stored match stats.
 */
export function computePlayerImpact(match) {
  const inn = match?.innings?.[match.currentInnings - 1] || match?.innings?.[0];
  if (!inn) return { batters: [], bowlers: [] };

  const batters = (inn.batterStats || [])
    .filter((b) => b.balls > 0 || b.runs > 0)
    .map((b) => {
      const strikeRate = b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0;
      const impactScore = Math.round(b.runs * 1.4 + b.fours * 1.5 + b.sixes * 2.5 + (b.balls >= 6 ? Math.max(-6, (strikeRate - 110) * 0.12) : 0));
      return {
        name: b.name,
        team: b.team || inn.battingTeam,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate,
        isOut: Boolean(b.isOut),
        dismissal: b.dismissal || '',
        impactScore,
      };
    })
    .sort((a, b) => b.impactScore - a.impactScore || b.runs - a.runs)
    .slice(0, 6);

  const bowlers = (inn.bowlerStats || [])
    .filter((b) => b.legalBalls > 0 || b.runsConceded > 0)
    .map((b) => {
      const economy = b.legalBalls > 0 ? Number(((b.runsConceded * 6) / b.legalBalls).toFixed(2)) : 0;
      const impactScore = Math.round(b.wickets * 22 + Math.max(-10, (9.0 - economy) * 2.4) + (b.legalBalls / 6) * 1.5);
      return {
        name: b.name,
        team: b.team || inn.bowlingTeam,
        overs: formatOvers(b.legalBalls),
        runsConceded: b.runsConceded,
        wickets: b.wickets,
        economy,
        impactScore,
      };
    })
    .sort((a, b) => b.impactScore - a.impactScore || b.wickets - a.wickets)
    .slice(0, 6);

  return { batters, bowlers };
}

/**
 * Computes per-over momentum series strictly from real stored balls and innings overRuns.
 */
export function computeMomentumSeries(match, currentRoundBalls = []) {
  const inn = match?.innings?.[match.currentInnings - 1] || match?.innings?.[0];
  if (!inn) return [];

  const wicketsByOver = new Map();
  const boundariesByOver = new Map();
  for (const b of currentRoundBalls) {
    if (b.innings !== inn.number) continue;
    const ov = b.overNumber ?? b.over ?? 1;
    if (b.isWicket) wicketsByOver.set(ov, (wicketsByOver.get(ov) || 0) + 1);
    if (b.eventType === 'four' || b.eventType === 'six') {
      boundariesByOver.set(ov, (boundariesByOver.get(ov) || 0) + 1);
    }
  }

  let cumulative = 0;
  return (inn.overRuns || []).map((runs, idx) => {
    const over = idx + 1;
    cumulative += runs;
    const wickets = wicketsByOver.get(over) || 0;
    const boundaries = boundariesByOver.get(over) || 0;
    // Positive = batting dominance; negative = bowling pressure (wickets/low runs)
    const momentum = Number(((runs - 8) * 1.15 + boundaries * 1.5 - wickets * 6.5).toFixed(1));
    return {
      over,
      runs,
      cumulativeRuns: cumulative,
      wickets,
      boundaries,
      momentum,
      runRate: Number((cumulative / over).toFixed(2)),
    };
  });
}

/**
 * Verifies monotonic sequence integrity across persisted match ball events.
 */
export function auditSequenceIntegrity(ballsAsc = []) {
  let gaps = 0;
  let duplicates = 0;
  let outOfOrder = 0;
  const gapRanges = [];
  const seen = new Set();

  for (let i = 0; i < ballsAsc.length; i += 1) {
    const seq = ballsAsc[i].seq;
    if (seen.has(seq)) duplicates += 1;
    seen.add(seq);

    if (i > 0) {
      const prev = ballsAsc[i - 1].seq;
      if (seq < prev) {
        outOfOrder += 1;
      } else if (seq > prev + 1) {
        gaps += seq - prev - 1;
        if (gapRanges.length < 5) {
          gapRanges.push({ from: prev + 1, to: seq - 1 });
        }
      }
    }
  }

  const firstSeq = ballsAsc.length ? ballsAsc[0].seq : 0;
  const lastSeq = ballsAsc.length ? ballsAsc[ballsAsc.length - 1].seq : 0;

  return {
    totalInspected: ballsAsc.length,
    firstSeq,
    lastSeq,
    monotonic: outOfOrder === 0 && duplicates === 0,
    gaps,
    duplicates,
    outOfOrder,
    gapRanges,
  };
}

/**
 * Computes the exact current unbroken partnership strictly from persisted MongoDB ball records.
 */
export function computeCurrentPartnership(match, ballsAsc = []) {
  const inn = match?.innings?.[match.currentInnings - 1] || match?.innings?.[0];
  if (!inn) return null;

  const innBalls = ballsAsc.filter((b) => b.innings === inn.number);
  let lastWicketIdx = -1;
  for (let i = innBalls.length - 1; i >= 0; i -= 1) {
    if (innBalls[i].isWicket) {
      lastWicketIdx = i;
      break;
    }
  }

  const standBalls = innBalls.slice(lastWicketIdx + 1);
  let runs = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  for (const b of standBalls) {
    runs += b.totalRuns ?? b.runs ?? 0;
    if (b.isLegal) legalBalls += 1;
    if (b.eventType === 'four') fours += 1;
    if (b.eventType === 'six') sixes += 1;
  }

  return {
    runs,
    balls: legalBalls,
    fours,
    sixes,
    runRate: legalBalls > 0 ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0,
    batters: [inn.striker || '—', inn.nonStriker || '—'],
    sinceSeq: standBalls.length > 0 ? standBalls[0].seq : 0,
  };
}

