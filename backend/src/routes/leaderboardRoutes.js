import { Router } from 'express';
import { getLeaderboard } from '../services/predictionService.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit ?? '25'), 10) || 25));
    const leaderboard = await getLeaderboard(limit);
    return res.json({
      count: leaderboard.length,
      leaderboard,
      scoring: { exact: 10, adjacent: 3, miss: 0, buckets: ['0-5', '6-10', '11+'] },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
