export const DEMO_TEAMS = {
  home: {
    code: 'IND',
    name: 'India Strikers',
    color: '#10b981',
    squad: [
      { name: 'R. Sharma', role: 'bat', battingOrder: 1 },
      { name: 'Y. Jaiswal', role: 'bat', battingOrder: 2 },
      { name: 'V. Kohli', role: 'bat', battingOrder: 3 },
      { name: 'S. Yadav', role: 'bat', battingOrder: 4 },
      { name: 'R. Pant', role: 'wk', battingOrder: 5 },
      { name: 'H. Pandya', role: 'all', battingOrder: 6 },
      { name: 'R. Jadeja', role: 'all', battingOrder: 7 },
      { name: 'A. Patel', role: 'all', battingOrder: 8 },
      { name: 'J. Bumrah', role: 'bowl', battingOrder: 9 },
      { name: 'M. Siraj', role: 'bowl', battingOrder: 10 },
      { name: 'A. Singh', role: 'bowl', battingOrder: 11 },
    ],
  },
  away: {
    code: 'AUS',
    name: 'Australia Titans',
    color: '#f59e0b',
    squad: [
      { name: 'T. Head', role: 'bat', battingOrder: 1 },
      { name: 'M. Marsh', role: 'all', battingOrder: 2 },
      { name: 'S. Smith', role: 'bat', battingOrder: 3 },
      { name: 'G. Maxwell', role: 'all', battingOrder: 4 },
      { name: 'J. Inglis', role: 'wk', battingOrder: 5 },
      { name: 'M. Stoinis', role: 'all', battingOrder: 6 },
      { name: 'T. David', role: 'bat', battingOrder: 7 },
      { name: 'P. Cummins', role: 'bowl', battingOrder: 8 },
      { name: 'M. Starc', role: 'bowl', battingOrder: 9 },
      { name: 'A. Zampa', role: 'bowl', battingOrder: 10 },
      { name: 'J. Hazlewood', role: 'bowl', battingOrder: 11 },
    ],
  },
};

export const WICKET_KINDS = ['caught', 'bowled', 'lbw', 'caught behind', 'run out', 'stumped'];

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Math.floor(legalBalls || 0));
  const completed = Math.floor(safe / 6);
  const rem = safe % 6;
  return `${completed}.${rem}`;
}

export function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function calculateRequiredRunRate(target, runs, legalBallsRemaining) {
  if (target === null || target === undefined) return null;
  const needed = Math.max(0, target - runs);
  if (needed === 0) return 0;
  if (legalBallsRemaining <= 0) return null;
  return Number(((needed * 6) / legalBallsRemaining).toFixed(2));
}

export function createInitialInnings(number, battingTeamObj, bowlingTeamObj, target = null, status = 'upcoming') {
  const batters = battingTeamObj.squad;
  const bowlers = bowlingTeamObj.squad.slice().reverse();
  const striker = batters[0].name;
  const nonStriker = batters[1].name;
  const openingBowler = bowlers[0].name;

  return {
    number,
    battingTeam: battingTeamObj.code,
    bowlingTeam: bowlingTeamObj.code,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    extras: {
      total: 0,
      wides: 0,
      noBalls: 0,
      byes: 0,
      legByes: 0,
    },
    fours: 0,
    sixes: 0,
    target,
    status,
    overRuns: [],
    batterStats: [
      { name: striker, team: battingTeamObj.code, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '', innings: number },
      { name: nonStriker, team: battingTeamObj.code, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '', innings: number },
    ],
    bowlerStats: [
      { name: openingBowler, team: bowlingTeamObj.code, legalBalls: 0, runsConceded: 0, wickets: 0, wides: 0, noBalls: 0, innings: number },
    ],
    striker,
    nonStriker,
    currentBowler: openingBowler,
    nextBatterIndex: 2,
    lastBowlerIndex: 0,
    fallOfWickets: [],
  };
}

