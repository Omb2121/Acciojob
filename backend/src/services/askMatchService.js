import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { calculateRunRate, formatOvers } from './cricketEngine.js';
import { generateGroundedAnswer } from './aiService.js';

const UNSUPPORTED_PATTERNS = [
  /\b(weather|rain|temperature|humidity|forecast|pitch report tomorrow)\b/i,
  /\b(salary|net worth|contract|income|wife|girlfriend|age|height|birthday|biography|career|world cup|ipl history|test match|last year|2019|2023|2024|2025)\b/i,
  /\b(stock|crypto|bitcoin|recipe|capital of|president|prime minister|election|code|python|javascript|homework)\b/i,
  /\b(who will definitely win|guarantee|fix|rigged|betting tip|odds|dream11|fantasy team)\b/i,
  /\b(other match|tomorrow'?s match|next match schedule|tickets|stadium address|parking)\b/i,
];

const SUPPORTED_HINT_PATTERNS = [
  /\b(score|run|runs|wicket|wickets|over|overs|ball|balls|crr|run rate|required|rrr|target|chase|lead|trail)\b/i,
  /\b(extra|extras|wide|wides|no.?ball|bye|leg.?bye|boundary|boundaries|four|fours|six|sixes|dot)\b/i,
  /\b(bat|batter|batsman|batsmen|strike|striker|non.?striker|top scorer|leading|highest|scorecard)\b/i,
  /\b(bowl|bowler|bowlers|economy|conceded|spell|fall of wicket|fow)\b/i,
  /\b(last|recent|summary|status|happening|update|match|inning|innings|powerplay|phase|project|projected|seq|sequence|team|who is batting|who is bowling|partnership|win|stats?|statistics?|strike rate|sr|figures?)\b/i,
];

function classifyQuestion(question) {
  const q = String(question || '').trim();
  if (q.length < 3) {
    return { supported: false, reason: 'Please ask a specific question about the current match.' };
  }
  for (const rx of UNSUPPORTED_PATTERNS) {
    if (rx.test(q)) {
      return {
        supported: false,
        reason: 'I can only answer questions backed by live ball-by-ball data stored in MongoDB for this match. Off-match trivia, external history, weather, career stats, and guaranteed predictions are outside the database.',
      };
    }
  }
  const hasMatchHint = SUPPORTED_HINT_PATTERNS.some((rx) => rx.test(q));
  if (!hasMatchHint) {
    return {
      supported: false,
      reason: 'That question does not match any statistics tracked in this match database. Try asking about the score, run rate, wickets, extras, boundaries, top batters, top bowlers, or recent overs.',
    };
  }
  return { supported: true, reason: '' };
}

/**
 * Computes ALL authoritative facts directly from MongoDB (`Match` + `Ball`).
 */
export async function computeMatchFacts(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const balls = await Ball.find({ matchId }).sort({ seq: 1 }).lean();
  const activeInn = match.innings[match.currentInnings - 1] || match.innings[0];
  const currentCycle = match.seasonRound ?? 1;
  // Filter to the current round/cycle so prior demo rounds never pollute live stats
  const cycleBalls = balls.filter((b) => (b.cycle ?? b.seasonRound ?? currentCycle) === currentCycle);
  const innBalls = cycleBalls.filter((b) => b.innings === activeInn.number);

  // Recompute directly from persisted Ball records to guarantee database truth
  const computedRuns = innBalls.reduce((sum, b) => sum + (b.totalRuns || 0), 0);
  const computedWickets = innBalls.reduce((sum, b) => sum + (b.isWicket ? 1 : 0), 0);
  const computedLegalBalls = innBalls.reduce((sum, b) => sum + (b.isLegal ? 1 : 0), 0);
  const computedFours = innBalls.filter((b) => b.eventType === 'four').length;
  const computedSixes = innBalls.filter((b) => b.eventType === 'six').length;
  const computedDots = innBalls.filter((b) => b.isLegal && b.totalRuns === 0 && !b.isWicket).length;

  const extras = {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
  };
  for (const b of innBalls) {
    extras.total += b.extraRuns || 0;
    if (b.extraType === 'wide') extras.wides += b.extraRuns || 0;
    if (b.extraType === 'noball') extras.noBalls += b.extraRuns || 0;
    if (b.extraType === 'bye') extras.byes += b.extraRuns || 0;
    if (b.extraType === 'legbye') extras.legByes += b.extraRuns || 0;
  }

  // Over-by-over breakdown
  const overMap = new Map();
  for (const b of innBalls) {
    const cur = overMap.get(b.overNumber) || { over: b.overNumber, runs: 0, wickets: 0, balls: 0 };
    cur.runs += b.totalRuns || 0;
    if (b.isWicket) cur.wickets += 1;
    if (b.isLegal) cur.balls += 1;
    overMap.set(b.overNumber, cur);
  }
  const overBreakdown = Array.from(overMap.values()).sort((a, b) => a.over - b.over);
  const highestOver = overBreakdown.length
    ? overBreakdown.reduce((best, cur) => (cur.runs > best.runs ? cur : best), overBreakdown[0])
    : null;
  const lastOver = overBreakdown.length ? overBreakdown[overBreakdown.length - 1] : null;

  const powerplayBalls = innBalls.filter((b) => b.overNumber <= 6);
  const powerplayRuns = powerplayBalls.reduce((s, b) => s + (b.totalRuns || 0), 0);
  const powerplayWickets = powerplayBalls.reduce((s, b) => s + (b.isWicket ? 1 : 0), 0);

  // Full batter & bowler statistics computed directly from match records
  const allBatters = (activeInn.batterStats || [])
    .slice()
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0,
      fours: b.fours,
      sixes: b.sixes,
      isOut: b.isOut,
      dismissal: b.dismissal || '',
    }));

  const allBowlers = (activeInn.bowlerStats || [])
    .slice()
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
    .map((b) => ({
      name: b.name,
      overs: formatOvers(b.legalBalls),
      runsConceded: b.runsConceded,
      wickets: b.wickets,
      economy: b.legalBalls > 0 ? Number(((b.runsConceded * 6) / b.legalBalls).toFixed(2)) : 0,
    }));

  const topBatters = allBatters.slice(0, 5);
  const topBowlers = allBowlers.slice(0, 5);

  const recentBalls = innBalls.slice(-6).map((b) => ({
    seq: b.seq,
    over: b.overDisplay,
    event: b.eventType,
    runs: b.totalRuns,
    summary: b.summaryText,
  }));

  const maxLegalBalls = (match.maxOvers || 20) * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - computedLegalBalls);
  const crr = calculateRunRate(computedRuns, computedLegalBalls);
  const rrr =
    activeInn.target !== null && ballsRemaining > 0
      ? Number(((Math.max(0, activeInn.target - computedRuns) * 6) / ballsRemaining).toFixed(2))
      : null;

  return {
    matchId: match.matchId,
    title: match.title,
    status: match.status,
    resultText: match.resultText,
    totalBallsRecorded: balls.length,
    seqRange: {
      first: balls.length ? balls[0].seq : 0,
      last: balls.length ? balls[balls.length - 1].seq : 0,
    },
    currentInnings: activeInn.number,
    battingTeam: activeInn.battingTeam,
    bowlingTeam: activeInn.bowlingTeam,
    score: `${computedRuns}/${computedWickets}`,
    runs: computedRuns,
    wickets: computedWickets,
    overs: formatOvers(computedLegalBalls),
    legalBalls: computedLegalBalls,
    ballsRemaining,
    runRate: crr,
    target: activeInn.target,
    runsNeeded: activeInn.target !== null ? Math.max(0, activeInn.target - computedRuns) : null,
    requiredRunRate: rrr,
    projectedScoreAtCRR: computedLegalBalls > 0 ? Math.round((computedRuns / computedLegalBalls) * maxLegalBalls) : 0,
    fours: computedFours,
    sixes: computedSixes,
    dotBalls: computedDots,
    extras,
    striker: activeInn.striker,
    nonStriker: activeInn.nonStriker,
    currentBowler: activeInn.currentBowler,
    powerplay: { runs: powerplayRuns, wickets: powerplayWickets },
    highestOver,
    lastOver,
    overBreakdown,
    allBatters,
    allBowlers,
    topBatters,
    topBowlers,
    recentBalls,
  };
}

