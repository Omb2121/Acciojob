import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    cycle: { type: Number, default: 1, min: 1 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    username: { type: String, required: true },
    innings: { type: Number, required: true, min: 1, max: 2 },
    overNumber: { type: Number, required: true, min: 1 },
    bucket: {
      type: String,
      enum: ['0-5', '6-10', '11+'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'settled'],
      default: 'pending',
      index: true,
    },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, enum: ['0-5', '6-10', '11+', null], default: null },
    outcome: {
      type: String,
      enum: ['exact', 'adjacent', 'miss', null],
      default: null,
    },
    pointsAwarded: { type: Number, default: 0 },
    settledAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Enforce exactly one prediction per user per over per innings per cycle/round
predictionSchema.index({ matchId: 1, cycle: 1, userId: 1, innings: 1, overNumber: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, cycle: 1, innings: 1, overNumber: 1, status: 1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