export function createDemoMatchDoc({ matchId = 'demo', seasonRound = 1, maxOvers = 20 } = {}) {
  const isOdd = seasonRound % 2 === 1;
  const home = DEMO_TEAMS.home;
  const away = DEMO_TEAMS.away;
  const batFirst = isOdd ? home : away;
  const bowlFirst = isOdd ? away : home;

  return {
    matchId,
    title: `${home.code} vs ${away.code} • Stadium Live`,
    subtitle: `Season Round ${seasonRound} • ${maxOvers}-Over Digital Clash`,
    venue: 'Krikbuzz Neo Stadium, Mumbai',
    format: maxOvers <= 10 ? 'T10' : maxOvers <= 20 ? 'T20' : 'ODI',
    maxOvers,
    status: 'live',
    isDemo: matchId === 'demo',
    seasonRound,
    teams: { home, away },
    toss: { winner: batFirst.code, decision: 'bat' },
    currentInnings: 1,
    lastSeq: 0,
    resultText: '',
    innings: [
      createInitialInnings(1, batFirst, bowlFirst, null, 'live'),
      createInitialInnings(2, bowlFirst, batFirst, null, 'upcoming'),
    ],
  };
}

/**
 * Generates a realistic cricket delivery outcome using phase-aware probabilities.
 */
export function sampleDeliveryOutcome({ legalBalls = 0, maxOvers = 20, wickets = 0, innings = 1, target = null, runs = 0, rng = Math.random } = {}) {
  const oversCompleted = legalBalls / 6;
  const isPowerplay = oversCompleted < Math.min(6, maxOvers * 0.3);
  const isDeath = oversCompleted >= maxOvers - Math.min(4, maxOvers * 0.25);

  let weights = [
    { type: 'dot', w: 30 },
    { type: 'single', w: 34 },
    { type: 'double', w: 9 },
    { type: 'triple', w: 1 },
    { type: 'four', w: 12 },
    { type: 'six', w: 5 },
    { type: 'wicket', w: 4.2 },
    { type: 'wide', w: 2.3 },
    { type: 'noball', w: 1.0 },
    { type: 'bye', w: 0.7 },
    { type: 'legbye', w: 0.8 },
  ];

  if (isPowerplay) {
    weights = weights.map((x) => {
      if (x.type === 'four') return { ...x, w: x.w + 4 };
      if (x.type === 'six') return { ...x, w: x.w + 1.5 };
      if (x.type === 'dot') return { ...x, w: x.w + 2 };
      return x;
    });
  } else if (isDeath) {
    weights = weights.map((x) => {
      if (x.type === 'six') return { ...x, w: x.w + 5.5 };
      if (x.type === 'four') return { ...x, w: x.w + 3 };
      if (x.type === 'wicket') return { ...x, w: x.w + 3.5 };
      if (x.type === 'dot') return { ...x, w: x.w - 8 };
      if (x.type === 'wide') return { ...x, w: x.w + 1 };
      return x;
    });
  }

  // Slight wicket damping if tail is exposed, slight aggression boost if chasing steeply
  if (innings === 2 && target !== null) {
    const ballsLeft = Math.max(1, maxOvers * 6 - legalBalls);
    const reqRR = ((target - runs) * 6) / ballsLeft;
    if (reqRR > 11) {
      weights = weights.map((x) => {
        if (x.type === 'six') return { ...x, w: x.w + 3.5 };
        if (x.type === 'wicket') return { ...x, w: x.w + 1.8 };
        return x;
      });
    }
  }
  if (wickets >= 8) {
    weights = weights.map((x) => (x.type === 'wicket' ? { ...x, w: x.w + 2 } : x));
  }

  const total = weights.reduce((acc, x) => acc + Math.max(0.1, x.w), 0);
  let r = rng() * total;
  let picked = 'dot';
  for (const item of weights) {
    r -= Math.max(0.1, item.w);
    if (r <= 0) {
      picked = item.type;
      break;
    }
  }

  return normalizeForcedOutcome(picked, rng);
}

