import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
    text: { type: String, required: true, trim: true, maxlength: 400 },
    moderation: {
      allowed: { type: Boolean, default: true },
      source: { type: String, enum: ['gemini', 'fallback', 'rule'], default: 'fallback' },
      confidence: { type: Number, default: 1 },
    },
    reactions: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    reactedUsers: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

chatMessageSchema.index({ matchId: 1, createdAt: -1 });

export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
