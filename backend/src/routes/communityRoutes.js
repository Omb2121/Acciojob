import { Router } from 'express';
import { z } from 'zod';
import { Poll } from '../models/Poll.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { wsHub } from '../services/wsHub.js';

const router = Router();
const ALLOWED_REACTIONS = ['🔥', '🎉', '👏', '😱'];

const createPollSchema = z.object({
  question: z.string().trim().min(5, 'Question too short').max(160),
  options: z.array(z.string().trim().min(1).max(80)).min(2, 'Need at least 2 options').max(4, 'Max 4 options'),
});

const voteSchema = z.object({
  optionId: z.string().trim().min(1),
});

const reactionSchema = z.object({
  emoji: z.enum(['🔥', '🎉', '👏', '😱']),
});

function formatPoll(p, viewerId = null) {
  const totalVotes = (p.options || []).reduce((sum, o) => sum + (o.votes || 0), 0);
  return {
    id: p._id.toString(),
    matchId: p.matchId,
    question: p.question,
    options: p.options.map((o) => ({
      id: o.id,
      label: o.label,
      votes: o.votes,
      pct: totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0,
    })),
    totalVotes,
    hasVoted: Boolean(viewerId && (p.voterIds || []).includes(viewerId)),
    createdByUsername: p.createdByUsername,
    status: p.status,
    createdAt: p.createdAt,
  };
}

router.get('/:id/community', async (req, res, next) => {
  try {
    const wsStats = wsHub.getStats();
    const roomPresence = wsStats.rooms?.[req.params.id] ?? 0;
    const polls = await Poll.find({ matchId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return res.json({
      matchId: req.params.id,
      onlineFans: roomPresence,
      activeConnectionsTotal: wsStats.activeClients,
      polls: polls.map((p) => formatPoll(p)),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/polls', async (req, res, next) => {
  try {
    const polls = await Poll.find({ matchId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    return res.json({
      matchId: req.params.id,
      polls: polls.map((p) => formatPoll(p)),
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/polls', requireAuth, async (req, res, next) => {
  try {
    const parsed = createPollSchema.parse(req.body);
    const created = await Poll.create({
      matchId: req.params.id,
      question: parsed.question,
      options: parsed.options.map((label, i) => ({
        id: `opt-${i + 1}`,
        label,
        votes: 0,
      })),
      voterIds: [],
      createdBy: req.user._id,
      createdByUsername: req.user.username,
      status: 'open',
    });

    const formatted = formatPoll(created.toObject(), req.user._id.toString());
    wsHub.broadcastEvent(req.params.id, {
      type: 'poll_update',
      matchId: req.params.id,
      poll: formatPoll(created.toObject()),
    });

    return res.status(201).json({ poll: formatted });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/polls/:pollId/vote', requireAuth, async (req, res, next) => {
  try {
    const { optionId } = voteSchema.parse(req.body);
    const userIdStr = req.user._id.toString();

    const poll = await Poll.findOne({ _id: req.params.pollId, matchId: req.params.id });
    if (!poll) {
      return res.status(404).json({ error: 'Poll not found.' });
    }
    if (poll.status !== 'open') {
      return res.status(409).json({ error: 'Poll is closed.' });
    }
    if (poll.voterIds.includes(userIdStr)) {
      return res.status(409).json({ error: 'You already voted on this poll.', code: 'DUPLICATE_VOTE' });
    }
    const targetOption = poll.options.find((o) => o.id === optionId);
    if (!targetOption) {
      return res.status(400).json({ error: 'Invalid poll option.' });
    }

    targetOption.votes += 1;
    poll.voterIds.push(userIdStr);
    await poll.save();

    wsHub.broadcastEvent(req.params.id, {
      type: 'poll_update',
      matchId: req.params.id,
      poll: formatPoll(poll.toObject()),
    });

    return res.json({ poll: formatPoll(poll.toObject(), userIdStr) });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/chat/:msgId/react', requireAuth, async (req, res, next) => {
  try {
    const { emoji } = reactionSchema.parse(req.body);
    const msg = await ChatMessage.findOne({ _id: req.params.msgId, matchId: req.params.id });
    if (!msg) {
      return res.status(404).json({ error: 'Message not found.' });
    }

    const reactions = msg.reactions ? new Map(Object.entries(msg.reactions instanceof Map ? Object.fromEntries(msg.reactions) : msg.reactions)) : new Map();
    const userKey = `${emoji}:${req.user._id.toString()}`;
    const reactedUsers = new Set(Array.isArray(msg.reactedUsers) ? msg.reactedUsers : []);

    if (reactedUsers.has(userKey)) {
      reactedUsers.delete(userKey);
      reactions.set(emoji, Math.max(0, (Number(reactions.get(emoji)) || 0) - 1));
    } else {
      reactedUsers.add(userKey);
      reactions.set(emoji, (Number(reactions.get(emoji)) || 0) + 1);
    }

    const cleanCounts = {};
    for (const allowed of ALLOWED_REACTIONS) {
      const c = Number(reactions.get(allowed)) || 0;
      if (c > 0) cleanCounts[allowed] = c;
    }

    msg.reactions = cleanCounts;
    msg.reactedUsers = Array.from(reactedUsers);
    await msg.save();

    wsHub.broadcastEvent(req.params.id, {
      type: 'chat_reaction',
      matchId: req.params.id,
      messageId: msg._id.toString(),
      reactions: cleanCounts,
    });

    return res.json({ messageId: msg._id.toString(), reactions: cleanCounts });
  } catch (err) {
    return next(err);
  }
});

export default router;
