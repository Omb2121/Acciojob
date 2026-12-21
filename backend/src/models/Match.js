import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    role: { type: String, enum: ['bat', 'bowl', 'all', 'wk'], default: 'bat' },
    battingOrder: { type: Number, required: true },
  },
  { _id: false }
);

const batterStatsSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    team: { type: String, required: true },
    runs: { type: Number, default: 0 },
    balls: { type: Number, default: 0 },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    isOut: { type: Boolean, default: false },
    dismissal: { type: String, default: '' },
    innings: { type: Number, required: true },
  },
  { _id: false }
);

const bowlerStatsSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    team: { type: String, required: true },
    legalBalls: { type: Number, default: 0 },
    runsConceded: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    wides: { type: Number, default: 0 },
    noBalls: { type: Number, default: 0 },
    innings: { type: Number, required: true },
  },
  { _id: false }
);

const inningsStateSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    overs: { type: String, default: '0.0' },
    runRate: { type: Number, default: 0 },
    extras: {
      total: { type: Number, default: 0 },
      wides: { type: Number, default: 0 },
      noBalls: { type: Number, default: 0 },
      byes: { type: Number, default: 0 },
      legByes: { type: Number, default: 0 },
    },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    target: { type: Number, default: null },
    status: { type: String, enum: ['upcoming', 'live', 'completed'], default: 'upcoming' },
    overRuns: { type: [Number], default: [] },
    batterStats: { type: [batterStatsSchema], default: [] },
    bowlerStats: { type: [bowlerStatsSchema], default: [] },
    striker: { type: String, default: '' },
    nonStriker: { type: String, default: '' },
    currentBowler: { type: String, default: '' },
    nextBatterIndex: { type: Number, default: 2 },
    lastBowlerIndex: { type: Number, default: 0 },
    fallOfWickets: {
      type: [
        {
          wicket: Number,
          runs: Number,
          overs: String,
          batter: String,
          bowler: String,
          _id: false,
        },
      ],
      default: [],
    },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    title: { type: String, required: true },
    subtitle: { type: String, default: 'T20 Digital Arena • Persistent Live Feed' },
    venue: { type: String, default: 'Krikbuzz Neo Stadium, Mumbai' },
    format: { type: String, enum: ['T20', 'T10', 'ODI'], default: 'T20' },
    maxOvers: { type: Number, default: 20 },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'completed'],
      default: 'live',
      index: true,
    },
    isDemo: { type: Boolean, default: false },
    seasonRound: { type: Number, default: 1 },
    teams: {
      home: {
        code: { type: String, required: true },
        name: { type: String, required: true },
        color: { type: String, default: '#10b981' },
        squad: { type: [playerSchema], default: [] },
      },
      away: {
        code: { type: String, required: true },
        name: { type: String, required: true },
        color: { type: String, default: '#38bdf8' },
        squad: { type: [playerSchema], default: [] },
      },
    },
    toss: {
      winner: { type: String, default: '' },
      decision: { type: String, enum: ['bat', 'bowl'], default: 'bat' },
    },
    currentInnings: { type: Number, default: 1 },
    lastSeq: { type: Number, default: 0 },
    resultText: { type: String, default: '' },
    innings: { type: [inningsStateSchema], default: [] },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const Match = mongoose.model('Match', matchSchema);
