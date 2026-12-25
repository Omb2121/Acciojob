import mongoose from 'mongoose';

const stageDirectorEventSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    requestedEvent: {
      type: String,
      required: true,
      enum: ['six', 'four', 'wicket'],
    },
    status: {
      type: String,
      required: true,
      enum: ['queued', 'processing', 'completed', 'failed'],
      default: 'queued',
    },
    // Guarantees at most one queued/processing override per matchId at the database level
    activeLock: { type: Boolean, default: true },
    requestedBy: {
      userId: { type: String, required: true },
      username: { type: String, required: true },
      email: { type: String, required: true },
    },
    deliverySeq: { type: Number, default: null },
    deliverySummary: { type: String, default: '' },
    errorMessage: { type: String, default: '' },
    requestedAt: { type: Date, default: Date.now },
    processingStartedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: false, versionKey: false }
);

// Unique partial index prevents concurrent Stage Director triggers on the same match
stageDirectorEventSchema.index(
  { matchId: 1, activeLock: 1 },
  { unique: true, partialFilterExpression: { activeLock: true } }
);
stageDirectorEventSchema.index({ matchId: 1, requestedAt: -1 });

export const StageDirectorEvent =
  mongoose.models.StageDirectorEvent ||
  mongoose.model('StageDirectorEvent', stageDirectorEventSchema);
