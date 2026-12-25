export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  points: number;
  predictionsCount: number;
  exactHits: number;
  adjacentHits: number;
  favoriteTeam: string;
  createdAt?: string;
}

export interface TeamInfo {
  code: string;
  name: string;
  color: string;
}

export interface ActiveInnings {
  number: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  requiredRunRate: number | null;
  target: number | null;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  fours: number;
  sixes: number;
  striker: string;
  nonStriker: string;
  currentBowler: string;
  overRuns: number[];
  completedOvers: number;
  ballsInCurrentOver: number;
  currentOverNumber: number;
  openPredictionOver: number;
  ballsRemaining: number;
  projectedScore: number;
}

export interface MatchSummary {
  matchId: string;
  title: string;
  subtitle: string;
  venue: string;
  format: string;
  maxOvers: number;
  status: 'scheduled' | 'live' | 'completed';
  isDemo: boolean;
  seasonRound: number;
  currentInnings: number;
  lastSeq: number;
  resultText: string;
  teams: { home: TeamInfo; away: TeamInfo };
  toss: { winner: string; decision: string };
  activeInnings: ActiveInnings | null;
  innings: Array<{
    number: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    target: number | null;
    status: string;
    overRuns: number[];
    fours: number;
    sixes: number;
    extras: ActiveInnings['extras'];
  }>;
}

export interface BallRecord {
  seq: number;
  matchId: string;
  seasonRound: number;
  innings: number;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number;
  overDisplay: string;
  battingTeam: string;
  bowlingTeam: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  eventType: 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'wide' | 'noball' | 'bye' | 'legbye';
  batRuns: number;
  extraType: string;
  extraRuns: number;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketKind: string;
  dismissedBatter: string;
  scoreSnapshot: {
    runs: number;
    wickets: number;
    overs: string;
    legalBalls: number;
    runRate: number;
    target: number | null;
    innings: number;
  };
  summaryText: string;
  commentary: string;
  commentarySource: 'pending' | 'gemini' | 'fallback';
  aiStatus: 'pending' | 'completed' | 'failed';
  timestamp: string;
}

