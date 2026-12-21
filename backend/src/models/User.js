import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 32,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['fan', 'admin'],
      default: 'fan',
      required: true,
    },
    points: {
      type: Number,
      default: 0,
      index: true,
    },
    predictionsCount: {
      type: Number,
      default: 0,
    },
    exactHits: {
      type: Number,
      default: 0,
    },
    adjacentHits: {
      type: Number,
      default: 0,
    },
    favoriteTeam: {
      type: String,
      default: 'IND',
      trim: true,
      maxlength: 12,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

userSchema.index({ username: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
userSchema.index({ points: -1, exactHits: -1, createdAt: 1 });

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    username: this.username,
    email: this.email,
    role: this.role,
    points: this.points,
    predictionsCount: this.predictionsCount,
    exactHits: this.exactHits,
    adjacentHits: this.adjacentHits,
    favoriteTeam: this.favoriteTeam,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
