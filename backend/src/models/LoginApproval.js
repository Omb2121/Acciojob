import mongoose from 'mongoose';

const loginApprovalSchema = new mongoose.Schema(
  {
    challengeId: { type: String, required: true, unique: true, index: true },
    secretHash: { type: String, required: true },
    pollSecretHash: { type: String, required: true },
    matchCode: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    email: { type: String, required: true },
    username: { type: String, required: true },
    role: { type: String, enum: ['fan', 'admin'], required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'denied', 'expired', 'consumed'],
      default: 'pending',
      index: true,
    },
    deliveryChannel: {
      type: String,
      enum: ['resend', 'direct-link'],
      default: 'direct-link',
    },
    ipAddress: { type: String, default: 'unknown' },
    userAgent: { type: String, default: 'Web Browser' },
    expiresAt: { type: Date, required: true },
    respondedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

// Automatically expire stale challenges
loginApprovalSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 });

export const LoginApproval =
  mongoose.models.LoginApproval ||
  mongoose.model('LoginApproval', loginApprovalSchema);
