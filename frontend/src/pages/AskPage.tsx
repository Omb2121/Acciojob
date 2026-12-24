import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { gsap, useGSAP } from '../lib/gsap';
import { useStadiumPageMotion } from '../hooks/useStadiumMotion';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { apiRequest } from '../lib/api';
import { RechartsMomentumChart } from '../components/RechartsAnalytics';
import type { AskResponse } from '../types';

const SUGGESTED_QUESTIONS = [
  'Why has match momentum changed?',
  'How is the current partnership performing?',
  "What is India's projected score?",
  'Which bowler has performed better?',
  "What are the team's possible strategies?",
  'What is tomorrow’s weather forecast and Virat Kohli’s net worth?',
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function AskPage() {
  const prefersReduced = useReducedMotion();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { matchId, match, intelligence } = useMatch();
  useStadiumPageMotion(pageRef, []);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeQuery, setActiveQuery] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; question: string } | null>(null);
  const [history, setHistory] = useState<AskResponse[]>([]);
  const [expandedEvidence, setExpandedEvidence] = useState<Record<number, boolean>>({});
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const speechSupported = getSpeechRecognitionCtor() !== null;
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // GSAP entrance timeline on each newly appended assistant response
  useGSAP(
    () => {
      const container = threadRef.current;
      if (!container || history.length === 0) return;
      const articles = container.querySelectorAll<HTMLElement>('[data-gsap="ask-msg"]');
      const last = articles[articles.length - 1];
      if (!last) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from(last, { y: 20, opacity: 0, scale: 0.985, duration: 0.5, ease: 'power3.out', clearProps: 'transform,opacity' });
      });
      return () => mm.revert();
    },
    { scope: threadRef, dependencies: [history.length] }
  );

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
  }, [history.length, loading, prefersReduced]);

  async function askQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setError(null);
    setActiveQuery(trimmed);
    setLoading(true);
    setQuestion('');
    try {
      const res = await apiRequest<AskResponse>(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setHistory((prev) => [...prev, res]);
    } catch (err) {
      setError({
        text: err instanceof Error ? err.message : 'Failed to reach Krikbuzz AI.',
        question: trimmed,
      });
    } finally {
      setLoading(false);
      setActiveQuery(null);
    }
  }

  async function copyAnswer(text: string, idx: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
    } catch {
      // ignore clipboard restrictions
    }
  }

  function toggleSpeak(text: string, idx: number) {
    if (!ttsSupported) return;
    if (speakingIdx === idx) {
      window.speechSynthesis.cancel();
      setSpeakingIdx(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.onend = () => setSpeakingIdx((curr) => (curr === idx ? null : curr));
    utter.onerror = () => setSpeakingIdx(null);
    setSpeakingIdx(idx);
    window.speechSynthesis.speak(utter);
  }

  function toggleVoiceAsk() {
    setVoiceNote(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNote('Voice input is not supported in this browser (try Chrome or Edge).');
      return;
    }
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let latestTranscript = '';

      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          parts.push(event.results[i][0]?.transcript || '');
        }
        latestTranscript = parts.join(' ').trim();
        setQuestion(latestTranscript);
      };
      rec.onerror = (event) => {
        setListening(false);
        setVoiceNote(
          event.error === 'not-allowed'
            ? 'Microphone permission denied in browser settings.'
            : `Voice recognition stopped (${event.error || 'error'}).`
        );
      };
      rec.onend = () => {
        setListening(false);
        if (latestTranscript.trim()) {
          void askQuestion(latestTranscript);
        }
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNote('Could not start microphone recognition.');
    }
  }

  return (
    <div ref={pageRef} className="mx-auto flex max-w-4xl flex-col h-[calc(100dvh-11.75rem)] sm:h-auto min-h-[460px] gap-3 sm:gap-5">
      {/* Compact Header */}
      <div data-gsap="hero" className="space-y-1 shrink-0">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
          <Database className="h-3 w-3" />
          Backend-Computed MongoDB Truth
        </div>
        <h1 className="font-display type-page font-bold text-white">Ask Krikbuzz AI</h1>
        <p className="hidden sm:block text-xs sm:text-sm text-slate-400">
          Observed facts calculated strictly from persisted MongoDB deliveries (seq #1–#{match?.lastSeq || 0}), paired with grounded Gemini explanations. Unsupported trivia is cleanly refused.
        </p>
      </div>

      {/* Horizontal Question Suggestions (scroll-snap on mobile, wrap on desktop) */}
      <div data-gsap="hero" className="shrink-0 space-y-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Suggested Match Questions
        </span>
        <div className="flex sm:flex-wrap gap-2 overflow-x-auto pb-1 snap-x">
          {SUGGESTED_QUESTIONS.map((q) => (
            <motion.button
              key={q}
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={loading}
              onClick={() => askQuestion(q)}
              className="shrink-0 snap-start whitespace-nowrap sm:whitespace-normal rounded-xl border border-white/10 bg-stadium-900/80 px-3 py-2 text-left text-xs text-slate-200 transition hover:border-emerald-400/45 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:opacity-50 min-h-[40px]"
            >
              {q}
            </motion.button>
          ))}
        </div>
      </div>

      {/* Conversational Thread */}
      <div
        ref={threadRef}
        className="flex-1 overflow-y-auto space-y-4 pr-1 sm:min-h-[300px]"
        role="log"
        aria-live="polite"
      >
        {history.length === 0 && !loading && !error ? (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="broadcast-panel p-8 sm:p-12 text-center space-y-2.5"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300 shadow-glow-sm">
              <Bot className="h-6 w-6" />
            </div>
            <p className="font-display text-base font-semibold text-white">Your Grounded Cricket Analyst</p>
            <p className="mx-auto max-w-md text-xs text-slate-400 leading-relaxed">
              Tap a suggested question above or ask anything about live scores, momentum, partnerships, bowlers, or strategy. Off-match trivia returns a clear refusal.
            </p>
          </motion.div>
        ) : (
          <AnimatePresence initial={false}>
            {history.map((item, idx) => {
              const showChart =
                !item.refused &&
                /momentum|over|projected|projection|score/i.test(item.question) &&
                (intelligence?.momentum?.length ?? 0) > 0;
              const isEvidenceOpen = Boolean(expandedEvidence[idx]);

              return (
                <article
                  data-gsap="ask-msg"
                  key={`${idx}-${item.question}`}
                  className="space-y-2.5"
                >
                  {/* User Bubble */}
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-md border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-sm font-medium text-emerald-50">
                      {item.question}
                    </div>
                  </div>

                  {/* Assistant Bubble */}
                  <div
                    className={`broadcast-panel p-4 sm:p-5 space-y-3 border ${
                      item.refused ? 'border-amber-500/40 bg-amber-950/15' : 'border-emerald-500/25'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.refused ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            <ShieldAlert className="h-3 w-3" />
                            Refused (Unsupported)
                          </span>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                              {item.source === 'gemini' ? <Sparkles className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                              {item.source === 'gemini' ? 'Grounded Gemini' : 'Verified DB Facts'}
                            </span>
                            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-300">
                              Facts: MongoDB
                            </span>
                            {/project|win|forecast|strategy/i.test(item.question) && (
                              <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] text-cyan-200">
                                Includes Model Estimate
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {ttsSupported && (
                          <button
                            type="button"
                            onClick={() => toggleSpeak(item.answer, idx)}
                            aria-label={speakingIdx === idx ? 'Stop reading answer' : 'Read answer aloud'}
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              speakingIdx === idx
                                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                                : 'border-white/10 bg-white/5 text-slate-300 hover:border-cyan-400/40 hover:text-white'
                            }`}
                          >
                            {speakingIdx === idx ? (
                              <>
                                <VolumeX className="h-3 w-3" />
                                Stop
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3 w-3" />
                                Listen
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => copyAnswer(item.answer, idx)}
                          aria-label="Copy response"
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-emerald-400/40 hover:text-white"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-slate-100">{item.answer}</p>

                    {item.facts && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                        <FactMini label="Score" value={item.facts.score} />
                        <FactMini label="Overs" value={item.facts.overs} />
                        <FactMini label="CRR" value={item.facts.runRate.toFixed(2)} />
                        <FactMini label="Extras" value={String(item.facts.extras.total)} />
                      </div>
                    )}

                    {/* Animated inline Recharts momentum chart when relevant */}
                    {showChart && (
                      <div className="pt-1">
                        <RechartsMomentumChart
                          data={intelligence!.momentum}
                          height={180}
                          title="Supporting Momentum Trend (Real Over Data)"
                        />
                      </div>
                    )}

                    {/* Expandable Evidence & Citations Section */}
                    {(item.citations.length > 0 || item.evidence) && (
                      <div className="border-t border-white/10 pt-2">
                        <button
                          type="button"
                          aria-expanded={isEvidenceOpen}
                          onClick={() =>
                            setExpandedEvidence((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 text-[11px] font-semibold text-slate-300 transition hover:text-emerald-300"
                        >
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${isEvidenceOpen ? 'rotate-180' : ''}`}
                          />
                          {isEvidenceOpen ? 'Hide verified evidence' : 'Inspect verified evidence & citations'}
                        </button>
                        <AnimatePresence initial={false}>
                          {isEvidenceOpen && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.2 }}
                              className="overflow-hidden"
                            >
                              <div className="mt-2 flex flex-wrap gap-2 rounded-xl border border-white/10 bg-stadium-950/75 p-3">
                                {item.evidence && (
                                  <span className="stat-mono rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                                    Balls analyzed: {item.evidence.totalBallsAnalyzed} (Inn {item.evidence.innings}, seq #{item.evidence.seqRange.first}–#{item.evidence.seqRange.last})
                                  </span>
                                )}
                                {item.citations.map((c) => (
                                  <span
                                    key={c}
                                    className="stat-mono rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-300"
                                  >
                                    {c}
                                  </span>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </AnimatePresence>
        )}

        {/* Animated Typing Indicator while awaiting real Gemini API */}
        <AnimatePresence>
          {loading && (
            <motion.div
              key="ai-typing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-2"
            >
              {activeQuery && (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-sm text-emerald-50">
                    {activeQuery}
                  </div>
                </div>
              )}
              <div className="inline-flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-stadium-900/90 px-4 py-3 text-xs text-slate-300">
                <Bot className="h-4 w-4 text-emerald-400" />
                <span>Analyzing persisted MongoDB records</span>
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  {[0, 1, 2].map((d) => (
                    <motion.span
                      key={d}
                      animate={prefersReduced ? undefined : { y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.16 }}
                      className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                    />
                  ))}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Clear Error + Retry State */}
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/45 bg-rose-500/15 px-4 py-3 text-xs text-rose-100"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-300" />
              <span>{error.text}</span>
            </div>
            <button
              type="button"
              onClick={() => askQuestion(error.question)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1 font-semibold text-white hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* Sticky Message Composer */}
      {voiceNote && (
        <div role="status" className="shrink-0 rounded-xl border border-amber-400/35 bg-amber-950/20 px-3 py-1.5 text-[11px] text-amber-200 flex items-center justify-between gap-2">
          <span>{voiceNote}</span>
          <button type="button" onClick={() => setVoiceNote(null)} className="font-semibold text-amber-300 hover:text-white">
            Dismiss
          </button>
        </div>
      )}
      <form
        data-gsap="stagger"
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(question);
        }}
        className="shrink-0 broadcast-panel p-2.5 sm:p-3 flex items-center gap-2 border border-emerald-500/25 shadow-2xl"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={listening ? 'Listening... speak your cricket question' : 'Ask about score, momentum, partnership, bowlers...'}
          aria-label="Ask the match a question"
          className="input-field flex-1 !border-white/10"
        />
        {speechSupported && (
          <button
            type="button"
            disabled={loading}
            onClick={toggleVoiceAsk}
            aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
            aria-pressed={listening}
            title={listening ? 'Stop listening' : 'Voice Ask the Match'}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
              listening
                ? 'border-rose-400/70 bg-rose-500/25 text-rose-200 animate-pulse'
                : 'border-white/15 bg-white/5 text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200'
            } disabled:opacity-40`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
        <button type="submit" disabled={loading || !question.trim()} className="btn-primary shrink-0 !px-4">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </div>
  );
}

function FactMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-stadium-950/70 px-3 py-2">
      <span className="block text-[10px] uppercase tracking-wider text-slate-400">{label}</span>
      <span className="stat-mono text-sm font-bold text-emerald-300">{value}</span>
    </div>
  );
}
