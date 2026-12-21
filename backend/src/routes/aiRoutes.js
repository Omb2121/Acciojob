import { Router } from 'express';
import { z } from 'zod';
import { askTheMatch } from '../services/askMatchService.js';

const router = Router();

const askSchema = z.object({
  question: z.string().trim().min(2).max(300),
});

router.post('/:id/ask', async (req, res, next) => {
  try {
    const parsed = askSchema.parse(req.body);
    const result = await askTheMatch({
      matchId: req.params.id,
      question: parsed.question,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
