import { Router } from 'express';
import { z } from 'zod';
import {
  deletePushSubscription,
  getVapidPublicKeyInfo,
  savePushSubscription,
} from '../services/pushService.js';

const router = Router();

const subSchema = z.object({
  matchId: z.string().trim().min(1).max(64).optional().default('demo'),
  subscription: z.object({
    endpoint: z.string().url().max(2048),
    keys: z.object({
      p256dh: z.string().min(16).max(256),
      auth: z.string().min(8).max(128),
    }),
  }),
});

router.get('/vapid-public-key', (_req, res) => {
  return res.json(getVapidPublicKeyInfo());
});

router.post('/subscribe', async (req, res, next) => {
  try {
    const parsed = subSchema.parse(req.body || {});
    await savePushSubscription({
      subscription: parsed.subscription,
      matchId: parsed.matchId,
      userAgent: req.headers['user-agent'] || '',
    });
    return res.status(201).json({ subscribed: true, matchId: parsed.matchId });
  } catch (err) {
    return next(err);
  }
});

router.delete('/unsubscribe', async (req, res, next) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim();
    if (!endpoint) {
      return res.status(400).json({ error: 'Missing subscription endpoint.' });
    }
    await deletePushSubscription(endpoint);
    return res.json({ unsubscribed: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
