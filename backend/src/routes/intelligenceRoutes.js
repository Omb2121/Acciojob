import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { getDbDiagnostics } from '../config/db.js';
import { getCurrentGlobalSeq } from '../services/sequenceService.js';
import { demoSimulator } from '../services/simulatorService.js';
import { wsHub } from '../services/wsHub.js';
import { isAiConfigured } from '../services/aiService.js';
import {
  auditSequenceIntegrity,
  computeCurrentPartnership,
  computeMomentumSeries,
  computeNextOverForecast,
  computePlayerImpact,
  computeWinProbability,
} from '../services/intelligenceService.js';

const router = Router();

router.get('/:id/intelligence', async (req, res, next) => {
  try {
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${req.params.id}" not found.` });
    }

    const cycle = match.seasonRound ?? 1;
    const balls = await Ball.find({
      matchId: req.params.id,
      $or: [{ seasonRound: cycle }, { cycle }],
    })
      .sort({ seq: 1 })
      .lean();

    const winProbability = computeWinProbability(match);
    const nextOverForecast = computeNextOverForecast(match, balls.slice().reverse());
    const playerImpact = computePlayerImpact(match);
    const momentum = computeMomentumSeries(match, balls);
    const partnership = computeCurrentPartnership(match, balls);

    const inn = match.innings?.[match.currentInnings - 1] || match.innings?.[0];
    const recentEvents = balls
      .slice(-8)
      .reverse()
      .map((b) => ({
        seq: b.seq,
        overDisplay: b.overDisplay,
        eventType: b.eventType,
        totalRuns: b.totalRuns ?? b.runs ?? 0,
        striker: b.striker,
        bowler: b.bowler,
        summaryText: b.summaryText,
        score: `${b.scoreSnapshot?.runs ?? 0}/${b.scoreSnapshot?.wickets ?? 0}`,
        timestamp: b.timestamp,
      }));

    return res.json({
      matchId: match.matchId,
      seasonRound: cycle,
      sourceSeq: match.lastSeq,
      activeInnings: inn?.number ?? 1,
      winProbability,
      nextOverForecast,
      playerImpact,
      momentum,
      partnership,
      recentEvents,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/events/observability', async (req, res, next) => {
  try {
    const matchId = req.params.id;
    const db = getDbDiagnostics();
    const globalSeq = db.connected ? await getCurrentGlobalSeq().catch(() => 0) : 0;

    const match = await Match.findOne({ matchId }, { matchId: 1, lastSeq: 1, status: 1, seasonRound: 1, currentInnings: 1 }).lean();
    const recentDesc = await Ball.find({ matchId })
      .sort({ seq: -1 })
      .limit(200)
      .select({ seq: 1, overDisplay: 1, eventType: 1, totalRuns: 1, runs: 1, isLegal: 1, aiStatus: 1, commentarySource: 1, scoreSnapshot: 1, timestamp: 1, innings: 1 })
      .lean();

    const ballsAsc = recentDesc.slice().reverse();
    const integrity = auditSequenceIntegrity(ballsAsc);
    const totalPersistedForMatch = await Ball.countDocuments({ matchId });

    const aiCounts = { completed: 0, pending: 0, failed: 0, gemini: 0, fallback: 0 };
    for (const b of ballsAsc) {
      if (b.aiStatus === 'completed') aiCounts.completed += 1;
      else if (b.aiStatus === 'failed') aiCounts.failed += 1;
      else aiCounts.pending += 1;

      if (b.commentarySource === 'gemini') aiCounts.gemini += 1;
      else if (b.commentarySource === 'fallback') aiCounts.fallback += 1;
    }

    return res.json({
      matchId,
      timestamp: new Date().toISOString(),
      database: {
        connected: db.connected,
        mode: db.mode,
        readyState: db.readyState,
        lastError: db.lastError,
        totalPersistedForMatch,
      },
      sequence: {
        globalSeq,
        matchLastSeq: match?.lastSeq ?? 0,
        ...integrity,
      },
      websocket: wsHub.getStats(),
      simulator: demoSimulator.getStatus(),
      ai: {
        configured: isAiConfigured(),
        recentWindow: aiCounts,
      },
      recentEvents: recentDesc.slice(0, 25).map((b) => ({
        seq: b.seq,
        innings: b.innings,
        overDisplay: b.overDisplay,
        eventType: b.eventType,
        runs: b.totalRuns ?? b.runs ?? 0,
        isLegal: Boolean(b.isLegal),
        score: `${b.scoreSnapshot?.runs ?? 0}/${b.scoreSnapshot?.wickets ?? 0}`,
        aiStatus: b.aiStatus || 'pending',
        commentarySource: b.commentarySource || 'pending',
        persisted: true,
        timestamp: b.timestamp,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;

