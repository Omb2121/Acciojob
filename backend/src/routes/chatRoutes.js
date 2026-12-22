import { Router } from 'express';
import { z } from 'zod';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { chatRateLimiter } from '../services/rateLimiter.js';
import { moderateChatMessage } from '../services/aiService.js';
import { wsHub } from '../services/wsHub.js';

const router = Router();

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(400, 'Message cannot exceed 400 characters'),
});

router.get('/:id/chat', async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit ?? '50'), 10) || 50));
    const messages = await ChatMessage.find({ matchId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({
      matchId: req.params.id,
      messages: messages.reverse().map((m) => ({
        id: m._id.toString(),
        matchId: m.matchId,
        userId: m.userId.toString(),
        username: m.username,
        role: m.role,
        text: m.text,
        moderation: m.moderation,
        reactions: m.reactions || {},
        createdAt: m.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/chat', requireAuth, async (req, res, next) => {
  try {
    const parsed = chatSchema.parse(req.body);
    const userKey = req.user._id.toString();

    // Enforce max 5 messages per 10 seconds per user
    const rate = chatRateLimiter.check(userKey);
    if (!rate.allowed) {
      res.set('Retry-After', String(Math.ceil(rate.retryAfterMs / 1000)));
      return res.status(429).json({
        error: `Rate limit exceeded: max ${rate.limit} messages per ${rate.windowMs / 1000} seconds.`,
        code: 'RATE_LIMITED',
        retryAfterMs: rate.retryAfterMs,
        remaining: 0,
      });
    }

    // AI + rule-based moderation: block abusive messages with HTTP 422
    // Fail closed with HTTP 503 if the AI moderation provider is unavailable
    const moderation = await moderateChatMessage(parsed.text);
    if (!moderation.allowed) {
      const statusCode = moderation.unavailable ? 503 : 422;
      return res.status(statusCode).json({
        error: moderation.reason || 'Message blocked by AI moderation.',
        code: moderation.unavailable ? 'MODERATION_UNAVAILABLE' : 'MODERATION_BLOCKED',
        moderation,
      });
    }

    const saved = await ChatMessage.create({
      matchId: req.params.id,
      userId: req.user._id,
      username: req.user.username,
      role: req.user.role,
      text: parsed.text,
      moderation: {
        allowed: true,
        source: moderation.source,
        confidence: moderation.confidence,
      },
    });

    const payload = {
      id: saved._id.toString(),
      matchId: saved.matchId,
      userId: saved.userId.toString(),
      username: saved.username,
      role: saved.role,
      text: saved.text,
      moderation: saved.moderation,
      reactions: saved.reactions || {},
      createdAt: saved.createdAt,
    };

    wsHub.broadcastEvent(req.params.id, {
      type: 'chat',
      matchId: req.params.id,
      message: payload,
    });

    return res.status(201).json({
      message: payload,
      rateLimit: {
        remaining: rate.remaining,
        limit: rate.limit,
        windowMs: rate.windowMs,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
