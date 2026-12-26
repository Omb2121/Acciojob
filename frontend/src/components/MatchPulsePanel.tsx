import { AnimatePresence, motion } from 'framer-motion';
import { Activity, Flame, Gauge, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { BallRecord, MatchSummary } from '../types';
import { AnimatedNumber } from './BroadcastMotion';

export function MatchPulsePanel({ match, balls }: { match: MatchSummary; balls: BallRecord[] }) {
  const inn = match.activeInnings;
  if (!inn) return null;

  const currentBalls = balls.filter(
    (b) => (b.seasonRound ?? match.seasonRound) === match.seasonRound && b.innings === inn.number
  );
  const last6 = currentBalls.slice(0, 6);
  const last6Runs = last6.reduce((s, b) => s + (b.totalRuns || 0), 0);
  const last6Wkts = last6.filter((b) => b.isWicket).length;
  const last6Legal = last6.filter((b) => b.isLegal).length;
  const recentRR = last6Legal > 0 ? Number(((last6Runs * 6) / last6Legal).toFixed(2)) : inn.runRate;
  const momentumDelta = Number((recentRR - inn.runRate).toFixed(2));

  const boundaryRuns = inn.fours * 4 + inn.sixes * 6;
  const boundaryPct = inn.runs > 0 ? Math.round((boundaryRuns / inn.runs) * 100) : 0;

  const dotCount = currentBalls.filter((b) => b.isLegal && b.totalRuns === 0 && !b.isWicket).length;
  const legalSeen = currentBalls.filter((b) => b.isLegal).length;
  const dotPct = legalSeen > 0 ? Math.round((dotCount / legalSeen) * 100) : 0;

  const latestBall = currentBalls[0] || null;

  return (
    <section aria-label="AI MatchPulse intelligence" className="broadcast-panel relative overflow-hidden p-5 space-y-4">
      <div className="pointer-events-none absolute -right-14 -top-14 h-36 w-36 rounded-full bg-cyan-400/10 blur-2xl" />

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold tracking-tight text-white">AI MatchPulse</h2>
            <p className="text-[10px] uppercase tracking-[0.14em] text-slate-300">
              Computed from real match data
            </p>
          </div>
        </div>
        <span
          className={`stat-mono inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
            momentumDelta >= 0
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
          }`}
        >
          {momentumDelta >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {momentumDelta >= 0 ? '+' : ''}
          {momentumDelta.toFixed(2)} RR
        </span>
      </div>

      {/* Real derived KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <PulseMetric
          icon={Gauge}
          label="Last 6 Balls"
          value={
            <>
              <AnimatedNumber value={last6Runs} />/<AnimatedNumber value={last6Wkts} />
            </>
          }
          sub={`RR ${recentRR.toFixed(2)}`}
          accent="emerald"
        />
        <PulseMetric
          icon={Flame}
          label="Boundary Share"
          value={
            <>
              <AnimatedNumber value={boundaryPct} />%
            </>
          }
          sub={`${boundaryRuns} of ${inn.runs} runs`}
          accent="cyan"
        />
        <PulseMetric
          icon={Activity}
          label="Dot Pressure"
          value={
            <>
              <AnimatedNumber value={dotPct} />%
            </>
          }
          sub={`${dotCount}/${legalSeen || 0} recent legal`}
          accent="amber"
        />
        <PulseMetric
          icon={Sparkles}
          label="Projected Total"
          value={<AnimatedNumber value={inn.projectedScore || 0} />}
          sub={`At CRR ${inn.runRate.toFixed(2)}`}
          accent="slate"
        />
      </div>

      {/* Latest live AI commentary spotlight */}
      <AnimatePresence mode="wait" initial={false}>
        {latestBall && (
          <motion.div
            key={`${latestBall.seq}-${latestBall.commentary ? 'ready' : 'raw'}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-stadium-950/75 px-3.5 py-2.5 text-xs"
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="stat-mono font-bold text-emerald-300">Ov {latestBall.overDisplay}</span>
                <span className="text-[10px] uppercase tracking-wider text-slate-300">
                  {latestBall.commentarySource === 'gemini' ? 'Gemini AI' : latestBall.aiStatus === 'pending' ? 'Generating...' : 'Factual Fallback'}
                </span>
              </div>
              <p className="text-slate-200 leading-relaxed">
                {latestBall.commentary || latestBall.summaryText}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function PulseMetric({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
  sub: string;
  accent: 'emerald' | 'cyan' | 'amber' | 'slate';
}) {
  const colors = {
    emerald: 'text-emerald-300',
    cyan: 'text-cyan-300',
    amber: 'text-amber-300',
    slate: 'text-white',
  };
  return (
    <div className="rounded-xl border border-white/10 bg-stadium-950/70 px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-300">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <div className={`stat-mono mt-1 text-lg font-bold ${colors[accent]}`}>{value}</div>
      <div className="text-[10px] text-slate-300 truncate">{sub}</div>
    </div>
  );
}
