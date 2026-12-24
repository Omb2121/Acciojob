import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap';
import { useStadiumPageMotion } from '../hooks/useStadiumMotion';
import { BarChart2, CheckCircle2, Loader2, MessageSquare, Plus, Send, ShieldAlert, ShieldCheck, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { ApiError, apiRequest } from '../lib/api';
import { AnimatedNumber, LiveBeacon, useBallImpactBurst } from '../components/BroadcastMotion';
import type { ChatMessage, PollRecord } from '../types';

const REACTION_EMOJIS = ['🔥', '🎉', '👏', '😱'] as const;

export function ChatPage() {
  const prefersReduced = useReducedMotion();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { user } = useAuth();
  useStadiumPageMotion(pageRef, []);
  const {
    chatMessages,
    polls,
    onlineFans,
    balls,
    appendChatMessage,
    updateMessageReactions,
    upsertPoll,
    refreshCommunity,
    matchId,
    wsStatus,
  } = useMatch();

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [remaining, setRemaining] = useState<number>(5);
  const [notice, setNotice] = useState<{ status: '422' | '429' | 'err'; text: string } | null>(null);
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string; key: number } | null>(null);
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollQ, setPollQ] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollBusy, setPollBusy] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const [poppedKey, setPoppedKey] = useState<string | null>(null);
  const onlineBadgeRef = useRef<HTMLSpanElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Subtle GSAP pulse whenever real WS online fan count changes
  useGSAP(
    () => {
      const el = onlineBadgeRef.current;
      if (!el || onlineFans === 0) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(el, { scale: 1.08 }, { scale: 1, duration: 0.35, ease: 'back.out(2)', clearProps: 'transform' });
      });
      return () => mm.revert();
    },
    { dependencies: [onlineFans] }
  );

  const liveBurst = useBallImpactBurst(balls[0] || null);

  useEffect(() => {
    refreshCommunity();
  }, [refreshCommunity]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
  }, [chatMessages.length, prefersReduced]);

  function pushToast(tone: 'ok' | 'err', msg: string) {
    setToast({ tone, text: msg, key: Date.now() });
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setNotice(null);

    try {
      const res = await apiRequest<{ message: ChatMessage; rateLimit?: { remaining: number } }>(
        `/api/matches/${matchId}/chat`,
        {
          method: 'POST',
          body: JSON.stringify({ text: trimmed }),
        }
      );
      appendChatMessage(res.message);
      if (typeof res.rateLimit?.remaining === 'number') setRemaining(res.rateLimit.remaining);
      setText('');
      pushToast('ok', 'Message verified & broadcast to lounge.');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setNotice({ status: '422', text: `HTTP 422 Blocked: ${err.message}` });
          pushToast('err', 'Message blocked by AI moderation (422).');
        } else if (err.status === 429) {
          setNotice({ status: '429', text: `HTTP 429 Rate Limit: ${err.message}` });
          pushToast('err', 'Slow down — max 5 messages per 10 seconds.');
        } else if (err.status === 503) {
          setNotice({ status: 'err', text: `HTTP 503 Safety Hold: ${err.message}` });
        } else {
          setNotice({ status: 'err', text: err.message });
        }
      } else {
        setNotice({ status: 'err', text: 'Failed to send message.' });
      }
    } finally {
      setSending(false);
    }
  }

  async function handleReact(msgId: string, emoji: string) {
    if (!user) {
      pushToast('err', 'Sign in to react to messages.');
      return;
    }
    setPoppedKey(`${msgId}-${emoji}`);
    try {
      const res = await apiRequest<{ messageId: string; reactions: Record<string, number> }>(
        `/api/matches/${matchId}/chat/${msgId}/react`,
        { method: 'POST', body: JSON.stringify({ emoji }) }
      );
      updateMessageReactions(res.messageId, res.reactions);
    } catch {
      pushToast('err', 'Could not save reaction.');
    }
  }

  async function handleCreatePoll(e: React.FormEvent) {
    e.preventDefault();
    setPollError(null);
    const options = [pollOpt1.trim(), pollOpt2.trim()].filter(Boolean);
    if (pollQ.trim().length < 5 || options.length < 2) {
      setPollError('Enter a question (5+ chars) and two options.');
      return;
    }
    setPollBusy(true);
    try {
      const res = await apiRequest<{ poll: PollRecord }>(`/api/matches/${matchId}/polls`, {
        method: 'POST',
        body: JSON.stringify({ question: pollQ.trim(), options }),
      });
      upsertPoll(res.poll);
      setPollQ('');
      setPollOpt1('');
      setPollOpt2('');
      setShowPollForm(false);
      pushToast('ok', 'Live match poll published!');
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Unable to create poll.');
    } finally {
      setPollBusy(false);
    }
  }

  async function handleVote(pollId: string, optionId: string) {
    if (!user) {
      setPollError('Sign in to vote in live polls.');
      return;
    }
    setPollError(null);
    try {
      const res = await apiRequest<{ poll: PollRecord }>(`/api/matches/${matchId}/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      upsertPoll(res.poll);
      pushToast('ok', 'Vote recorded!');
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Vote rejected.');
    }
  }

  return (
    <div ref={pageRef} className="space-y-4">
      {/* Compact Header */}
      <div data-gsap="hero" className="flex flex-wrap items-end justify-between gap-2.5">
        <div>
          <h1 className="font-display type-page font-bold text-white">Fan Community & Lounge</h1>
          <p className="text-xs text-slate-400">
            Rate-limited <strong className="text-white">5 msg / 10s</strong> • AI moderation (<strong className="text-rose-300">HTTP 422</strong>) • Zero fake users or messages
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span ref={onlineBadgeRef} className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 text-cyan-200 stat-mono">
            <Users className="h-3.5 w-3.5" />
            <AnimatedNumber value={onlineFans} /> connected
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            AI Guard
          </span>
          <span className="inline-flex items-center gap-1.5 stat-mono rounded-full border border-white/10 bg-white/5 px-3 py-1 text-slate-300">
            <LiveBeacon tone={wsStatus === 'live' ? 'emerald' : 'amber'} active={wsStatus !== 'offline'} size="xs" />
            {wsStatus.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Interactive Toast Notification */}
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.key}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
              toast.tone === 'ok'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {toast.tone === 'ok' ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <ShieldAlert className="h-3.5 w-3.5 shrink-0" />}
              {toast.text}
            </span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)} className="p-0.5 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Real-event Boundary / Wicket Reaction Flash */}
      <AnimatePresence mode="wait">
        {liveBurst && (
          <motion.div
            key={`chat-burst-${liveBurst.seq}`}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28 }}
            className={`rounded-xl border px-4 py-2.5 text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
              liveBurst.eventType === 'wicket'
                ? 'border-rose-400/55 bg-rose-500/15 text-rose-200'
                : liveBurst.eventType === 'six'
                ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200 shadow-glow-sm'
                : 'border-cyan-400/55 bg-cyan-500/15 text-cyan-200'
            }`}
          >
            <span>
              {liveBurst.eventType === 'wicket'
                ? `WICKET ON BALL #${liveBurst.seq}!`
                : liveBurst.eventType === 'six'
                ? `MAXIMUM (6) ON BALL #${liveBurst.seq}!`
                : `BOUNDARY (4) ON BALL #${liveBurst.seq}!`}
            </span>
            <span className="stat-mono text-[10px] uppercase tracking-wider opacity-85">Real Live Event</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Full-height Live Chat Area */}
        <div data-gsap="stagger" className="lg:col-span-8 broadcast-panel relative flex flex-col overflow-hidden h-[calc(100dvh-14.5rem)] sm:h-[calc(100vh-245px)] min-h-[390px] max-h-[640px]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400/60 via-emerald-400/80 to-transparent" />
          <div className="flex items-center justify-between border-b border-white/10 bg-stadium-850/70 px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-200 font-semibold">
              <MessageSquare className="h-4 w-4 text-emerald-400" />
              Stadium Lounge • #{matchId}
            </div>
            <span className="stat-mono text-slate-400">{chatMessages.length} real messages</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3" role="log" aria-live="polite">
            {chatMessages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2.5 text-center px-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-400">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <p className="font-display text-sm font-semibold text-slate-200">The stadium lounge is quiet — kick it off!</p>
                <p className="max-w-sm text-xs text-slate-400">
                  Zero fake bots or seeded chatter. Every message comes from an authenticated fan, passes AI moderation, and streams live over WebSocket.
                </p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {chatMessages.map((m) => {
                  const mine = user?.id === m.userId;
                  const initials = m.username.slice(0, 2).toUpperCase();
                  const rx = m.reactions || {};
                  return (
                    <motion.div
                      key={m.id}
                      initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                      className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      <div
                        aria-hidden="true"
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                          m.role === 'admin'
                            ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                            : mine
                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                            : 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
                        }`}
                      >
                        {initials}
                      </div>
                      <div className={`flex flex-col max-w-[82%] ${mine ? 'items-end' : 'items-start'}`}>
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span className="font-semibold text-slate-200">{m.username}</span>
                          {m.role === 'admin' && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                              Admin
                            </span>
                          )}
                          <span className="stat-mono text-[10px] text-slate-400">
                            {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </span>
                        </div>
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words ${
                            mine
                              ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-50'
                              : 'bg-stadium-950/80 border border-white/10 text-slate-100'
                          }`}
                        >
                          {m.text}
                        </div>

                        {/* Touch-friendly emoji reaction buttons with pop animation */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {REACTION_EMOJIS.map((emoji) => {
                            const count = rx[emoji] || 0;
                            const isPopped = poppedKey === `${m.id}-${emoji}`;
                            return (
                              <motion.button
                                key={emoji}
                                type="button"
                                whileTap={{ scale: 0.85 }}
                                animate={isPopped && !prefersReduced ? { scale: [1, 1.24, 1] } : undefined}
                                transition={{ duration: 0.28 }}
                                onClick={() => handleReact(m.id, emoji)}
                                aria-label={`React with ${emoji}`}
                                className={`inline-flex min-h-[34px] min-w-[38px] items-center justify-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                                  count > 0
                                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25'
                                }`}
                              >
                                <span>{emoji}</span>
                                {count > 0 && <span className="stat-mono font-bold">{count}</span>}
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}

            {/* Honest moderation/sending indicator strictly while current user sends */}
            <AnimatePresence>
              {sending && (
                <motion.div
                  key="sending-indicator"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200"
                >
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Running AI moderation &amp; broadcasting...</span>
                </motion.div>
              )}
            </AnimatePresence>

            <div ref={endRef} />
          </div>

          {/* Sticky Composer Above Mobile Keyboard */}
          <div className="border-t border-white/10 bg-stadium-950/90 p-3 sm:p-4 space-y-2">
            {notice && (
              <div
                role="alert"
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                  notice.status === '422'
                    ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                    : 'border-amber-500/45 bg-amber-500/15 text-amber-200'
                }`}
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{notice.text}</span>
              </div>
            )}

            {!user ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs text-slate-400">Sign in to post messages, react, and vote in live polls.</span>
                <Link to="/auth" className="btn-primary !min-h-[40px] !py-2 !text-xs">Sign In</Link>
              </div>
            ) : (
              <form onSubmit={handleSend} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={400}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Cheer respectfully (max 5 / 10s)..."
                  aria-label="Chat message"
                  className="input-field flex-1"
                />
                <button type="submit" disabled={sending || !text.trim()} className="btn-primary shrink-0 !px-4">
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            )}
            {user && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                <span>
                  Fan chat (moderated before broadcast). Need live match answers?{' '}
                  <Link to="/ask" className="font-semibold text-cyan-300 hover:underline">
                    Ask AI →
                  </Link>
                </span>
                <span className="stat-mono font-semibold text-slate-300">Quota: {remaining}/5</span>
              </div>
            )}
          </div>
        </div>

        {/* Live Match Polls Column */}
        <div data-gsap="stagger" className="lg:col-span-4 space-y-4">
          <div className="broadcast-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart2 className="h-4 w-4 text-cyan-400" />
                <h2 className="font-display text-sm font-bold text-white">Live Match Polls</h2>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={() => setShowPollForm((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:border-emerald-400/40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Poll
                </button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {showPollForm && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleCreatePoll}
                  className="overflow-hidden space-y-2 rounded-xl border border-white/10 bg-stadium-950/75 p-3"
                >
                  <input
                    type="text"
                    value={pollQ}
                    onChange={(e) => setPollQ(e.target.value)}
                    placeholder="Poll question (e.g. Next wicket in 2 overs?)"
                    className="input-field !py-2 !text-xs"
                  />
                  <input
                    type="text"
                    value={pollOpt1}
                    onChange={(e) => setPollOpt1(e.target.value)}
                    placeholder="Option 1"
                    className="input-field !py-2 !text-xs"
                  />
                  <input
                    type="text"
                    value={pollOpt2}
                    onChange={(e) => setPollOpt2(e.target.value)}
                    placeholder="Option 2"
                    className="input-field !py-2 !text-xs"
                  />
                  <button type="submit" disabled={pollBusy} className="btn-primary w-full !py-2 !text-xs">
                    {pollBusy ? 'Creating...' : 'Launch Poll'}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>

            {pollError && <p className="text-[11px] text-rose-300">{pollError}</p>}

            {polls.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No polls yet. {user ? 'Click "New Poll" to ask fellow fans!' : 'Sign in to create or vote on live polls.'}
              </p>
            ) : (
              <div className="space-y-3">
                <AnimatePresence initial={false}>
                  {polls.map((poll) => (
                    <motion.div
                      key={poll.id}
                      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-xl border border-white/10 bg-stadium-950/65 p-3 space-y-2"
                    >
                      <p className="text-xs font-semibold text-white">{poll.question}</p>
                      <div className="space-y-1.5">
                        {poll.options.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleVote(poll.id, opt.id)}
                            className="relative min-h-[42px] w-full overflow-hidden rounded-lg border border-white/10 bg-stadium-900/70 px-3 py-2 text-left text-xs transition hover:border-emerald-400/45"
                          >
                            <motion.div
                              initial={false}
                              animate={{ width: `${opt.pct}%` }}
                              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                              className="absolute inset-y-0 left-0 bg-emerald-500/20"
                            />
                            <div className="relative flex items-center justify-between gap-2">
                              <span className="text-slate-100">{opt.label}</span>
                              <span className="stat-mono text-[11px] font-bold text-emerald-300">
                                {opt.pct}% ({opt.votes})
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>By {poll.createdByUsername}</span>
                        <span className="stat-mono">{poll.totalVotes} vote{poll.totalVotes === 1 ? '' : 's'}</span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
