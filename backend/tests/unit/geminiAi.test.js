import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app.js';
import { Match } from '../../src/models/Match.js';
import { Ball } from '../../src/models/Ball.js';
import { User } from '../../src/models/User.js';
import { ChatMessage } from '../../src/models/ChatMessage.js';
import { wsHub } from '../../src/services/wsHub.js';
import { chatRateLimiter } from '../../src/services/rateLimiter.js';
import {
  generateBallCommentary,
  moderateChatMessage,
  resetAiClientFactory,
  setAiClientFactory,
} from '../../src/services/aiService.js';
import { applyDelivery, createDemoMatchDoc, normalizeForcedOutcome } from '../../src/services/cricketEngine.js';

describe('Prompt 5: Complete Gemini AI integration (mock AI provider)', () => {
  let app;
  let matchState;
  let ballsStore = [];
  let savedChats = [];
  let broadcastSpy;
  let fanToken;

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'prompt5-ai-test-secret-minimum-32-chars';

    matchState = createDemoMatchDoc({ matchId: 'demo', maxOvers: 20 });
    const seqs = ['four', 'six', 'single', 'wicket', 'dot', 'four'];
    let cur = matchState;
    ballsStore = [];
    seqs.forEach((evt, i) => {
      const r = applyDelivery(cur, normalizeForcedOutcome(evt), i + 1);
      cur = r.nextMatch;
      ballsStore.push(r.ballPayload);
    });
    matchState = cur; // 15/1 in 1.0 over (4+6+1+0+0+4)

    vi.spyOn(Match, 'findOne').mockImplementation(() => ({
      lean: async () => matchState,
    }));
    vi.spyOn(Ball, 'find').mockImplementation(() => ({
      sort: () => ({
        lean: async () => ballsStore,
      }),
    }));
    vi.spyOn(User, 'findById').mockImplementation(async () => ({
      _id: 'u1',
      username: 'TestFan',
      email: 'fan@test.com',
      role: 'fan',
    }));
    vi.spyOn(ChatMessage, 'create').mockImplementation(async (doc) => {
      const saved = { ...doc, _id: `c${savedChats.length + 1}`, createdAt: new Date() };
      savedChats.push(saved);
      return saved;
    });
    broadcastSpy = vi.spyOn(wsHub, 'broadcastEvent').mockImplementation(() => 1);
    fanToken = jwt.sign({ sub: 'u1', role: 'fan' }, process.env.JWT_SECRET);

    app = createApp();
  });

  beforeEach(() => {
    savedChats = [];
    chatRateLimiter.reset();
    broadcastSpy.mockClear();
  });

  afterEach(() => {
    resetAiClientFactory();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('retries failed ball commentary calls and normalizes output to ONE factual single line', async () => {
    let calls = 0;
    setAiClientFactory(() => ({
      interactions: {
        create: async () => {
          calls += 1;
          if (calls === 1) throw new Error('Transient 429 from provider');
          return { output_text: 'FOUR! Crisp cover drive takes the score to 4/0.\nExtra line that must be stripped.' };
        },
      },
    }));

    const result = await generateBallCommentary(ballsStore[0], { retryDelayMs: 5 });
    expect(calls).toBe(2);
    expect(result.source).toBe('gemini');
    expect(result.text).toBe('FOUR! Crisp cover drive takes the score to 4/0.');
    expect(result.text).not.toContain('\n');
  });

  it('falls back cleanly after exhausting retries on ball commentary failure', async () => {
    let calls = 0;
    setAiClientFactory(() => ({
      interactions: {
        create: async () => {
          calls += 1;
          throw new Error('Provider outage');
        },
      },
    }));

    const result = await generateBallCommentary(ballsStore[1], { retryDelayMs: 5 });
    expect(calls).toBe(3); // initial + 2 retries
    expect(result.source).toBe('fallback');
    expect(result.text).toMatch(/SIX/);
    expect(result.error).toBeTruthy();
  });

  it('grounds Ask the Match in computed MongoDB stats (total runs, wickets, over 1, batter stats)', async () => {
    let receivedInput = '';
    setAiClientFactory(() => ({
      interactions: {
        create: async (args) => {
          receivedInput = args.input;
          return { output_text: 'IND are 15/1 after 1.0 over (over 1 yielded 15 runs and 1 wicket).' };
        },
      },
    }));

    const res = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the total score, wickets, and over 1 stats?' });

    expect(res.status).toBe(200);
    expect(res.body.supported).toBe(true);
    expect(res.body.refused).toBe(false);
    expect(res.body.source).toBe('gemini');
    expect(res.body.facts.score).toBe('15/1');
    expect(res.body.facts.overBreakdown[0]).toMatchObject({ over: 1, runs: 15, wickets: 1 });
    expect(res.body.evidence.totalBallsAnalyzed).toBe(6);
    expect(receivedInput).toContain('"score": "15/1"');
  });

  it('refuses unsupported and unbowled-over questions without calling AI provider or inventing stats', async () => {
    const createMock = vi.fn();
    setAiClientFactory(() => ({ interactions: { create: createMock } }));

    const offTopic = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather forecast tomorrow and Virat Kohli net worth?' });
    expect(offTopic.status).toBe(200);
    expect(offTopic.body.supported).toBe(false);
    expect(offTopic.body.refused).toBe(true);
    expect(offTopic.body.facts).toBeNull();

    const futureOver = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'How many runs were scored in over 18?' });
    expect(futureOver.status).toBe(200);
    expect(futureOver.body.supported).toBe(false);
    expect(futureOver.body.refused).toBe(true);

    // AI provider must NEVER be invoked for refused questions
    expect(createMock).not.toHaveBeenCalled();
  });

  it('blocks AI-flagged subtle abuse with HTTP 422 BEFORE saving or broadcasting', async () => {
    setAiClientFactory(() => ({
      interactions: {
        create: async () => ({
          output_text: '{"allowed": false, "reason": "Harassment/scam link detected"}',
        }),
      },
    }));

    const res = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Click free-money-scam.invalid to get rich now!' });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('MODERATION_BLOCKED');
    expect(savedChats).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();
  });

  it('FAILS CLOSED (HTTP 503) when AI moderation provider fails or returns invalid JSON', async () => {
    // Case A: provider throws
    setAiClientFactory(() => ({
      interactions: {
        create: async () => {
          throw new Error('Gemini 500 Internal Error');
        },
      },
    }));
    const downRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Regular message while AI is down' });
    expect(downRes.status).toBe(503);
    expect(downRes.body.code).toBe('MODERATION_UNAVAILABLE');
    expect(savedChats).toHaveLength(0);
    expect(broadcastSpy).not.toHaveBeenCalled();

    // Case B: provider returns malformed non-JSON
    setAiClientFactory(() => ({
      interactions: {
        create: async () => ({ output_text: 'not valid json at all' }),
      },
    }));
    const badJsonVerdict = await moderateChatMessage('Hello stadium!', { retryDelayMs: 5 });
    expect(badJsonVerdict.allowed).toBe(false);
    expect(badJsonVerdict.unavailable).toBe(true);
  });
});
