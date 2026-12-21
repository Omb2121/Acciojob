import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    seq: {
      type: Number,
      required: true,
      unique: true,
      index: true,
    },
    matchId: {
      type: String,
      required: true,
      index: true,
    },
    seasonRound: {
      type: Number,
      default: 1,
    },
    cycle: {
      type: Number,
      default: 1,
      min: 1,
    },
    innings: {
      type: Number,
      required: true,
      min: 1,
      max: 2,
    },
    overNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    over: {
      type: Number,
      required: true,
      min: 1,
    },
    ballInOver: {
      type: Number,
      required: true,
      min: 1,
    },
    ball: {
      type: Number,
      required: true,
      min: 1,
    },
    legalBallNumber: {
      type: Number,
      required: true,
      min: 0,
    },
    overDisplay: {
      type: String,
      required: true,
    },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    striker: { type: String, required: true },
    batter: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    eventType: {
      type: String,
      enum: ['dot', 'run', 'four', 'six', 'wicket', 'wide', 'noball', 'bye', 'legbye'],
      required: true,
    },
    batRuns: { type: Number, default: 0, min: 0 },
    extraType: {
      type: String,
      enum: ['none', 'wide', 'noball', 'bye', 'legbye'],
      default: 'none',
    },
    extraRuns: { type: Number, default: 0, min: 0 },
    extras: { type: Number, default: 0, min: 0 },
    totalRuns: { type: Number, default: 0, min: 0 },
    runs: { type: Number, default: 0, min: 0 },
    isLegal: { type: Boolean, required: true },
    isWicket: { type: Boolean, default: false },
    wicketKind: { type: String, default: '' },
    dismissedBatter: { type: String, default: '' },
    scoreSnapshot: {
      runs: { type: Number, required: true },
      wickets: { type: Number, required: true },
      overs: { type: String, required: true },
      legalBalls: { type: Number, required: true },
      runRate: { type: Number, required: true },
      target: { type: Number, default: null },
      innings: { type: Number, required: true },
    },
    summaryText: { type: String, required: true },
    commentary: { type: String, default: '' },
    commentarySource: {
      type: String,
      enum: ['pending', 'gemini', 'fallback'],
      default: 'pending',
    },
    aiStatus: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      default: 'pending',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

ballSchema.index({ matchId: 1, seq: 1 });
ballSchema.index({ matchId: 1, innings: 1, overNumber: 1 });

export const Ball = mongoose.model('Ball', ballSchema);