function findOverQuery(question, overBreakdown) {
  const m = String(question || '').match(/\bover\s+(\d+)\b/i);
  if (!m) return null;
  const ovNum = Number.parseInt(m[1], 10);
  const found = (overBreakdown || []).find((o) => o.over === ovNum);
  return { ovNum, found: found || null };
}

function findBatterInQuestion(question, allBatters) {
  const qLower = String(question || '').toLowerCase();
  for (const b of allBatters || []) {
    const surname = b.name.split(' ').pop()?.toLowerCase() || '';
    if (qLower.includes(b.name.toLowerCase()) || (surname.length >= 4 && qLower.includes(surname))) {
      return b;
    }
  }
  return null;
}

function extractUnknownNamedPlayer(question, facts) {
  const patterns = [
    /how many runs (?:did|has) ([A-Za-z. ]{3,32}?) (?:score|scored|make|made)/i,
    /how many wickets (?:did|has) ([A-Za-z. ]{3,32}?) (?:take|taken|get|got)/i,
    /stats? (?:for|of) ([A-Za-z. ]{3,32}?)(?:\?|$)/i,
  ];
  let candidate = null;
  for (const rx of patterns) {
    const m = String(question || '').match(rx);
    if (m?.[1]) {
      candidate = m[1].trim();
      break;
    }
  }
  if (!candidate) return null;
  const cLower = candidate.toLowerCase();
  const knownNames = [
    ...(facts.allBatters || []).map((b) => b.name),
    ...(facts.allBowlers || []).map((b) => b.name),
    facts.battingTeam,
    facts.bowlingTeam,
  ]
    .filter(Boolean)
    .map((n) => n.toLowerCase());

  const matchedKnown = knownNames.some((n) => {
    const last = n.split(' ').pop();
    return n === cLower || n.includes(cLower) || cLower.includes(n) || (last && last.length >= 4 && cLower.includes(last));
  });
  if (matchedKnown) return null;
  if (/^(the|this|our|their|ind|aus|india|australia|team)$/i.test(cLower)) return null;
  return candidate;
}

