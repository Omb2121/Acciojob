import { motion } from 'framer-motion';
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
      {list.map((b) => {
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
          layout
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className={`broadcast-panel p-4 transition hover:border-white/20 ${edgeClass}`}
        >
          <div className="flex items-start gap-3.5">
            <div className="flex flex-col items-center gap-1 shrink-0">
              <span
                className={`stat-mono flex h-11 w-11 items-center justify-center rounded-xl border text-sm font-bold ${badgeStyle(b.eventType)}`}
              >
                {outcomeToken(b)}
              </span>
              <span className="stat-mono text-[10px] text-slate-500">#{b.seq}</span>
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

              {/* Async AI commentary slot */}
              <div className="flex items-start gap-2 rounded-xl border border-white/5 bg-stadium-950/60 px-3 py-2 text-xs">
                {b.aiStatus === 'pending' && !b.commentary ? (
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                    Generating async AI commentary...
                  </span>
                ) : b.aiStatus === 'failed' && !b.commentary ? (
                  <span className="text-amber-300/90">
                    AI commentary unavailable for this delivery — live score unaffected.
                  </span>
                ) : (
                  <>
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <div className="space-y-0.5">
                      <p className="text-slate-300 leading-relaxed">{b.commentary}</p>
                      <span className="inline-block text-[10px] uppercase tracking-wider text-slate-500">
                        {b.commentarySource === 'gemini' ? 'Gemini AI commentary' : 'Deterministic commentary fallback'}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </motion.article>
        );
      })}
    </div>
  );
}
