import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { LoginApproval } from '../models/LoginApproval.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';
import { authRateLimiter } from '../services/rateLimiter.js';
import { sendLoginApprovalEmail } from '../services/emailService.js';
import { getDbMode } from '../config/db.js';

const router = Router();

const CHALLENGE_TTL_MS = 3 * 60_000; // 3 minutes

function sha256Hex(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

function safeHashEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'hex');
  const bufB = Buffer.from(String(b || ''), 'hex');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveSafeFrontendOrigin(requestedOrigin) {
  if (!requestedOrigin) return 'http://127.0.0.1:5173';
  try {
    const u = new URL(requestedOrigin);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return `${u.protocol}//${u.host}`;
    }
  } catch {
    // fallback below
  }
  return 'http://127.0.0.1:5173';
}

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
      return res.status(401).json({
        error:
          getDbMode() === 'in-memory'
            ? 'Invalid email or password. Note: local in-memory DB resets accounts on restart — click Sign Up to create this account.'
            : 'Invalid email or password.',
        code: getDbMode() === 'in-memory' ? 'IN_MEMORY_USER_MISSING' : 'INVALID_CREDENTIALS',
      });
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

// ═════════════════════════════════════════════════════════════════════════════
// 2FA Cross-Device Phone Approval ("Yes, it's me") Flow
// Existing POST /api/auth/login remains intact for REST API contract tests.
// ═════════════════════════════════════════════════════════════════════════════

const twoFaStartSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  frontendOrigin: z.string().trim().max(240).optional(),
});

