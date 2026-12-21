import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';
import { authRateLimiter } from '../services/rateLimiter.js';

const router = Router();

function limitAuthByIp(req, res, next) {
  const key = req.ip || req.socket?.remoteAddress || 'unknown';
  const result = authRateLimiter.check(key);
  if (!result.allowed) {
    res.set('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
    return res.status(429).json({
      error: 'Too many authentication attempts. Please wait a moment and try again.',
      code: 'AUTH_RATE_LIMITED',
    });
  }
  return next();
}

const signupSchema = z.object({
  username: z.string().trim().min(2).max(32),
  email: z.string().trim().email().max(120),
  password: z.string().min(6).max(128),
  favoriteTeam: z.string().trim().max(12).optional(),
  // Intentionally ignore any `role` field sent by public clients
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

router.post('/signup', limitAuthByIp, async (req, res, next) => {
  try {
    const parsed = signupSchema.parse(req.body);
    const email = parsed.email.toLowerCase();

    const existingEmail = await User.findOne({ email }).lean();
    if (existingEmail) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        code: 'DUPLICATE_EMAIL',
      });
    }

    const escapedUsername = parsed.username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existingUsername = await User.findOne({
      username: { $regex: new RegExp(`^${escapedUsername}$`, 'i') },
    }).lean();
    if (existingUsername) {
      return res.status(409).json({
        error: 'This username is already taken. Please choose another.',
        code: 'DUPLICATE_USERNAME',
      });
    }

    const passwordHash = await bcrypt.hash(parsed.password, 10);

    // SECURITY INVARIANT: Public signup ALWAYS enforces role = 'fan'.
    // Never accept role from req.body!
    const user = await User.create({
      username: parsed.username,
      email,
      passwordHash,
      role: 'fan',
      favoriteTeam: parsed.favoriteTeam || 'IND',
    });

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', limitAuthByIp, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const email = parsed.email.toLowerCase();

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const ok = await bcrypt.compare(parsed.password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken(user);
    return res.json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  return res.json({ user: req.user.toSafeJSON() });
});

export default router;
