import { Prediction } from '../models/Prediction.js';
import { User } from '../models/User.js';

export const BUCKETS = ['0-5', '6-10', '11+'];

export function runsToBucket(runs) {
  const safe = Number(runs || 0);
  if (safe <= 5) return '0-5';
  if (safe <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = runsToBucket(actualRuns);
  const pIdx = BUCKETS.indexOf(predictedBucket);
  const aIdx = BUCKETS.indexOf(actualBucket);

  if (pIdx === -1 || aIdx === -1) {
    throw new Error(`Invalid prediction bucket: ${predictedBucket}`);
  }

  const diff = Math.abs(pIdx - aIdx);
  if (diff === 0) {
    return { actualBucket, outcome: 'exact', pointsAwarded: 10 };
  }
  if (diff === 1) {
    return { actualBucket, outcome: 'adjacent', pointsAwarded: 3 };
  }
  return { actualBucket, outcome: 'miss', pointsAwarded: 0 };
}

/**
 * Checks whether predictions for (innings, overNumber) are locked.
 * A prediction locks as soon as that over begins (its first delivery is bowled)
 * or once the match/innings has moved past it.
 */
export function isOverLocked(match, innings, overNumber) {
  if (!match || match.status === 'completed') return true;
  if (innings < match.currentInnings) return true;
  if (innings > match.currentInnings) return false;

  const inn = match.innings[match.currentInnings - 1];
  if (!inn) return true;

  const completedOvers = Math.floor((inn.legalBalls || 0) / 6);
  const ballsInCurrentOver = (inn.legalBalls || 0) % 6;

  // Already completed overs are locked
  if (overNumber <= completedOvers) return true;
  // Lock as soon as the first delivery of this over is bowled (legal OR extra like wide/noball)
  if (Array.isArray(inn.overRuns) && inn.overRuns.length >= overNumber) return true;
  if (overNumber === completedOvers + 1 && ballsInCurrentOver > 0) return true;

  return false;
}

/**
 * Idempotently settles all pending predictions for a completed over.
 * Uses conditional update (status: 'pending') so points are never double-awarded.
 */
export async function settlePredictionsForOver({ matchId, innings, overNumber, actualRuns, cycle = null }) {
  const query = {
    matchId,
    innings,
    overNumber,
    status: 'pending',
  };
  if (cycle !== null && cycle !== undefined) {
    query.cycle = cycle;
  }
  const pending = await Prediction.find(query).lean();

  if (!pending.length) return [];

  const settled = [];
  for (const pred of pending) {
    const result = scorePrediction(pred.bucket, actualRuns);
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, status: 'pending' },
      {
        $set: {
          status: 'settled',
          actualRuns,
          actualBucket: result.actualBucket,
          outcome: result.outcome,
          pointsAwarded: result.pointsAwarded,
          settledAt: new Date(),
        },
      },
      { new: true }
    ).lean();

    if (updated) {
      await User.findByIdAndUpdate(pred.userId, {
        $inc: {
          points: result.pointsAwarded,
          exactHits: result.outcome === 'exact' ? 1 : 0,
          adjacentHits: result.outcome === 'adjacent' ? 1 : 0,
        },
      });
      settled.push(updated);
    }
  }

  return settled;
}

export async function getLeaderboard(limit = 25) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
  const users = await User.find(
    {},
    { username: 1, points: 1, predictionsCount: 1, exactHits: 1, adjacentHits: 1, favoriteTeam: 1, role: 1, createdAt: 1 }
  )
    .sort({ points: -1, exactHits: -1, adjacentHits: -1, createdAt: 1 })
    .limit(safeLimit)
    .lean();

  // Compute real current hit streaks & settled accuracy from MongoDB Prediction records
  const userIds = users.map((u) => u._id);
  let settledRows = [];
  if (userIds.length) {
    const query = Prediction.find(
      { userId: { $in: userIds }, status: 'settled' },
      { userId: 1, outcome: 1, settledAt: 1, createdAt: 1 }
    );
    settledRows =
      typeof query?.sort === 'function'
        ? await query.sort({ settledAt: -1, createdAt: -1 }).limit(safeLimit * 20).lean()
        : await query.lean();
  }
  settledRows = (settledRows || []).slice().sort((a, b) => {
    const ta = new Date(a.settledAt || a.createdAt || 0).getTime();
    const tb = new Date(b.settledAt || b.createdAt || 0).getTime();
    return tb - ta;
  });

  const streakByUser = new Map();
  const settledCountByUser = new Map();
  const streakClosed = new Set();

  for (const row of settledRows) {
    const uid = row.userId.toString();
    settledCountByUser.set(uid, (settledCountByUser.get(uid) || 0) + 1);
    if (!streakClosed.has(uid)) {
      if (row.outcome === 'exact' || row.outcome === 'adjacent') {
        streakByUser.set(uid, (streakByUser.get(uid) || 0) + 1);
      } else {
        streakClosed.add(uid);
      }
    }
  }

  return users.map((u, idx) => {
    const uid = u._id.toString();
    const settledCount = settledCountByUser.get(uid) || 0;
    const hitCount = (u.exactHits || 0) + (u.adjacentHits || 0);
    const accuracyPct = settledCount > 0 ? Math.min(100, Math.round((hitCount / settledCount) * 100)) : 0;

    return {
      rank: idx + 1,
      id: uid,
      username: u.username,
      points: u.points,
      predictionsCount: u.predictionsCount,
      exactHits: u.exactHits,
      adjacentHits: u.adjacentHits,
      streak: streakByUser.get(uid) || 0,
      accuracyPct,
      favoriteTeam: u.favoriteTeam,
      role: u.role,
    };
  });
}
