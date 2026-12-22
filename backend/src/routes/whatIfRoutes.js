import { Router } from 'express';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { runBallForkWhatIf, runWhatIfSimulation } from '../services/whatIfService.js';
import { generateWhatIfExplanation } from '../services/aiService.js';

const router = Router();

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

router.post('/:id/what-if', async (req, res, next) => {
  try {
    const parsed = whatIfSchema.parse(req.body || {});
    const match = await Match.findOne({ matchId: req.params.id }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${req.params.id}" not found.` });
    }

    let simulation;
    if (parsed.targetSeq && parsed.replacementEvent) {
      // Read-only load of stored balls to reconstruct pre-delivery state cleanly
      const storedBalls = await Ball.find({ matchId: req.params.id }).sort({ seq: 1 }).lean();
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
