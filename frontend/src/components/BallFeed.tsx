import { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, ChevronDown, Loader2, Sparkles } from 'lucide-react';
import type { BallRecord } from '../types';

function badgeStyle(eventType: BallRecord['eventType']) {
  switch (eventType) {
    case 'four':
      return 'bg-sky-500/20 text-sky-300 border-sky-400/40';
    case 'six':
      return 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50';
    case 'wicket':
      return 'bg-rose-500/25 text-rose-300 border-rose-400/50';
    case 'wide':
    case 'noball':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/40';
    case 'dot':
      return 'bg-white/5 text-slate-400 border-white/10';
    default:
      return 'bg-white/10 text-white border-white/15';
  }
}

function outcomeToken(b: BallRecord) {
  if (b.eventType === 'wicket') return 'W';
  if (b.eventType === 'wide') return 'WD';
  if (b.eventType === 'noball') return 'NB';
  if (b.eventType === 'bye') return `${b.extraRuns}B`;
  if (b.eventType === 'legbye') return `${b.extraRuns}LB`;
  return String(b.totalRuns);
}

function deltaLabel(b: BallRecord) {
  if (b.isWicket) return '+W';
  if (b.totalRuns === 0) return '0';
  return `+${b.totalRuns}`;
}

export function BallFeed({
  balls,
  maxItems = 40,
  highlightSeq = null,
}: {
  balls: BallRecord[];
  maxItems?: number;
  highlightSeq?: number | null;
}) {
  const prefersReduced = useReducedMotion();
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);

  const list = balls.slice(0, maxItems);

  if (list.length === 0) {
    return (
      <div className="glass-panel p-8 text-center text-sm text-slate-400">
        No deliveries received yet. Live balls will stream here automatically via WebSocket.
      </div>
    );
  }

  return (
    <div className="space-y-3" role="feed" aria-label="Ball by ball commentary">
      <div ref={topRef} className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          Commentary Feed ({list.length} shown · Latest first)
        </span>
        {list.length > 4 && (
          <button
            type="button"
            onClick={() => topRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' })}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:border-emerald-400/40"
          >
            <ArrowUp className="h-3 w-3" />
            Latest #{list[0].seq}
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {list.map((b, idx) => {
          const isHighImpact = b.eventType === 'six' || b.eventType === 'four' || b.eventType === 'wicket';
          const isExpanded = expandedSeq === b.seq;
          const isHighlighted = highlightSeq === b.seq;

          const edgeClass = isHighlighted
            ? 'border-amber-400/65 ring-1 ring-amber-400/35'
            : b.eventType === 'six'
            ? 'border-l-2 border-l-emerald-400 shadow-glow-sm'
            : b.eventType === 'four'
            ? 'border-l-2 border-l-cyan-400'
            : b.eventType === 'wicket'
            ? 'border-l-2 border-l-rose-400'
            : '';

          return (
            <motion.article
              key={b.seq}
              layout={idx < 10 ? 'position' : false}
              initial={
                prefersReduced || idx >= 10
                  ? false
                  : {
                      opacity: 0,
                      y: -14,
                      scale: isHighImpact ? 0.96 : 0.99,
                    }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={
                isHighImpact
                  ? { type: 'spring', stiffness: 360, damping: 24 }
                  : { duration: 0.25, ease: [0.16, 1, 0.3, 1] }
              }
              className={`broadcast-panel relative overflow-hidden p-4 transition hover:border-white/20 ${edgeClass}`}
            >
              {idx === 0 && isHighImpact && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-0 left-0 w-24 opacity-25 ${
                    b.eventType === 'six'
                      ? 'bg-gradient-to-r from-emerald-400/60 to-transparent'
                      : b.eventType === 'four'
                      ? 'bg-gradient-to-r from-cyan-400/60 to-transparent'
                      : 'bg-gradient-to-r from-rose-400/60 to-transparent'
                  }`}
                />
              )}

              <div className="relative flex items-start gap-3">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <motion.span
                    initial={prefersReduced || !isHighImpact || idx > 0 ? false : { scale: 0.72, rotate: b.eventType === 'wicket' ? -8 : 0 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 18 }}
                    className={`stat-mono flex h-11 w-11 items-center justify-center rounded-xl border text-sm font-bold ${badgeStyle(b.eventType)}`}
                  >
                    {outcomeToken(b)}
                  </motion.span>
                  <span className="stat-mono text-[10px] text-slate-400">#{b.seq}</span>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="stat-mono font-bold text-white">Ov {b.overDisplay}</span>
                      <span className="text-slate-500">•</span>
                      <span className="text-slate-300">
                        {b.bowler} to <strong className="text-white">{b.striker}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`stat-mono rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          b.isWicket
                            ? 'bg-rose-500/20 text-rose-300'
                            : b.totalRuns >= 4
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {deltaLabel(b)}
                      </span>
                      <span className="stat-mono rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                        {b.scoreSnapshot.runs}/{b.scoreSnapshot.wickets}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm font-medium text-slate-100">{b.summaryText}</p>

                  {/* Async AI commentary slot with smooth state crossfade */}
                  <div className="rounded-xl border border-white/5 bg-stadium-950/60 px-3 py-2 text-xs">
                    <AnimatePresence mode="wait" initial={false}>
                      {b.aiStatus === 'pending' && !b.commentary ? (
                        <motion.span
                          key="pending"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="inline-flex items-center gap-1.5 text-slate-400"
                        >
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                          Generating async AI commentary...
                        </motion.span>
                      ) : b.aiStatus === 'failed' && !b.commentary ? (
                        <motion.span
                          key="failed"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="text-amber-300/90"
                        >
                          AI commentary unavailable for this delivery — live score unaffected.
                        </motion.span>
                      ) : (
                        <motion.div
                          key="ready"
                          initial={{ opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.22 }}
                          className="flex items-start gap-2"
                        >
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <div className="space-y-0.5">
                            <p className="text-slate-300 leading-relaxed">{b.commentary}</p>
                            <span className="inline-block text-[10px] uppercase tracking-wider text-slate-400">
                              {b.commentarySource === 'gemini' ? 'Gemini AI commentary' : 'Deterministic commentary fallback'}
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Expandable delivery telemetry details */}
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedSeq((prev) => (prev === b.seq ? null : b.seq))}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition hover:text-emerald-300 pt-0.5"
                  >
                    <ChevronDown className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                    {isExpanded ? 'Hide delivery metadata' : 'Delivery details'}
                  </button>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        key={`meta-${b.seq}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-1 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border border-white/10 bg-stadium-950/80 p-2.5 text-[10px]">
                          <div>
                            <span className="block text-slate-400">Seq / Inn</span>
                            <span className="stat-mono font-bold text-white">#{b.seq} · I{b.innings}</span>
                          </div>
                          <div>
                            <span className="block text-slate-400">Bat / Extras</span>
                            <span className="stat-mono font-bold text-emerald-300">{b.batRuns} / {b.extraRuns} ({b.extraType})</span>
                          </div>
                          <div>
                            <span className="block text-slate-400">Legal / CRR</span>
                            <span className="stat-mono font-bold text-cyan-300">{b.isLegal ? 'Yes' : 'No'} · {b.scoreSnapshot.runRate.toFixed(2)}</span>
                          </div>
                          <div>
                            <span className="block text-slate-400">Recorded</span>
                            <span className="stat-mono font-bold text-slate-200">
                              {new Date(b.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                          </div>
                          {b.isWicket && (
                            <div className="col-span-2 sm:col-span-4 border-t border-white/10 pt-1.5 text-rose-300">
                              Dismissal: <strong>{b.dismissedBatter || b.striker}</strong> ({b.wicketKind || 'out'})
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.article>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