function buildDeterministicFactAnswer(question, facts) {
  const q = question.toLowerCase();

  if (facts.totalBallsRecorded === 0) {
    return `No deliveries have been recorded yet for ${facts.title}. The match is ready to begin at 0/0 (0.0 overs).`;
  }

  // Specific over lookup (e.g. "How many runs in over 2?")
  const overQuery = findOverQuery(question, facts.overBreakdown);
  if (overQuery) {
    if (!overQuery.found) {
      return `Over ${overQuery.ovNum} has not been bowled yet in innings ${facts.currentInnings}.`;
    }
    return `In over ${overQuery.found.over}, ${facts.battingTeam} scored ${overQuery.found.runs} run(s) and lost ${overQuery.found.wickets} wicket(s) (${overQuery.found.balls} legal ball(s)).`;
  }

  // Specific batter stats lookup
  const batter = findBatterInQuestion(question, facts.allBatters);
  if (batter) {
    const status = batter.isOut ? `out (${batter.dismissal || 'dismissed'})` : 'not out';
    return `${batter.name} has scored ${batter.runs} runs off ${batter.balls} balls (SR ${batter.strikeRate}, ${batter.fours} fours, ${batter.sixes} sixes) — ${status}.`;
  }

  if (q.includes('extra') || q.includes('wide') || q.includes('no ball') || q.includes('noball') || q.includes('bye')) {
    return `${facts.battingTeam} have received ${facts.extras.total} extras in innings ${facts.currentInnings}: ${facts.extras.wides} wides, ${facts.extras.noBalls} no-balls, ${facts.extras.byes} byes, and ${facts.extras.legByes} leg byes (from balls seq #${facts.seqRange.first}–#${facts.seqRange.last}).`;
  }

  if (q.includes('boundar') || q.includes('four') || q.includes('six')) {
    const boundaryRuns = facts.fours * 4 + facts.sixes * 6;
    return `${facts.battingTeam} have hit ${facts.fours} fours and ${facts.sixes} sixes (${boundaryRuns} boundary runs) out of ${facts.runs} total runs, alongside ${facts.dotBalls} dot balls.`;
  }

  if (q.includes('bowl') || q.includes('economy') || q.includes('spell')) {
    if (!facts.topBowlers.length) return `No bowling spells recorded yet.`;
    const lead = facts.topBowlers[0];
    return `Current bowler: ${facts.currentBowler}. Leading wicket-taker is ${lead.name} with ${lead.wickets}/${lead.runsConceded} in ${lead.overs} overs (econ ${lead.economy}).`;
  }

  if (q.includes('bat') || q.includes('scorer') || q.includes('striker') || q.includes('leading') || q.includes('highest score')) {
    if (!facts.topBatters.length) return `No batting stats recorded yet.`;
    const top = facts.topBatters[0];
    return `Currently at the crease: ${facts.striker} and ${facts.nonStriker}. Top scorer is ${top.name} with ${top.runs} (${top.balls}b, SR ${top.strikeRate}, ${top.fours}x4, ${top.sixes}x6).`;
  }

  if (q.includes('powerplay')) {
    return `In the powerplay (overs 1–6), ${facts.battingTeam} scored ${facts.powerplay.runs}/${facts.powerplay.wickets}. Current score is ${facts.score} (${facts.overs} ov, CRR ${facts.runRate}).`;
  }

  if (q.includes('highest over') || q.includes('best over') || q.includes('most expensive')) {
    if (!facts.highestOver) return `No completed overs recorded yet.`;
    return `The highest-scoring over so far is over ${facts.highestOver.over}, which produced ${facts.highestOver.runs} runs and ${facts.highestOver.wickets} wicket(s).`;
  }

  if (q.includes('last over') || q.includes('recent') || q.includes('last ball')) {
    const recentSummary = facts.recentBalls.map((b) => `${b.over}: ${b.event}(${b.runs})`).join(', ');
    if (q.includes('last over') && facts.lastOver) {
      return `In the last over (over ${facts.lastOver.over}), ${facts.battingTeam} scored ${facts.lastOver.runs} run(s) and lost ${facts.lastOver.wickets} wicket(s) across ${facts.lastOver.balls} legal ball(s). Score is ${facts.score} after ${facts.overs} overs (CRR ${facts.runRate}).`;
    }
    return `Most recent deliveries: ${recentSummary}. Score is ${facts.score} after ${facts.overs} overs (CRR ${facts.runRate}).`;
  }

  if (q.includes('run rate') || q.includes('crr') || q.includes('required') || q.includes('rrr') || q.includes('target') || q.includes('chase')) {
    if (facts.target !== null) {
      return `${facts.battingTeam} are ${facts.score} (${facts.overs} ov), needing ${facts.runsNeeded} runs from ${facts.ballsRemaining} balls to reach ${facts.target}. CRR is ${facts.runRate}, RRR is ${facts.requiredRunRate ?? 'N/A'}.`;
    }
    return `Current run rate is ${facts.runRate} (${facts.score} in ${facts.overs} overs), projecting roughly ${facts.projectedScoreAtCRR} at the current pace.`;
  }

  const chaseClause =
    facts.target !== null
      ? ` Target is ${facts.target} (${facts.runsNeeded} needed from ${facts.ballsRemaining} balls, RRR ${facts.requiredRunRate ?? 'N/A'}).`
      : ` Projected total at current pace: ${facts.projectedScoreAtCRR}.`;

  return `${facts.title} — ${facts.battingTeam} are ${facts.score} in ${facts.overs} overs (CRR ${facts.runRate}).${chaseClause} Top scorer: ${facts.topBatters[0]?.name || 'N/A'} (${facts.topBatters[0]?.runs ?? 0}). Verified from MongoDB balls seq #${facts.seqRange.first}–#${facts.seqRange.last}.`;
}

