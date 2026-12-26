import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import {
  applyDelivery,
  createDemoMatchDoc,
  getMatchSummary,
  normalizeForcedOutcome,
  sampleDeliveryOutcome,
} from './cricketEngine.js';
import { nextGlobalSeq } from './sequenceService.js';
import { settlePredictionsForOver, getLeaderboard } from './predictionService.js';
import { generateBallCommentary } from './aiService.js';
import { wsHub } from './wsHub.js';
import { sendWicketWebPush } from './pushService.js';
import {
  claimQueuedStageDirectorEvent,
  completeStageDirectorEvent,
  failStageDirectorEvent,
} from './stageDirectorService.js';

// Per-match async mutex to prevent concurrent deliveries racing on the same match state
const matchLocks = new Map();

async function withMatchLock(matchId, fn) {
  const prev = matchLocks.get(matchId) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  matchLocks.set(matchId, prev.then(() => gate));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (matchLocks.get(matchId) === gate) {
      matchLocks.delete(matchId);
    }
  }
}

export async function ensureDemoMatchExists(matchId = 'demo') {
  let match = await Match.findOne({ matchId }).lean();
  if (!match) {
    const doc = createDemoMatchDoc({ matchId, seasonRound: 1, maxOvers: 20 });
    const created = await Match.create(doc);
    match = created.toObject();
  }
  return match;
}

/**
 * Starts a fresh round for a completed demo match while preserving
 * historical balls and NEVER resetting the global sequence counter.
 */
export async function rolloverCompletedDemoMatch(matchId = 'demo') {
  const existing = await Match.findOne({ matchId }).lean();
  const nextRound = (existing?.seasonRound || 0) + 1;
  const maxSeq = existing?.lastSeq || 0;
  const fresh = createDemoMatchDoc({ matchId, seasonRound: nextRound, maxOvers: 20 });
  fresh.lastSeq = maxSeq;

  const updated = await Match.findOneAndUpdate(
    { matchId },
    { $set: fresh },
    { new: true, upsert: true }
  ).lean();

  wsHub.broadcastEvent(matchId, {
    type: 'match_round_reset',
    matchId,
    seasonRound: nextRound,
    lastSeq: maxSeq,
    summary: getMatchSummary(updated),
  });

  return updated;
}

/**
 * Core persist-before-broadcast pipeline:
 *  1. Load match state from MongoDB (locked per matchId)
 *  2. Rollover demo match if already completed
 *  3. Allocate next globally increasing integer `seq` from MongoDB Counter
 *  4. Compute updated match & ball document with pure cricketEngine
 *  5. Persist Ball document FIRST (unique `seq` index)
 *  6. Persist updated Match document
 *  7. Settle predictions if an over just completed
 *  8. Broadcast ball IMMEDIATELY via wsHub (top-level `type: "ball"`, integer `seq`)
 *  9. Trigger asynchronous AI commentary generation (non-blocking!)
 */