export function normalizeForcedOutcome(forced, rng = Math.random) {
  switch (forced) {
    case 'dot':
      return { eventType: 'dot', batRuns: 0, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: false, wicketKind: '' };
    case 'single':
    case 'run':
      return { eventType: 'run', batRuns: 1, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: false, wicketKind: '' };
    case 'double':
      return { eventType: 'run', batRuns: 2, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: false, wicketKind: '' };
    case 'triple':
      return { eventType: 'run', batRuns: 3, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: false, wicketKind: '' };
    case 'four':
      return { eventType: 'four', batRuns: 4, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: false, wicketKind: '' };
    case 'six':
      return { eventType: 'six', batRuns: 6, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: false, wicketKind: '' };
    case 'wicket': {
      const wicketKind = WICKET_KINDS[Math.floor(rng() * WICKET_KINDS.length)];
      return { eventType: 'wicket', batRuns: 0, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: true, wicketKind };
    }
    case 'wide':
      return { eventType: 'wide', batRuns: 0, extraType: 'wide', extraRuns: 1, isLegal: false, isWicket: false, wicketKind: '' };
    case 'noball':
      return { eventType: 'noball', batRuns: rng() < 0.35 ? 1 : 0, extraType: 'noball', extraRuns: 1, isLegal: false, isWicket: false, wicketKind: '' };
    case 'bye':
      return { eventType: 'bye', batRuns: 0, extraType: 'bye', extraRuns: rng() < 0.7 ? 1 : 2, isLegal: true, isWicket: false, wicketKind: '' };
    case 'legbye':
      return { eventType: 'legbye', batRuns: 0, extraType: 'legbye', extraRuns: 1, isLegal: true, isWicket: false, wicketKind: '' };
    default:
      return { eventType: 'dot', batRuns: 0, extraType: 'none', extraRuns: 0, isLegal: true, isWicket: false, wicketKind: '' };
  }
}

function getTeamObjByCode(match, code) {
  return match.teams.home.code === code ? match.teams.home : match.teams.away;
}

function pickNextBowler(bowlingTeamObj, lastBowlerIndex) {
  // Rotate through top 5 bowling options (last 5 players in squad order)
  const bowlingPool = bowlingTeamObj.squad.slice().reverse().slice(0, 5);
  const nextIndex = (lastBowlerIndex + 1) % bowlingPool.length;
  return { name: bowlingPool[nextIndex].name, index: nextIndex };
}

function buildSummaryText({ bowler, striker, eventType, batRuns, extraType, extraRuns, wicketKind }) {
  if (eventType === 'wicket') {
    return `WICKET! ${bowler} removes ${striker} (${wicketKind || 'out'}).`;
  }
  if (eventType === 'six') {
    return `SIX! ${striker} launches ${bowler} deep into the stands.`;
  }
  if (eventType === 'four') {
    return `FOUR! ${striker} cracks ${bowler} to the boundary rope.`;
  }
  if (extraType === 'wide') {
    return `WIDE! ${bowler} strays down the channel (+${extraRuns}).`;
  }
  if (extraType === 'noball') {
    return `NO BALL! ${bowler} oversteps (+${extraRuns + batRuns}).`;
  }
  if (extraType === 'bye') {
    return `${extraRuns} bye${extraRuns > 1 ? 's' : ''} past the keeper off ${bowler}.`;
  }
  if (extraType === 'legbye') {
    return `${extraRuns} leg bye${extraRuns > 1 ? 's' : ''} off the pads against ${bowler}.`;
  }
  if (batRuns === 0) {
    return `Dot ball — tight line from ${bowler} to ${striker}.`;
  }
  return `${batRuns} run${batRuns > 1 ? 's' : ''} taken by ${striker} off ${bowler}.`;
}

/**
 * Pure reducer applying a single delivery to a cloned match state.
 * Does NOT mutate the input match object.
 * Returns { nextMatch, ballPayload, completedOver, inningsCompleted, matchCompleted }.
 */
