import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { getMatchSummary, formatOvers } from '../services/cricketEngine.js';
import { recordMultipleSimulatedBalls } from '../services/ballService.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();

const simulateSchema = z.object({
  count: z.number().int().min(1).max(30).optional().default(1),
  event: z.enum(['dot', 'run', 'single', 'double', 'triple', 'four', 'six', 'wicket', 'wide', 'noball', 'bye', 'legbye']).optional(),
  forceAll: z.boolean().optional().default(false),
  skipAi: z.boolean().optional().default(false),
});

router.get('/', async (_req, res, next) => {
  try {
    const matches = await Match.find({}).sort({ isDemo: -1, updatedAt: -1 }).lean();
    return res.json({
      matches: matches.map((m) => getMatchSummary(m)),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${req.params.id}" not found.` });
    }
    return res.json({
      match: getMatchSummary(match),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/balls', async (req, res, next) => {
  try {
    const since = Math.max(0, Number.parseInt(String(req.query.since ?? '0'), 10) || 0);
    const limit = Math.min(500, Math.max(1, Number.parseInt(String(req.query.limit ?? '200'), 10) || 200));
    const order = String(req.query.order || 'asc').toLowerCase() === 'desc' ? -1 : 1;

    const filter = { matchId: req.params.id };
    if (since > 0) filter.seq = { $gt: since };

    const balls = await Ball.find(filter)
      .sort({ seq: order })
      .limit(limit)
      .lean();

    const lastSeq = balls.length
      ? order === 1
        ? balls[balls.length - 1].seq
        : balls[0].seq
      : since;

    return res.json({
      matchId: req.params.id,
      since,
      count: balls.length,
      lastSeq,
      balls,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/scorecard', async (req, res, next) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${req.params.id}" not found.` });
    }

    const innings = match.innings.map((inn) => ({
      number: inn.number,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate,
      target: inn.target,
      status: inn.status,
      extras: inn.extras,
      fours: inn.fours,
      sixes: inn.sixes,
      overRuns: inn.overRuns,
      fallOfWickets: inn.fallOfWickets,
      batters: (inn.batterStats || []).map((b) => ({
        ...b,
        strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0,
      })),
      bowlers: (inn.bowlerStats || []).map((b) => ({
        ...b,
        overs: formatOvers(b.legalBalls),
        economy: b.legalBalls > 0 ? Number(((b.runsConceded * 6) / b.legalBalls).toFixed(2)) : 0,
      })),
    }));

    return res.json({
      matchId: match.matchId,
      title: match.title,
      status: match.status,
      resultText: match.resultText,
      currentInnings: match.currentInnings,
      innings,
    });
  } catch (err) {
    return next(err);
  }
});

// ADMIN-ONLY: Simulate one or more deliveries through the exact persist-before-broadcast pipeline
router.post('/:id/simulate', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = simulateSchema.parse(req.body || {});
    const results = await recordMultipleSimulatedBalls(req.params.id, parsed.count, {
      forcedEvent: parsed.event || null,
      forceAll: parsed.forceAll,
      skipAi: parsed.skipAi,
      autoRollover: true,
    });

    const latest = results[results.length - 1];
    return res.status(201).json({
      matchId: req.params.id,
      simulatedCount: results.length,
      lastSeq: latest.ball.seq,
      ball: latest.ball,
      balls: results.map((r) => r.ball),
      match: latest.match,
      settledPredictionsCount: results.reduce((sum, r) => sum + (r.settledPredictionsCount || 0), 0),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