export async function askTheMatch({ matchId, question }) {
  const verdict = classifyQuestion(question);
  if (!verdict.supported) {
    return {
      matchId,
      question,
      supported: false,
      refused: true,
      answer: verdict.reason,
      source: 'guardrail',
      facts: null,
      citations: [],
    };
  }

  const facts = await computeMatchFacts(matchId);
  if (!facts) {
    return {
      matchId,
      question,
      supported: false,
      refused: true,
      answer: `Match "${matchId}" was not found in the database.`,
      source: 'guardrail',
      facts: null,
      citations: [],
    };
  }

  const unknownPlayer = extractUnknownNamedPlayer(question, facts);
  if (unknownPlayer) {
    return {
      matchId,
      question,
      supported: false,
      refused: true,
      answer: `${unknownPlayer} does not appear in this match's stored MongoDB scorecard. I will not fabricate player statistics.`,
      source: 'guardrail',
      facts: null,
      evidence: null,
      citations: [],
    };
  }

  const overQuery = findOverQuery(question, facts.overBreakdown);
  if (overQuery && !overQuery.found && facts.totalBallsRecorded > 0) {
    return {
      matchId,
      question,
      supported: false,
      refused: true,
      answer: `Over ${overQuery.ovNum} is not recorded in the database for innings ${facts.currentInnings} (currently at ${facts.overs} overs). I will not guess stats for unbowled overs.`,
      source: 'guardrail',
      facts: null,
      evidence: null,
      citations: [],
    };
  }

  const fallbackText = buildDeterministicFactAnswer(question, facts);
  const generated = await generateGroundedAnswer({ question, facts, fallbackText });

  const citations = facts.totalBallsRecorded
    ? [`MongoDB balls seq #${facts.seqRange.first}–#${facts.seqRange.last}`, `Innings ${facts.currentInnings} (${facts.overs} overs)`]
    : ['MongoDB match header (0 balls yet)'];

  return {
    matchId,
    question,
    supported: true,
    refused: false,
    answer: generated.answer,
    source: generated.source,
    facts: {
      score: facts.score,
      overs: facts.overs,
      runRate: facts.runRate,
      target: facts.target,
      requiredRunRate: facts.requiredRunRate,
      extras: facts.extras,
      fours: facts.fours,
      sixes: facts.sixes,
      dotBalls: facts.dotBalls,
      powerplay: facts.powerplay,
      highestOver: facts.highestOver,
      overBreakdown: facts.overBreakdown,
      topBatters: facts.topBatters.slice(0, 3),
      topBowlers: facts.topBowlers.slice(0, 3),
      seqRange: facts.seqRange,
    },
    evidence: {
      totalBallsAnalyzed: facts.totalBallsRecorded,
      seqRange: facts.seqRange,
      innings: facts.currentInnings,
    },
    citations,
  };
}
