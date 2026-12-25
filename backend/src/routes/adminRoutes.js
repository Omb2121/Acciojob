import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { User } from '../models/User.js';
import { Prediction } from '../models/Prediction.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { demoSimulator } from '../services/simulatorService.js';
import { rolloverCompletedDemoMatch } from '../services/ballService.js';
import { getCurrentGlobalSeq } from '../services/sequenceService.js';
import { wsHub } from '../services/wsHub.js';
import { getDbMode } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { isAiConfigured } from '../services/aiService.js';
import {
  ALLOWED_STAGE_EVENTS,
  enqueueStageDirectorEvent,
  getStageDirectorState,
} from '../services/stageDirectorService.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));

router.get('/overview', async (_req, res, next) => {
  try {
    const [globalSeq, totalBalls, totalUsers, totalPredictions, totalChat, matches] = await Promise.all([
      getCurrentGlobalSeq(),
      Ball.countDocuments(),
      User.countDocuments(),
      Prediction.countDocuments(),
      ChatMessage.countDocuments(),
      Match.find({}, { matchId: 1, title: 1, status: 1, lastSeq: 1, seasonRound: 1, currentInnings: 1 }).lean(),
    ]);

    return res.json({
      globalSeq,
      counts: {
        balls: totalBalls,
        users: totalUsers,
        predictions: totalPredictions,
        chatMessages: totalChat,
      },
      simulator: demoSimulator.getStatus(),
      websocket: wsHub.getStats(),
      dbMode: getDbMode(),
      aiConfigured: isAiConfigured(),
      matches,
    });
  } catch (err) {
    return next(err);
  }
});

const toggleSchema = z.object({
  action: z.enum(['start', 'stop']),
  intervalMs: z.number().int().min(500).max(3000).optional(),
});

router.post('/simulator/toggle', async (req, res, next) => {
  try {
    const parsed = toggleSchema.parse(req.body);
    if (parsed.action === 'start') {
      const status = demoSimulator.start({
        matchId: getEnv().demoMatchId,
        intervalMs: parsed.intervalMs || demoSimulator.intervalMs,
      });
      return res.json({ simulator: status });
    }
    return res.json({ simulator: demoSimulator.stop() });
  } catch (err) {
    return next(err);
  }
});

router.post('/matches/:id/new-round', async (req, res, next) => {
  try {
    const match = await rolloverCompletedDemoMatch(req.params.id);
    return res.json({
      matchId: match.matchId,
      seasonRound: match.seasonRound,
      lastSeq: match.lastSeq,
      status: match.status,
      note: 'Started a new match round. Global sequence counter was NOT reset.',
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/matches/:id/stage-director', async (req, res, next) => {
  try {
    const state = await getStageDirectorState(req.params.id, 25);
    return res.json(state);
  } catch (err) {
    return next(err);
  }
});

const stageDirectorSchema = z.object({
  event: z.enum(ALLOWED_STAGE_EVENTS),
});

router.post('/matches/:id/stage-director', async (req, res, next) => {
  try {
    const parsed = stageDirectorSchema.parse(req.body);
    const result = await enqueueStageDirectorEvent({
      matchId: req.params.id,
      requestedEvent: parsed.event,
      adminUser: req.user,
    });
    return res.status(202).json({
      event: result.event,
      active: result.state.active,
      history: result.state.history,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', async (_req, res, next) => {
  try {
    const users = await User.find({}, { username: 1, email: 1, role: 1, points: 1, predictionsCount: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({
      users: users.map((u) => ({
        id: u._id.toString(),
        username: u.username,
        email: u.email,
        role: u.role,
        points: u.points,
        predictionsCount: u.predictionsCount,
        createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
