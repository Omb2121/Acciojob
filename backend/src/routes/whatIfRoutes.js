import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import {
  SUPPORTED_SIMULATION_VERSIONS,
  WHAT_IF_SIMULATION_VERSION,
  runBallForkWhatIf,
  runWhatIfSimulation,
} from '../services/whatIfService.js';
import { generateWhatIfExplanation } from '../services/aiService.js';
import { SlidingWindowRateLimiter } from '../services/rateLimiter.js';

const router = Router();
const sharedReadLimiter = new SlidingWindowRateLimiter({ maxRequests: 20, windowMs: 60_000 });

const whatIfSchema = z.object({
  label: z.string().trim().max(80).optional(),
  iterations: z.number().int().min(100).max(5000).optional().default(1000),
  // Ball-fork counterfactual parameters (Prompt 6 primary mode)
  targetSeq: z.number().int().min(1).optional(),
  replacementEvent: z.enum(['dot', 'single', 'double', 'four', 'six', 'wicket']).optional(),
  // Scenario slider parameters (secondary mode)
  aggressiveness: z.number().min(0.5).max(1.8).optional().default(1.15),
  wicketRisk: z.number().min(0.5).max(2.0).optional().default(1.0),
  boundaryBoost: z.number().min(0.5).max(2.0).optional().default(1.0),
  extraWickets: z.number().int().min(0).max(8).optional().default(0),
  runsDelta: z.number().int().min(-40).max(80).optional().default(0),
  pitchCondition: z.enum(['balanced', 'batting', 'bowling', 'spin']).optional().default('balanced'),
  bowlingPlan: z.enum(['balanced', 'yorkers', 'bouncers', 'spin-choke']).optional().default('balanced'),
  remainingOvers: z.number().int().min(1).max(20).optional(),
  seed: z.number().int().optional(),
});

const sharedWhatIfQuerySchema = z.object({
  ballSeq: z.coerce.number().int().min(1),
  replacementEvent: z.enum(['dot', 'single', 'double', 'four', 'six', 'wicket']),
  seed: z.coerce.number().int().min(-2147483648).max(2147483647),
  simulations: z.coerce.number().int().min(100).max(5000).default(1000),
  simulationVersion: z.string().trim().min(1).default(WHAT_IF_SIMULATION_VERSION),
});

async function loadCycleBallsForFork(match, targetSeq) {
  const targetBall = await Ball.findOne({ matchId: match.matchId, seq: targetSeq }).lean();
  if (!targetBall) {
    const err = new Error(`Ball with seq #${targetSeq} was not found for this match.`);
    err.statusCode = 404;
    throw err;
  }
  const targetCycle = targetBall.cycle ?? targetBall.seasonRound ?? match.seasonRound ?? 1;
  return Ball.find({
    matchId: match.matchId,
    seq: { $lte: targetSeq },
    $or: [{ cycle: targetCycle }, { seasonRound: targetCycle }],
  })
    .sort({ seq: 1 })
    .lean();
}

/**
 * Public, rate-limited, read-only shared simulation endpoint.
 * Recomputes everything strictly from persisted MongoDB records — never trusts client scores/output.
 */
router.get('/:id/what-if/shared', async (req, res, next) => {
  try {
    const rateKey = `whatif-shared:${req.ip || 'unknown'}`;
    const limit = sharedReadLimiter.check(rateKey);
    if (!limit.allowed) {
      return res.status(429).json({
        error: 'Too many shared simulation requests. Please wait a moment and try again.',
        retryAfterMs: limit.retryAfterMs,
      });
    }

    const parsed = sharedWhatIfQuerySchema.parse(req.query || {});
    if (!SUPPORTED_SIMULATION_VERSIONS.includes(parsed.simulationVersion)) {
      return res.status(400).json({
        error: `Unsupported simulationVersion "${parsed.simulationVersion}". Supported: ${SUPPORTED_SIMULATION_VERSIONS.join(', ')}.`,
      });
    }

    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${req.params.id}" not found.` });
    }

    const storedBalls = await loadCycleBallsForFork(match, parsed.ballSeq);
    const simulation = runBallForkWhatIf(match, storedBalls, {
      targetSeq: parsed.ballSeq,
      replacementEvent: parsed.replacementEvent,
      iterations: parsed.simulations,
      seed: parsed.seed,
    });

    const aiExplanation = await generateWhatIfExplanation(simulation);

    return res.json({
      ...simulation,
      shared: true,
      shareParams: {
        matchId: req.params.id,
        ballSeq: parsed.ballSeq,
        replacementEvent: parsed.replacementEvent,
        seed: parsed.seed,
        simulations: parsed.simulations,
        simulationVersion: WHAT_IF_SIMULATION_VERSION,
      },
      aiExplanation: aiExplanation.text,
      explanationSource: aiExplanation.source,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/what-if', async (req, res, next) => {
  try {
    const parsed = whatIfSchema.parse(req.body || {});
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${req.params.id}" not found.` });
    }

    let simulation;
    if (parsed.targetSeq && parsed.replacementEvent) {
      // Read-only load scoped strictly to the target delivery's cycle (avoids scanning old rounds)
      const storedBalls = await loadCycleBallsForFork(match, parsed.targetSeq);
      simulation = runBallForkWhatIf(match, storedBalls, parsed);
    } else if (parsed.targetSeq || parsed.replacementEvent) {
      return res.status(400).json({
        error: 'Both "targetSeq" and "replacementEvent" are required for ball-fork simulation.',
      });
    } else {
      simulation = runWhatIfSimulation(match, parsed);
    }

    const aiExplanation = await generateWhatIfExplanation(simulation);

    return res.json({
      ...simulation,
      aiExplanation: aiExplanation.text,
      explanationSource: aiExplanation.source,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