export async function recordSimulatedBall(matchId, { forcedEvent = null, skipAi = false, autoRollover = true } = {}) {
  return withMatchLock(matchId, async () => {
    let match = await Match.findOne({ matchId }).lean();
    if (!match) {
      if (matchId === 'demo') {
        match = await ensureDemoMatchExists(matchId);
      } else {
        const err = new Error(`Match "${matchId}" not found`);
        err.statusCode = 404;
        throw err;
      }
    }

    if (match.status === 'completed') {
      if (match.isDemo && autoRollover) {
        match = await rolloverCompletedDemoMatch(matchId);
      } else {
        const err = new Error(`Match "${matchId}" is already completed`);
        err.statusCode = 409;
        throw err;
      }
    }

    const activeInn = match.innings[match.currentInnings - 1];
    // Consume any queued Admin Stage Director one-time override through the EXACT normal delivery pipeline
    let claimedStageEvent = null;
    let effectiveForcedEvent = forcedEvent;
    if (!effectiveForcedEvent) {
      claimedStageEvent = await claimQueuedStageDirectorEvent(matchId);
      if (claimedStageEvent) {
        effectiveForcedEvent = claimedStageEvent.requestedEvent;
      }
    }

    let delivery;
    let savedBall;
    let savedMatch;
    let completedOver;
    let inningsCompleted;
    let matchCompleted;
    try {
      delivery = effectiveForcedEvent
        ? normalizeForcedOutcome(effectiveForcedEvent)
        : sampleDeliveryOutcome({
            legalBalls: activeInn.legalBalls,
            maxOvers: match.maxOvers,
            wickets: activeInn.wickets,
            innings: activeInn.number,
            target: activeInn.target,
            runs: activeInn.runs,
          });

      const seq = await nextGlobalSeq();
      const applied = applyDelivery(match, delivery, seq);
      completedOver = applied.completedOver;
      inningsCompleted = applied.inningsCompleted;
      matchCompleted = applied.matchCompleted;

      // PERSIST FIRST — never broadcast an unpersisted ball!
      savedBall = (await Ball.create(applied.ballPayload)).toObject();
      const { _id: _ignoredId, ...matchUpdate } = applied.nextMatch;
      savedMatch = await Match.findOneAndUpdate(
        { matchId },
        { $set: matchUpdate },
        { new: true }
      ).lean();
    } catch (err) {
      if (claimedStageEvent) {
        await failStageDirectorEvent(claimedStageEvent._id, err).catch(() => {});
      }
      throw err;
    }

    const summary = getMatchSummary(savedMatch);

    // BROADCAST IMMEDIATELY — before prediction settlement, Web Push, or AI commentary!
    wsHub.broadcastBall(matchId, savedBall, summary);

    // Closed-tab server-pushed VAPID Web Push strictly for live wickets (fire-and-forget)
    if (savedBall.eventType === 'wicket') {
      setImmediate(() => {
        sendWicketWebPush(matchId, savedBall).catch(() => {});
      });
    }

    if (claimedStageEvent) {
      await completeStageDirectorEvent(claimedStageEvent._id, { ball: savedBall }).catch(() => {});
    }

    // Settle predictions if an over just completed (isolated so DB issues never block ball broadcast)
    let settledPredictions = [];
    if (completedOver) {
      try {
        settledPredictions = await settlePredictionsForOver({
          matchId,
          innings: completedOver.innings,
          overNumber: completedOver.overNumber,
          actualRuns: completedOver.runs,
          cycle: savedMatch.seasonRound ?? 1,
        });

        if (settledPredictions.length > 0) {
          const leaderboard = await getLeaderboard(15);
          wsHub.broadcastEvent(matchId, {
            type: 'predictions_settled',
            matchId,
            innings: completedOver.innings,
            overNumber: completedOver.overNumber,
            actualRuns: completedOver.runs,
            settledCount: settledPredictions.length,
            leaderboard,
          });
        }
      } catch (err) {
        console.error(`[ballService] Failed to settle predictions for ${matchId} ov ${completedOver.overNumber}:`, err.message);
      }
    }

    // ASYNCHRONOUS AI COMMENTARY (fire-and-forget, never delays live feed)
    // Conserve free-tier RPD when ZERO viewers are connected on routine balls;
    // ALWAYS call Gemini whenever a viewer is watching OR on key 4/6/wicket moments!
    if (!skipAi) {
      const hasLiveViewers = wsHub.getStats().activeClients > 0;
      const isKeyEvent =
        savedBall.eventType === 'four' ||
        savedBall.eventType === 'six' ||
        savedBall.eventType === 'wicket';
      const useLiveAi = hasLiveViewers || isKeyEvent;
      setImmediate(() => {
        generateBallCommentary(savedBall, { forceFallbackOnly: !useLiveAi })
          .then(async ({ text, source }) => {
            await Ball.updateOne(
              { seq: savedBall.seq },
              {
                $set: {
                  commentary: text,
                  commentarySource: source,
                  aiStatus: 'completed',
                },
              }
            );
            wsHub.broadcastEvent(matchId, {
              type: 'commentary_update',
              matchId,
              seq: savedBall.seq,
              commentary: text,
              commentarySource: source,
              aiStatus: 'completed',
            });
          })
          .catch(async () => {
            await Ball.updateOne(
              { seq: savedBall.seq },
              { $set: { aiStatus: 'failed' } }
            ).catch(() => {});
            wsHub.broadcastEvent(matchId, {
              type: 'commentary_update',
              matchId,
              seq: savedBall.seq,
              commentary: '',
              commentarySource: 'fallback',
              aiStatus: 'failed',
            });
          });
      });
    }

    return {
      ball: savedBall,
      match: summary,
      completedOver,
      inningsCompleted,
      matchCompleted,
      settledPredictionsCount: settledPredictions.length,
    };
  });
}

export async function recordMultipleSimulatedBalls(matchId, count = 1, options = {}) {
  const safeCount = Math.min(30, Math.max(1, Number.parseInt(String(count), 10) || 1));
  const results = [];
  for (let i = 0; i < safeCount; i += 1) {
    const res = await recordSimulatedBall(matchId, {
      ...options,
      // Only force on the first ball if count > 1 unless explicitly desired
      forcedEvent: options.forcedEvent && i === 0 ? options.forcedEvent : options.forceAll ? options.forcedEvent : null,
    });
    results.push(res);
  }
  return results;
}
