import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { BUCKETS, isOverLocked } from '../services/predictionService.js';

const router = Router();

const predictionSchema = z
  .object({
    overNumber: z.number().int().min(1).max(50).optional(),
    over: z.number().int().min(1).max(50).optional(),
    innings: z.number().int().min(1).max(2).optional(),
    bucket: z.enum(BUCKETS),
  })
  .refine((data) => typeof data.overNumber === 'number' || typeof data.over === 'number', {
    message: 'Either "over" or "overNumber" is required.',
    path: ['over'],
  });

router.post('/matches/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    const parsed = predictionSchema.parse(req.body);
    const overNumber = parsed.overNumber ?? parsed.over;
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const cycle = match.seasonRound ?? 1;
    const innings = parsed.innings ?? match.currentInnings;
    if (overNumber > match.maxOvers) {
      return res.status(400).json({ error: `Over number must be between 1 and ${match.maxOvers}.` });
    }

    if (isOverLocked(match, innings, overNumber)) {
      return res.status(409).json({
        error: `Predictions for innings ${innings}, over ${overNumber} are locked because that over has already started.`,
        code: 'OVER_LOCKED',
      });
    }

    const existing = await Prediction.findOne({
      matchId,
      cycle,
      userId: req.user._id,
      innings,
      overNumber,
    }).lean();

    if (existing) {
      return res.status(409).json({
        error: `You already submitted a prediction (${existing.bucket}) for innings ${innings}, over ${overNumber}.`,
        code: 'DUPLICATE_PREDICTION',
      });
    }

    let prediction;
    try {
      prediction = await Prediction.create({
        matchId,
        cycle,
        userId: req.user._id,
        username: req.user.username,
        innings,
        overNumber,
        bucket: parsed.bucket,
        status: 'pending',
      });
    } catch (createErr) {
      if (createErr?.code === 11000) {
        return res.status(409).json({
          error: `You already submitted a prediction for innings ${innings}, over ${overNumber}.`,
          code: 'DUPLICATE_PREDICTION',
        });
      }
      throw createErr;
    }

    await User.findByIdAndUpdate(req.user._id, {
      $inc: { predictionsCount: 1 },
    });

    return res.status(201).json({
      prediction: {
        id: prediction._id.toString(),
        matchId: prediction.matchId,
        innings: prediction.innings,
        overNumber: prediction.overNumber,
        over: prediction.overNumber,
        bucket: prediction.bucket,
        status: prediction.status,
        pointsAwarded: prediction.pointsAwarded,
        createdAt: prediction.createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/matches/:id/predictions/me', requireAuth, async (req, res, next) => {
  try {
    const predictions = await Prediction.find({
      matchId: req.params.id,
      userId: req.user._id,
    })
      .sort({ innings: -1, overNumber: -1, createdAt: -1 })
      .limit(50)
      .lean();

    return res.json({
      predictions: predictions.map((p) => ({
        id: p._id.toString(),
        matchId: p.matchId,
        innings: p.innings,
        overNumber: p.overNumber,
        bucket: p.bucket,
        status: p.status,
        actualRuns: p.actualRuns,
        actualBucket: p.actualBucket,
        outcome: p.outcome,
        pointsAwarded: p.pointsAwarded,
        createdAt: p.createdAt,
        settledAt: p.settledAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/matches/:id/predictions/summary', async (req, res, next) => {
  try {
    const innings = Number.parseInt(String(req.query.innings ?? '1'), 10) || 1;
    const overNumber = Number.parseInt(String(req.query.overNumber ?? '1'), 10) || 1;
    const cycle = req.query.cycle ? Number.parseInt(String(req.query.cycle), 10) : null;
    const matchFilter = { matchId: req.params.id, innings, overNumber };
    if (Number.isFinite(cycle) && cycle > 0) {
      matchFilter.cycle = cycle;
    } else {
      const m = await Match.findOne({ matchId: req.params.id }, { seasonRound: 1 }).lean();
      if (m?.seasonRound) matchFilter.cycle = m.seasonRound;
    }
    const rows = await Prediction.aggregate([
      { $match: matchFilter },
      { $group: { _id: '$bucket', count: { $sum: 1 } } },
    ]);

    const counts = { '0-5': 0, '6-10': 0, '11+': 0 };
    for (const r of rows) {
      if (r._id in counts) counts[r._id] = r.count;
    }
    const total = counts['0-5'] + counts['6-10'] + counts['11+'];
    return res.json({ matchId: req.params.id, innings, overNumber, total, counts });
  } catch (err) {
    return next(err);
  }
});

export default router;