export interface ScorecardData {
  matchId: string;
  title: string;
  status: string;
  resultText: string;
  currentInnings: number;
  innings: Array<{
    number: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    target: number | null;
    status: string;
    extras: ActiveInnings['extras'];
    fours: number;
    sixes: number;
    overRuns: number[];
    fallOfWickets: Array<{ wicket: number; runs: number; overs: string; batter: string; bowler: string }>;
    batters: Array<{
      name: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      strikeRate: number;
      isOut: boolean;
      dismissal: string;
    }>;
    bowlers: Array<{
      name: string;
      overs: string;
      runsConceded: number;
      wickets: number;
      wides: number;
      noBalls: number;
      economy: number;
    }>;
  }>;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionRecord {
  id: string;
  matchId: string;
  innings: number;
  overNumber: number;
  bucket: PredictionBucket;
  status: 'pending' | 'settled';
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  outcome: 'exact' | 'adjacent' | 'miss' | null;
  pointsAwarded: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  points: number;
  predictionsCount: number;
  exactHits: number;
  adjacentHits: number;
  streak?: number;
  accuracyPct?: number;
  favoriteTeam: string;
  role: UserRole;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  username: string;
  role: UserRole;
  text: string;
  moderation: {
    allowed: boolean;
    source: string;
    confidence: number;
  };
  reactions?: Record<string, number>;
  createdAt: string;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
  pct: number;
}

export interface PollRecord {
  id: string;
  matchId: string;
  question: string;
  options: PollOption[];
  totalVotes: number;
  hasVoted?: boolean;
  createdByUsername: string;
  status: 'open' | 'closed';
  createdAt: string;
}

export interface MatchIntelligence {
  matchId: string;
  seasonRound: number;
  sourceSeq: number;
  activeInnings: number;
  winProbability: {
    battingTeam: string;
    bowlingTeam: string;
    battingWinPct: number;
    bowlingWinPct: number;
    parScore?: number;
    projectedScore?: number;
    requiredRunRate?: number;
    basis: string;
  };
  nextOverForecast: {
    innings: number;
    targetOver: number;
    phase: string;
    expectedRuns: number;
    wicketProbabilityPct: number;
    buckets: Array<{ bucket: PredictionBucket; label: string; probabilityPct: number }>;
    projectedRange: { low: number; expected: number; high: number };
    modelNote: string;
  } | null;
  playerImpact: {
    batters: Array<{
      name: string;
      team: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      strikeRate: number;
      isOut: boolean;
      dismissal: string;
      impactScore: number;
    }>;
    bowlers: Array<{
      name: string;
      team: string;
      overs: string;
      runsConceded: number;
      wickets: number;
      economy: number;
      impactScore: number;
    }>;
  };
  momentum: Array<{
    over: number;
    runs: number;
    cumulativeRuns: number;
    wickets: number;
    boundaries: number;
    momentum: number;
    runRate: number;
  }>;
  partnership?: {
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    runRate: number;
    batters: [string, string];
    sinceSeq: number;
  } | null;
  recentEvents: Array<{
    seq: number;
    overDisplay: string;
    eventType: string;
    totalRuns: number;
    striker: string;
    bowler: string;
    summaryText: string;
    score: string;
    timestamp: string;
  }>;
  generatedAt: string;
}

export interface ObservabilityData {
  matchId: string;
  timestamp: string;
  database: {
    connected: boolean;
    mode: string;
    readyState: number;
    lastError: string | null;
    totalPersistedForMatch: number;
  };
  sequence: {
    globalSeq: number;
    matchLastSeq: number;
    totalInspected: number;
    firstSeq: number;
    lastSeq: number;
    monotonic: boolean;
    gaps: number;
    duplicates: number;
    outOfOrder: number;
    gapRanges: Array<{ from: number; to: number }>;
  };
  websocket: {
    activeClients: number;
    totalConnections: number;
    replaysServed?: number;
    bufferedFramesFlushed?: number;
    broadcastsSent?: number;
    lastBroadcastAt?: string | null;
    rooms: Record<string, number>;
  };
  simulator: {
    running: boolean;
    matchId: string;
    intervalMs: number;
    ticksCount: number;
    lastBallAt: string | null;
    lastError: string | null;
    hasActiveTimer: boolean;
  };
  ai: {
    configured: boolean;
    recentWindow: {
      completed: number;
      pending: number;
      failed: number;
      gemini: number;
      fallback: number;
    };
  };
  recentEvents: Array<{
    seq: number;
    innings: number;
    overDisplay: string;
    eventType: string;
    runs: number;
    isLegal: boolean;
    score: string;
    aiStatus: string;
    commentarySource: string;
    persisted: boolean;
    timestamp: string;
  }>;
}

export interface AskResponse {
  matchId: string;
  question: string;
  supported: boolean;
  refused: boolean;
  answer: string;
  source: string;
  facts: {
    score: string;
    overs: string;
    runRate: number;
    target: number | null;
    requiredRunRate: number | null;
    extras: ActiveInnings['extras'];
    fours: number;
    sixes: number;
    dotBalls: number;
    powerplay: { runs: number; wickets: number };
    highestOver: { over: number; runs: number; wickets: number } | null;
    topBatters: Array<{ name: string; runs: number; balls: number; strikeRate: number; fours: number; sixes: number }>;
    topBowlers: Array<{ name: string; overs: string; runsConceded: number; wickets: number; economy: number }>;
    seqRange: { first: number; last: number };
  } | null;
  evidence?: {
    totalBallsAnalyzed: number;
    seqRange: { first: number; last: number };
    innings: number;
  } | null;
  citations: string[];
}

export interface WhatIfResponse {
  mode?: 'ball-fork' | 'scenario';
  isHypothetical?: boolean;
  disclaimer?: string;
  matchId: string;
  scenarioLabel: string;
  forkedBall?: {
    seq: number;
    innings: number;
    overDisplay: string;
    batter: string;
    bowler: string;
    replayedPriorBalls: number;
    scoreBefore: { runs: number; wickets: number; overs: string };
    actualEventType: string;
    actualTotalRuns: number;
    actualIsWicket: boolean;
    actualScoreAfter: { runs: number; wickets: number; overs: string };
    hypotheticalEventType: string;
    hypotheticalTotalRuns: number;
    hypotheticalIsWicket: boolean;
    hypotheticalScoreAfter: { runs: number; wickets: number; overs: string };
  };
  parameters: {
    iterations: number;
    replacementEvent?: string;
    targetSeq?: number;
    aggressiveness?: number;
    wicketRisk?: number;
    boundaryBoost?: number;
    extraWickets?: number;
    runsDelta?: number;
    pitchCondition?: 'balanced' | 'batting' | 'bowling' | 'spin';
    bowlingPlan?: 'balanced' | 'yorkers' | 'bouncers' | 'spin-choke';
    remainingOvers?: number | null;
  };
  reproducibility?: {
    seed: number;
    iterations: number;
    simulationVersion?: string;
    commonRandomNumbers: boolean;
  };
  simulationVersion?: string;
  shared?: boolean;
  shareParams?: {
    matchId: string;
    ballSeq: number;
    replacementEvent: string;
    seed: number;
    simulations: number;
    simulationVersion: string;
  };
  actualSnapshot: {
    innings: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    legalBalls: number;
    ballsRemaining: number;
    runRate: number;
    target: number | null;
    linearProjection: number;
    sourceMatchSeq: number;
  };
  baselineSummary: {
    mean: number;
    median: number;
    min: number;
    max: number;
    p10: number;
    p25: number;
    p75: number;
    p90: number;
    stdDev: number;
    meanWickets?: number | null;
    medianWickets?: number | null;
    allOutProbability: number;
    score150PlusProbability?: number;
    score180PlusProbability?: number;
    targetReachProbability: number | null;
  };
  hypotheticalSummary: {
    mean: number;
    median: number;
    min: number;
    max: number;
    p10: number;
    p25: number;
    p75: number;
    p90: number;
    stdDev: number;
    meanWickets?: number | null;
    medianWickets?: number | null;
    targetReachProbability: number | null;
    beatBaselineProbability: number | null;
    allOutProbability: number;
    score150PlusProbability?: number;
    score180PlusProbability?: number;
  };
  deltaVsBaseline: {
    meanRuns: number;
    medianRuns: number;
    lowerRuns?: number;
    upperRuns?: number;
    meanWickets?: number | null;
    allOutProbDelta?: number;
    targetProbDelta: number | null;
  };
  histogram: Array<{ range: string; start: number; end: number; count: number }>;
  actualHistogram?: Array<{ range: string; start: number; end: number; count: number }>;
  hypotheticalHistogram?: Array<{ range: string; start: number; end: number; count: number }>;
  overByOverComparison?: Array<{
    over: number;
    historyRuns: number | null;
    actualP10: number;
    actualP50: number;
    actualP90: number;
    hypoP10: number;
    hypoP50: number;
    hypoP90: number;
  }>;
  overByOverPercentiles: Array<{ over: number; actual: number | null; p10: number | null; p50: number | null; p90: number | null }>;
  aiExplanation: string;
  explanationSource: string;
  immutableProof: { persisted: boolean; wsBroadcasted?: boolean; sourceMatchSeq: number; note: string };
}

export type WsStatus = 'connecting' | 'replaying' | 'live' | 'reconnecting' | 'offline';
