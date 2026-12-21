import { motion, AnimatePresence } from 'framer-motion';
import { Crosshair, Flame, Target, TrendingUp } from 'lucide-react';
import type { BallRecord, MatchSummary } from '../types';

function chipStyle(eventType: BallRecord['eventType']) {
  switch (eventType) {
    case 'four':
      return 'bg-sky-500/20 border-sky-400/50 text-sky-200';
    case 'six':
      return 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200 shadow-glow-sm';
    case 'wicket':
      return 'bg-rose-500/25 border-rose-400/60 text-rose-200';
    case 'wide':
    case 'noball':
      return 'bg-amber-500/20 border-amber-400/50 text-amber-200';
    case 'dot':
      return 'bg-white/5 border-white/15 text-slate-400';
    default:
      return 'bg-white/10 border-white/20 text-white';
  }
}

function chipLabel(b: BallRecord) {
  if (b.eventType === 'wicket') return 'W';
  if (b.eventType === 'wide') return `${b.totalRuns}wd`;
  if (b.eventType === 'noball') return `${b.totalRuns}nb`;
  if (b.eventType === 'bye') return `${b.extraRuns}b`;
  if (b.eventType === 'legbye') return `${b.extraRuns}lb`;
  if (b.batRuns === 0) return '•';
  return String(b.batRuns);
}

