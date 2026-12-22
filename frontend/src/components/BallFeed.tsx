import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Sparkles, Loader2 } from 'lucide-react';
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

export function BallFeed({ balls, maxItems = 40 }: { balls: BallRecord[]; maxItems?: number }) {
  const prefersReduced = useReducedMotion();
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
      <AnimatePresence initial={false}>
        {list.map((b, idx) => {
          const isHighImpact = b.eventType === 'six' || b.eventType === 'four' || b.eventType === 'wicket';
          const edgeClass =
            b.eventType === 'six'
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

              <div className="relative flex items-start gap-3.5">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <motion.span
                    initial={prefersReduced || !isHighImpact ? false : { scale: 0.72, rotate: b.eventType === 'wicket' ? -8 : 0 }}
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
                    <div className="flex items-center gap-2 text-xs">
                      <span className="stat-mono font-bold text-white">Ov {b.overDisplay}</span>
                      <span className="text-slate-500">•</span>
                      <span className="text-slate-300">
                        {b.bowler} to <strong className="text-white">{b.striker}</strong>
                      </span>
                    </div>
                    <span className="stat-mono rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                      {b.scoreSnapshot.runs}/{b.scoreSnapshot.wickets}
                    </span>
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
                </div>
              </div>
            </motion.article>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
