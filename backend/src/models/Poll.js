import mongoose from 'mongoose';

const pollOptionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    votes: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const pollSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    question: { type: String, required: true, trim: true, maxlength: 160 },
    options: { type: [pollOptionSchema], required: true },
    voterIds: { type: [String], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    createdByUsername: { type: String, required: true },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

pollSchema.index({ matchId: 1, createdAt: -1 });

export const Poll = mongoose.model('Poll', pollSchema);