router.post('/login/2fa/start', limitAuthByIp, async (req, res, next) => {
  try {
    const parsed = twoFaStartSchema.parse(req.body);
    const email = parsed.email.toLowerCase();

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({
        error:
          getDbMode() === 'in-memory'
            ? 'Account not found in the local in-memory database (accounts reset on server restart). Click Sign Up to create it.'
            : 'Invalid email or password.',
        code: getDbMode() === 'in-memory' ? 'IN_MEMORY_USER_MISSING' : 'INVALID_CREDENTIALS',
      });
    }

    const ok = await bcrypt.compare(parsed.password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const challengeId = crypto.randomBytes(12).toString('hex');
    const approvalSecret = crypto.randomBytes(24).toString('hex');
    const pollSecret = crypto.randomBytes(24).toString('hex');
    const matchCode = String(crypto.randomInt(10, 100));
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

    const origin = resolveSafeFrontendOrigin(parsed.frontendOrigin || req.headers.origin);
    const approvalUrl = `${origin}/auth/approve?id=${encodeURIComponent(challengeId)}&secret=${encodeURIComponent(approvalSecret)}`;
    const ipAddress = String(req.headers['x-forwarded-for'] || req.ip || 'unknown').split(',')[0].trim();
    const userAgent = String(req.headers['user-agent'] || 'Web Browser').slice(0, 140);

    const emailResult = await sendLoginApprovalEmail({
      to: user.email,
      username: user.username,
      matchCode,
      approvalUrl,
      ipAddress,
      userAgent,
    });

    await LoginApproval.create({
      challengeId,
      secretHash: sha256Hex(approvalSecret),
      pollSecretHash: sha256Hex(pollSecret),
      matchCode,
      userId: user._id,
      email: user.email,
      username: user.username,
      role: user.role,
      status: 'pending',
      deliveryChannel: emailResult.channel,
      ipAddress,
      userAgent,
      expiresAt,
    });

    return res.status(202).json({
      challengeId,
      matchCode,
      expiresAt: expiresAt.toISOString(),
      deliveryChannel: emailResult.channel,
      emailSent: emailResult.sent,
      deliveryNote: emailResult.reason || `Approval email sent to ${user.email}.`,
      // Only expose the direct approval link/QR payload when real email delivery is not configured
      approvalUrl: emailResult.sent ? null : approvalUrl,
      pollSecret,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/login/2fa/details', limitAuthByIp, async (req, res, next) => {
  try {
    const id = String(req.query.id || '').trim();
    const secret = String(req.query.secret || '').trim();
    if (!id || !secret) {
      return res.status(400).json({ error: 'Missing challenge id or approval secret.' });
    }

    const doc = await LoginApproval.findOne({ challengeId: id }).lean();
    if (!doc || !safeHashEqual(doc.secretHash, sha256Hex(secret))) {
      return res.status(404).json({ error: 'Sign-in approval request not found or invalid.' });
    }

    const expired = Date.now() > new Date(doc.expiresAt).getTime();
    return res.json({
      challengeId: doc.challengeId,
      email: doc.email,
      username: doc.username,
      matchCode: doc.matchCode,
      status: expired && doc.status === 'pending' ? 'expired' : doc.status,
      ipAddress: doc.ipAddress,
      userAgent: doc.userAgent,
      expiresAt: new Date(doc.expiresAt).toISOString(),
    });
  } catch (err) {
    return next(err);
  }
});

const respondSchema = z.object({
  challengeId: z.string().min(8),
  secret: z.string().min(16),
  decision: z.enum(['approve', 'deny']),
});

router.post('/login/2fa/respond', limitAuthByIp, async (req, res, next) => {
  try {
    const parsed = respondSchema.parse(req.body);
    const doc = await LoginApproval.findOne({ challengeId: parsed.challengeId });
    if (!doc || !safeHashEqual(doc.secretHash, sha256Hex(parsed.secret))) {
      return res.status(404).json({ error: 'Invalid or unknown sign-in approval link.' });
    }

    if (Date.now() > new Date(doc.expiresAt).getTime()) {
      doc.status = 'expired';
      await doc.save();
      return res.status(410).json({ error: 'This sign-in request has expired. Please try signing in again.' });
    }

    if (doc.status !== 'pending') {
      return res.status(409).json({
        error: `This sign-in request was already ${doc.status}.`,
        status: doc.status,
      });
    }

    const nextStatus = parsed.decision === 'approve' ? 'approved' : 'denied';
    const updated = await LoginApproval.findOneAndUpdate(
      { _id: doc._id, status: 'pending' },
      { $set: { status: nextStatus, respondedAt: new Date() } },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(409).json({ error: 'This sign-in request was already handled.' });
    }

    return res.json({
      challengeId: updated.challengeId,
      status: updated.status,
      matchCode: updated.matchCode,
    });
  } catch (err) {
    return next(err);
  }
});

const claimSchema = z.object({
  challengeId: z.string().min(8),
  pollSecret: z.string().min(16),
});

router.post('/login/2fa/claim', limitAuthByIp, async (req, res, next) => {
  try {
    const parsed = claimSchema.parse(req.body);
    const doc = await LoginApproval.findOne({ challengeId: parsed.challengeId }).lean();
    if (!doc || !safeHashEqual(doc.pollSecretHash, sha256Hex(parsed.pollSecret))) {
      return res.status(404).json({ error: 'Unknown or unauthorized approval session.' });
    }

    if (Date.now() > new Date(doc.expiresAt).getTime() && doc.status === 'pending') {
      await LoginApproval.updateOne({ _id: doc._id, status: 'pending' }, { $set: { status: 'expired' } });
      return res.status(410).json({ status: 'expired', error: 'Approval request expired. Please sign in again.' });
    }

    if (doc.status === 'pending') {
      return res.json({ status: 'pending' });
    }
    if (doc.status === 'denied') {
      return res.status(403).json({ status: 'denied', error: 'Sign-in was denied from your phone.' });
    }
    if (doc.status === 'expired' || doc.status === 'consumed') {
      return res.status(410).json({ status: doc.status, error: 'Approval request is no longer valid.' });
    }

    // Single-use atomic claim: only one request can ever exchange approved -> JWT
    const claimed = await LoginApproval.findOneAndUpdate(
      { _id: doc._id, status: 'approved' },
      { $set: { status: 'consumed' } },
      { new: true }
    ).lean();

    if (!claimed) {
      return res.status(410).json({ status: 'consumed', error: 'Approval was already redeemed.' });
    }

    const user = await User.findById(claimed.userId);
    if (!user) {
      return res.status(401).json({ error: 'User account no longer exists.' });
    }

    const token = signAuthToken(user);
    return res.json({
      status: 'approved',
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