export function applyDelivery(matchInput, delivery, seq) {
  // Strip MongoDB immutable _id / timestamps before structuredClone so BSON ObjectId
  // prototypes never degrade into plain { buffer: Uint8Array } objects on $set updates.
  const { _id: _ignoredId, __v: _ignoredV, createdAt: _c, updatedAt: _u, ...plainInput } = matchInput || {};
  const match = structuredClone(plainInput);
  const inningsIdx = match.currentInnings - 1;
  const inn = match.innings[inningsIdx];
  if (!inn) {
    throw new Error(`Invalid currentInnings: ${match.currentInnings}`);
  }
  if (match.status === 'completed') {
    throw new Error('Match is already completed');
  }

  const battingTeamObj = getTeamObjByCode(match, inn.battingTeam);
  const bowlingTeamObj = getTeamObjByCode(match, inn.bowlingTeam);

  const batRuns = Math.max(0, Number(delivery.batRuns || 0));
  const extraRuns = Math.max(0, Number(delivery.extraRuns || 0));
  const extraType = delivery.extraType || 'none';
  const isLegal = Boolean(delivery.isLegal);
  const isWicket = Boolean(delivery.isWicket);
  const wicketKind = isWicket ? delivery.wicketKind || 'caught' : '';
  const totalRuns = batRuns + extraRuns;

  const overNumber = Math.floor(inn.legalBalls / 6) + 1;
  const ballInOver = (inn.legalBalls % 6) + 1;
  const strikerBefore = inn.striker;
  const nonStrikerBefore = inn.nonStriker;
  const bowlerBefore = inn.currentBowler;

  // Update team totals & extras
  inn.runs += totalRuns;
  inn.extras.total += extraRuns;
  if (extraType === 'wide') inn.extras.wides += extraRuns;
  if (extraType === 'noball') inn.extras.noBalls += extraRuns;
  if (extraType === 'bye') inn.extras.byes += extraRuns;
  if (extraType === 'legbye') inn.extras.legByes += extraRuns;
  if (batRuns === 4 && (delivery.eventType === 'four' || delivery.eventType === 'noball')) inn.fours += 1;
  if (batRuns === 6 && (delivery.eventType === 'six' || delivery.eventType === 'noball')) inn.sixes += 1;

  // Update legal balls, overs, run rate
  if (isLegal) {
    inn.legalBalls += 1;
  }
  inn.overs = formatOvers(inn.legalBalls);
  inn.runRate = calculateRunRate(inn.runs, inn.legalBalls);

  // Track runs per over (0-indexed array: index = overNumber - 1)
  while (inn.overRuns.length < overNumber) {
    inn.overRuns.push(0);
  }
  inn.overRuns[overNumber - 1] += totalRuns;

  // Ensure batter & bowler stat rows exist
  let strikerStat = inn.batterStats.find((b) => b.name === strikerBefore && b.innings === inn.number);
  if (!strikerStat) {
    strikerStat = { name: strikerBefore, team: inn.battingTeam, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '', innings: inn.number };
    inn.batterStats.push(strikerStat);
  }
  let bowlerStat = inn.bowlerStats.find((b) => b.name === bowlerBefore && b.innings === inn.number);
  if (!bowlerStat) {
    bowlerStat = { name: bowlerBefore, team: inn.bowlingTeam, legalBalls: 0, runsConceded: 0, wickets: 0, wides: 0, noBalls: 0, innings: inn.number };
    inn.bowlerStats.push(bowlerStat);
  }

  // Batter accounting: wides don't count as a ball faced
  if (extraType !== 'wide') {
    strikerStat.balls += 1;
    strikerStat.runs += batRuns;
    if (batRuns === 4 && (delivery.eventType === 'four' || delivery.eventType === 'noball')) strikerStat.fours += 1;
    if (batRuns === 6 && (delivery.eventType === 'six' || delivery.eventType === 'noball')) strikerStat.sixes += 1;
  }

  // Bowler accounting: byes & leg-byes not charged to bowler
  if (isLegal) bowlerStat.legalBalls += 1;
  if (extraType === 'wide') bowlerStat.wides += 1;
  if (extraType === 'noball') bowlerStat.noBalls += 1;
  const bowlerCharged = extraType === 'bye' || extraType === 'legbye' ? 0 : totalRuns;
  bowlerStat.runsConceded += bowlerCharged;

  let dismissedBatter = '';
  if (isWicket) {
    inn.wickets += 1;
    dismissedBatter = strikerBefore;
    strikerStat.isOut = true;
    strikerStat.dismissal = wicketKind === 'run out' ? 'run out' : `${wicketKind} b ${bowlerBefore}`;
    if (wicketKind !== 'run out') {
      bowlerStat.wickets += 1;
    }
    inn.fallOfWickets.push({
      wicket: inn.wickets,
      runs: inn.runs,
      overs: inn.overs,
      batter: strikerBefore,
      bowler: bowlerBefore,
    });

    // Bring in next batter if not all out
    if (inn.wickets < 10 && inn.nextBatterIndex < battingTeamObj.squad.length) {
      const nextBatter = battingTeamObj.squad[inn.nextBatterIndex].name;
      inn.nextBatterIndex += 1;
      inn.striker = nextBatter;
      inn.batterStats.push({
        name: nextBatter,
        team: inn.battingTeam,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: '',
        innings: inn.number,
      });
    }
  } else {
    // Rotate strike on odd runs physically run by the batters
    // (wide: exclude the 1 penalty run; noball: count bat runs only)
    const runningRuns =
      extraType === 'wide'
        ? Math.max(0, extraRuns - 1)
        : extraType === 'noball'
        ? batRuns
        : totalRuns;
    if (runningRuns % 2 === 1) {
      const tmp = inn.striker;
      inn.striker = inn.nonStriker;
      inn.nonStriker = tmp;
    }
  }

  const overDisplay = isLegal ? formatOvers(inn.legalBalls) : `${Math.floor(inn.legalBalls / 6)}.${inn.legalBalls % 6}x`;

  const ballPayload = {
    seq,
    matchId: match.matchId,
    seasonRound: match.seasonRound || 1,
    cycle: match.seasonRound || 1,
    innings: inn.number,
    overNumber,
    over: overNumber,
    ballInOver,
    ball: ballInOver,
    legalBallNumber: inn.legalBalls,
    overDisplay,
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    striker: strikerBefore,
    batter: strikerBefore,
    nonStriker: nonStrikerBefore,
    bowler: bowlerBefore,
    eventType: delivery.eventType,
    batRuns,
    extraType,
    extraRuns,
    extras: extraRuns,
    totalRuns,
    runs: totalRuns,
    isLegal,
    isWicket,
    wicketKind,
    dismissedBatter,
    scoreSnapshot: {
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      legalBalls: inn.legalBalls,
      runRate: inn.runRate,
      target: inn.target,
      innings: inn.number,
    },
    summaryText: buildSummaryText({
      bowler: bowlerBefore,
      striker: strikerBefore,
      eventType: delivery.eventType,
      batRuns,
      extraType,
      extraRuns,
      wicketKind,
    }),
    commentary: '',
    commentarySource: 'pending',
    aiStatus: 'pending',
    timestamp: new Date(),
  };

  // Check innings / match completion flags first so end-of-over swap only runs if innings continues
  const maxLegalBalls = match.maxOvers * 6;
  const allOut = inn.wickets >= 10;
  const oversFinished = inn.legalBalls >= maxLegalBalls;
  const targetChased = inn.number === 2 && inn.target !== null && inn.runs >= inn.target;

  // Detect end of over
  let completedOver = null;
  const endedByOver = isLegal && inn.legalBalls % 6 === 0;
  if (endedByOver) {
    completedOver = {
      innings: inn.number,
      overNumber,
      runs: inn.overRuns[overNumber - 1],
    };
    if (!allOut && !oversFinished && !targetChased) {
      const tmp = inn.striker;
      inn.striker = inn.nonStriker;
      inn.nonStriker = tmp;
      const nextBowl = pickNextBowler(bowlingTeamObj, inn.lastBowlerIndex);
      inn.currentBowler = nextBowl.name;
      inn.lastBowlerIndex = nextBowl.index;
    }
  }

  // Apply innings / match completion transitions
  let inningsCompleted = false;
  let matchCompleted = false;

  if (allOut || oversFinished || targetChased) {
    inningsCompleted = true;
    inn.status = 'completed';

    if (inn.number === 1) {
      // Transition to innings 2
      const secondInn = match.innings[1];
      secondInn.target = inn.runs + 1;
      secondInn.status = 'live';
      match.currentInnings = 2;
    } else {
      matchCompleted = true;
      match.status = 'completed';
      const firstInn = match.innings[0];
      if (inn.runs >= (inn.target ?? firstInn.runs + 1)) {
        const wktsLeft = 10 - inn.wickets;
        match.resultText = `${inn.battingTeam} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
      } else if (inn.runs === firstInn.runs) {
        match.resultText = `Match tied at ${inn.runs}`;
      } else {
        const margin = firstInn.runs - inn.runs;
        match.resultText = `${firstInn.battingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
    }
  }

  match.lastSeq = seq;

  return {
    nextMatch: match,
    ballPayload,
    completedOver,
    inningsCompleted,
    matchCompleted,
  };
}

export function getMatchSummary(match) {
  const activeInn = match.innings[match.currentInnings - 1] || match.innings[0];
  const maxLegalBalls = (match.maxOvers || 20) * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - (activeInn?.legalBalls || 0));
  const completedOvers = Math.floor((activeInn?.legalBalls || 0) / 6);
  const ballsInCurrentOver = (activeInn?.legalBalls || 0) % 6;
  const currentOverNumber = completedOvers + 1;

  return {
    matchId: match.matchId,
    title: match.title,
    subtitle: match.subtitle,
    venue: match.venue,
    format: match.format,
    maxOvers: match.maxOvers,
    status: match.status,
    isDemo: match.isDemo,
    seasonRound: match.seasonRound,
    currentInnings: match.currentInnings,
    lastSeq: match.lastSeq,
    resultText: match.resultText,
    teams: match.teams,
    toss: match.toss,
    activeInnings: activeInn
      ? {
          number: activeInn.number,
          battingTeam: activeInn.battingTeam,
          bowlingTeam: activeInn.bowlingTeam,
          runs: activeInn.runs,
          wickets: activeInn.wickets,
          legalBalls: activeInn.legalBalls,
          overs: activeInn.overs,
          runRate: activeInn.runRate,
          requiredRunRate: calculateRequiredRunRate(activeInn.target, activeInn.runs, ballsRemaining),
          target: activeInn.target,
          extras: activeInn.extras,
          fours: activeInn.fours,
          sixes: activeInn.sixes,
          striker: activeInn.striker,
          nonStriker: activeInn.nonStriker,
          currentBowler: activeInn.currentBowler,
          overRuns: activeInn.overRuns,
          completedOvers,
          ballsInCurrentOver,
          currentOverNumber,
          openPredictionOver:
            ballsInCurrentOver > 0 || (activeInn.overRuns?.length || 0) >= currentOverNumber
              ? currentOverNumber + 1
              : currentOverNumber,
          ballsRemaining,
          projectedScore:
            activeInn.legalBalls > 0
              ? Math.round((activeInn.runs / activeInn.legalBalls) * maxLegalBalls)
              : 0,
        }
      : null,
    innings: match.innings.map((inn) => ({
      number: inn.number,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      overs: inn.overs,
      runRate: inn.runRate,
      target: inn.target,
      status: inn.status,
      extras: inn.extras,
      fours: inn.fours,
      sixes: inn.sixes,
      overRuns: inn.overRuns,
    })),
  };
}