export function ScoreboardHero({ match, balls }: { match: MatchSummary; balls: BallRecord[] }) {
  const inn = match.activeInnings;
  if (!inn) return null;

  const recentBalls = balls
    .filter((b) => b.innings === inn.number && (b.seasonRound ?? match.seasonRound) === match.seasonRound)
    .slice(0, 12)
    .reverse();

  const latestBall = recentBalls[recentBalls.length - 1] || null;
  const flashBanner =
    latestBall && (latestBall.eventType === 'four' || latestBall.eventType === 'six' || latestBall.eventType === 'wicket')
      ? latestBall.eventType
      : null;

  const otherInn = match.innings.find((i) => i.number !== inn.number);

  return (
    <section
      aria-label="Live scoreboard"
      className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-[#071326] via-stadium-900/95 to-emerald-950/45 p-5 sm:p-7 shadow-2xl stadium-grid"
    >
      {/* Top broadcast emerald-cyan floodlight edge */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/90 to-cyan-400/70" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/12 blur-3xl" />
      <div className="pointer-events-none absolute -left-20 -bottom-24 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />

      {/* Live event flash badge for Four / Six / Wicket */}
      <AnimatePresence mode="wait">
        {flashBanner && latestBall && (
          <motion.div
            key={latestBall.seq}
            initial={{ opacity: 0, x: 24, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
            className={`absolute right-4 top-4 z-10 hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-lg ${
              flashBanner === 'six'
                ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200 shadow-glow-sm'
                : flashBanner === 'four'
                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                : 'border-rose-400/70 bg-rose-500/25 text-rose-200'
            }`}
          >
            {flashBanner === 'six' ? 'MAXIMUM • 6' : flashBanner === 'four' ? 'BOUNDARY • 4' : 'WICKET • OUT'}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Screen-reader live score announcement */}
      <span className="sr-only" aria-live="polite">
        {inn.battingTeam} {inn.runs} for {inn.wickets} in {inn.overs} overs. Current run rate {inn.runRate.toFixed(2)}.
      </span>

      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Main score block */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-live" />
              INNINGS {inn.number} • {match.format}
            </span>
            <span className="text-slate-400">{match.venue}</span>
            <span className="stat-mono rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
              Round {match.seasonRound} • Seq #{match.lastSeq}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {inn.battingTeam}
            </h1>
            <motion.span
              key={`${inn.runs}-${inn.wickets}`}
              initial={{ scale: 1.07, color: '#6ee7b7' }}
              animate={{ scale: 1, color: '#ffffff' }}
              transition={{ duration: 0.32, ease: 'easeOut' }}
              className="stat-mono text-5xl font-bold tracking-tight text-white sm:text-6xl"
            >
              {inn.runs}
              <span className="text-emerald-400">/</span>
              {inn.wickets}
            </motion.span>
            <span className="stat-mono text-lg font-semibold text-slate-300 sm:text-xl">
              ({inn.overs} / {match.maxOvers}.0 ov)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
            <span>vs <strong className="text-white">{inn.bowlingTeam}</strong></span>
            {otherInn && otherInn.status === 'completed' && (
              <span className="stat-mono text-slate-400">
                1st Inn: {otherInn.battingTeam} {otherInn.runs}/{otherInn.wickets} ({otherInn.overs})
              </span>
            )}
            {inn.target !== null && (
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-300">
                <Target className="h-3.5 w-3.5" />
                Need {Math.max(0, inn.target - inn.runs)} from {inn.ballsRemaining} balls
              </span>
            )}
            {match.resultText && (
              <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                {match.resultText}
              </span>
            )}
          </div>
        </div>

        {/* Right key rates */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:min-w-[380px]">
          <MetricTile icon={TrendingUp} label="CRR" value={inn.runRate.toFixed(2)} accent="emerald" />
          <MetricTile
            icon={Crosshair}
            label={inn.target !== null ? 'RRR' : 'Projected'}
            value={
              inn.target !== null
                ? inn.requiredRunRate !== null
                  ? inn.requiredRunRate.toFixed(2)
                  : '—'
                : String(inn.projectedScore)
            }
            accent="sky"
          />
          <MetricTile
            icon={Flame}
            label="4s / 6s"
            value={`${inn.fours} / ${inn.sixes}`}
            accent="amber"
          />
          <MetricTile
            icon={Target}
            label="Extras"
            value={String(inn.extras.total)}
            sub={`wd ${inn.extras.wides} · nb ${inn.extras.noBalls}`}
          />
        </div>
      </div>

      {/* Crease + recent balls */}
      <div className="relative mt-6 grid gap-4 border-t border-white/10 pt-5 lg:grid-cols-2">
        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
            <span className="block text-[10px] uppercase tracking-wider text-emerald-400">Striker *</span>
            <span className="mt-0.5 block truncate font-semibold text-white">{inn.striker || '—'}</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">Non-Striker</span>
            <span className="mt-0.5 block truncate font-semibold text-slate-200">{inn.nonStriker || '—'}</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
            <span className="block text-[10px] uppercase tracking-wider text-sky-400">Bowler</span>
            <span className="mt-0.5 block truncate font-semibold text-white">{inn.currentBowler || '—'}</span>
          </div>
        </div>

        <div className="flex flex-col justify-center gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-300">
              Recent Deliveries
            </span>
            <div
              className="flex items-center gap-1"
              aria-label={`Over progress: ${inn.ballsInCurrentOver} of 6 legal balls`}
            >
              {[0, 1, 2, 3, 4, 5].map((slot) => (
                <span
                  key={slot}
                  className={`h-1.5 w-3.5 rounded-full transition-colors ${
                    slot < inn.ballsInCurrentOver ? 'bg-emerald-400' : 'bg-white/15'
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {recentBalls.length === 0 ? (
              <span className="text-xs text-slate-500">Waiting for next delivery...</span>
            ) : (
              recentBalls.map((b) => (
                <span
                  key={b.seq}
                  title={`Seq #${b.seq} • ${b.overDisplay}: ${b.summaryText}`}
                  className={`stat-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg border px-1.5 text-xs font-bold ${chipStyle(b.eventType)}`}
                >
                  {chipLabel(b)}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function MetricTile({
  icon: Icon,
  label,
  value,
  sub,
  accent = 'slate',
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  accent?: 'emerald' | 'sky' | 'amber' | 'slate';
}) {
  const colorMap = {
    emerald: 'text-emerald-300',
    sky: 'text-sky-300',
    amber: 'text-amber-300',
    slate: 'text-white',
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-stadium-950/60 px-3.5 py-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <div className={`stat-mono mt-1 text-xl font-bold ${colorMap[accent]}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}
