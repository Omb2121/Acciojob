import { useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Crosshair, Flame, Target, TrendingUp } from 'lucide-react';
import type { BallRecord, MatchSummary } from '../types';
import { useGsapCounter, useGsapEventPulse } from '../hooks/useStadiumMotion';
import {
  AnimatedNumber,
  BoundaryBurstOverlay,
  LiveBeacon,
  useBallImpactBurst,
  WicketImpactOverlay,
} from './BroadcastMotion';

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

export function ScoreboardHero({
  match,
  balls,
  suppressCelebrations = false,
  isReplay = false,
}: {
  match: MatchSummary;
  balls: BallRecord[];
  suppressCelebrations?: boolean;
  isReplay?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const frameRef = useRef<HTMLElement | null>(null);
  const runsRef = useRef<HTMLSpanElement | null>(null);
  const wicketsRef = useRef<HTMLSpanElement | null>(null);
  const inn = match.activeInnings;
  const recentBalls = inn
    ? balls
        .filter((b) => b.innings === inn.number && (b.seasonRound ?? match.seasonRound) === match.seasonRound)
        .slice(0, 12)
        .reverse()
    : [];

  const latestBall = recentBalls[recentBalls.length - 1] || null;
  const rawBurst = useBallImpactBurst(latestBall);
  // NEVER play live boundary/wicket celebrations when viewing historical replay events
  const liveBurst = suppressCelebrations ? null : rawBurst;
  useGsapEventPulse(frameRef, liveBurst?.seq ?? null, liveBurst?.eventType ?? 'none');
  useGsapCounter(runsRef, inn?.runs ?? 0, 0);
  useGsapCounter(wicketsRef, inn?.wickets ?? 0, 0);

  if (!inn) return null;

  const isDotLive = !suppressCelebrations && latestBall?.eventType === 'dot';
  const flashBanner =
    !suppressCelebrations &&
    latestBall &&
    (latestBall.eventType === 'four' || latestBall.eventType === 'six' || latestBall.eventType === 'wicket')
      ? latestBall.eventType
      : null;

  const otherInn = match.innings.find((i) => i.number !== inn.number);

  const frameEventClass =
    liveBurst?.eventType === 'six'
      ? 'boundary-ring-six border-emerald-400/55'
      : liveBurst?.eventType === 'four'
      ? 'boundary-ring-four border-cyan-400/55'
      : liveBurst?.eventType === 'wicket'
      ? 'wicket-ring border-rose-400/60'
      : 'border-emerald-500/25';

  return (
    <section
      ref={frameRef}
      aria-label="Live scoreboard"
      className={`relative overflow-hidden rounded-3xl border bg-gradient-to-br from-[#071326] via-stadium-900/95 to-emerald-950/45 p-5 sm:p-7 shadow-2xl stadium-grid transition-colors duration-500 ${frameEventClass}`}
    >
      {/* Top broadcast emerald-cyan floodlight edge */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] transition-colors duration-500 ${
          flashBanner === 'wicket'
            ? 'bg-gradient-to-r from-transparent via-rose-400/95 to-amber-400/70'
            : flashBanner === 'four'
            ? 'bg-gradient-to-r from-transparent via-cyan-400/95 to-emerald-400/70'
            : 'bg-gradient-to-r from-transparent via-emerald-400/90 to-cyan-400/70'
        }`}
      />
      <div className="pointer-events-none hidden sm:block absolute -right-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/12 blur-3xl" />
      <div className="pointer-events-none hidden sm:block absolute -left-20 -bottom-24 h-56 w-56 rounded-full bg-cyan-500/10 blur-3xl" />

      {/* Event-driven boundary celebration or wicket impact SVG overlays */}
      {liveBurst && (liveBurst.eventType === 'four' || liveBurst.eventType === 'six') && (
        <BoundaryBurstOverlay key={`burst-${liveBurst.seq}`} eventType={liveBurst.eventType} seq={liveBurst.seq} />
      )}
      {liveBurst && liveBurst.eventType === 'wicket' && (
        <WicketImpactOverlay key={`wk-${liveBurst.seq}`} seq={liveBurst.seq} />
      )}

      {/* Live event flash badge for Four / Six / Wicket */}
      <AnimatePresence mode="wait">
        {flashBanner && latestBall && (
          <motion.div
            key={latestBall.seq}
            initial={{ opacity: 0, x: 24, scale: 0.88 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 20 }}
            className={`absolute right-4 top-4 z-10 hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-lg ${
              flashBanner === 'six'
                ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200 shadow-glow-sm'
                : flashBanner === 'four'
                ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                : 'border-rose-400/70 bg-rose-500/25 text-rose-200'
            }`}
          >
            <LiveBeacon
              size="xs"
              tone={flashBanner === 'six' ? 'emerald' : flashBanner === 'four' ? 'sky' : 'rose'}
            />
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
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${
                isReplay
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              <LiveBeacon size="xs" tone={isReplay ? 'amber' : 'emerald'} active={!isReplay} />
              {isReplay ? `REPLAY • INN ${inn.number}` : `INNINGS ${inn.number} • ${match.format}`}
            </span>
            {isDotLive && (
              <motion.span
                key={`dot-${latestBall?.seq}`}
                initial={prefersReduced ? false : { opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-1 rounded-full border border-slate-500/40 bg-slate-800/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300"
              >
                • Dot Ball
              </motion.span>
            )}
            <span className="text-slate-400">{match.venue}</span>
            <span className="stat-mono rounded-full bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
              Round {match.seasonRound} • Seq #{match.lastSeq}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {inn.battingTeam}
            </h1>
            <span
              className="stat-mono type-score font-bold tracking-tight text-white inline-flex items-baseline"
            >
              <span
                ref={runsRef}
                className={
                  liveBurst?.eventType === 'six'
                    ? 'text-emerald-200 transition-colors duration-500'
                    : liveBurst?.eventType === 'four'
                    ? 'text-cyan-200 transition-colors duration-500'
                    : 'text-white transition-colors duration-500'
                }
              >
                {inn.runs}
              </span>
              <span className={liveBurst?.eventType === 'wicket' ? 'text-rose-400' : 'text-emerald-400'}>/</span>
              <span
                ref={wicketsRef}
                className={
                  liveBurst?.eventType === 'wicket'
                    ? 'text-rose-300 transition-colors duration-500'
                    : 'text-white transition-colors duration-500'
                }
              >
                {inn.wickets}
              </span>
            </span>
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
          <MetricTile
            icon={TrendingUp}
            label="CRR"
            value={<AnimatedNumber value={inn.runRate} decimals={2} />}
            accent="emerald"
          />
          <MetricTile
            icon={Crosshair}
            label={inn.target !== null ? 'RRR' : 'Projected'}
            value={
              inn.target !== null ? (
                inn.requiredRunRate !== null ? (
                  <AnimatedNumber value={inn.requiredRunRate} decimals={2} />
                ) : (
                  '—'
                )
              ) : (
                <AnimatedNumber value={inn.projectedScore} />
              )
            }
            accent="sky"
          />
          <MetricTile
            icon={Flame}
            label="4s / 6s"
            value={
              <>
                <AnimatedNumber value={inn.fours} /> / <AnimatedNumber value={inn.sixes} />
              </>
            }
            accent="amber"
          />
          <MetricTile
            icon={Target}
            label="Extras"
            value={<AnimatedNumber value={inn.extras.total} />}
            sub={`wd ${inn.extras.wides} · nb ${inn.extras.noBalls}`}
          />
        </div>
      </div>

      {/* Compact Animated Innings Progress Bar */}
      <div className="relative mt-5 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <span>Innings {inn.number} Progress</span>
          <span className="stat-mono text-slate-300">
            {inn.legalBalls} / {match.maxOvers * 6} legal balls ({Math.min(100, Math.round((inn.legalBalls / Math.max(1, match.maxOvers * 6)) * 100))}%)
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={false}
            animate={{
              width: `${Math.min(100, (inn.legalBalls / Math.max(1, match.maxOvers * 6)) * 100)}%`,
            }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400"
          />
        </div>
      </div>

      {/* Crease + recent balls */}
      <div className="relative mt-5 grid gap-4 border-t border-white/10 pt-5 lg:grid-cols-2">
        <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 text-xs">
          <CreasePlayerCard label="Striker *" name={inn.striker || '—'} tone="emerald" />
          <CreasePlayerCard label="Non-Striker" name={inn.nonStriker || '—'} tone="slate" />
          <CreasePlayerCard label="Bowler" name={inn.currentBowler || '—'} tone="sky" />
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
              {[0, 1, 2, 3, 4, 5].map((slot) => {
                const filled = slot < inn.ballsInCurrentOver;
                return (
                  <motion.span
                    key={slot}
                    animate={
                      filled
                        ? { scale: [1, 1.18, 1], backgroundColor: '#34d399' }
                        : { scale: 1, backgroundColor: 'rgba(255,255,255,0.15)' }
                    }
                    transition={{ duration: 0.28 }}
                    className="h-1.5 w-3.5 rounded-full"
                  />
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {recentBalls.length === 0 ? (
              <span className="text-xs text-slate-400">Waiting for next delivery...</span>
            ) : (
              <AnimatePresence initial={false}>
                {recentBalls.map((b, idx) => {
                  const isNewest = idx === recentBalls.length - 1;
                  return (
                    <motion.span
                      key={b.seq}
                      layout="position"
                      initial={prefersReduced ? false : { opacity: 0, scale: 0.55, y: -6 }}
                      animate={{
                        opacity: 1,
                        scale: 1,
                        y: 0,
                      }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      title={`Seq #${b.seq} • ${b.overDisplay}: ${b.summaryText}`}
                      className={`stat-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg border px-1.5 text-xs font-bold ${chipStyle(b.eventType)} ${
                        isNewest ? 'ring-1 ring-white/30' : ''
                      }`}
                    >
                      {chipLabel(b)}
                    </motion.span>
                  );
                })}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
      {/* Event-driven end-of-over summary banner (triggered strictly on real live over completion) */}
      <AnimatePresence>
        {!suppressCelebrations &&
          inn.ballsInCurrentOver === 0 &&
          inn.completedOvers > 0 &&
          inn.overRuns.length >= inn.completedOvers && (
          <motion.div
            key={`over-complete-${inn.number}-${inn.completedOvers}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25 }}
            className="relative mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-xs"
          >
            <span className="font-semibold text-emerald-200">
              End of Over {inn.completedOvers}: <strong className="stat-mono text-white">{inn.overRuns[inn.completedOvers - 1]} runs</strong>
            </span>
            <span className="stat-mono text-[11px] text-slate-300">
              {inn.battingTeam} {inn.runs}/{inn.wickets} · CRR {inn.runRate.toFixed(2)}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function CreasePlayerCard({
  label,
  name,
  tone,
}: {
  label: string;
  name: string;
  tone: 'emerald' | 'slate' | 'sky';
}) {
  const labelColor =
    tone === 'emerald' ? 'text-emerald-400' : tone === 'sky' ? 'text-sky-400' : 'text-slate-400';
  return (
    <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3 transition hover:border-white/25 hover:bg-stadium-900/70">
      <span className={`block text-[10px] uppercase tracking-wider ${labelColor}`}>{label}</span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={name}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className="mt-0.5 block truncate font-semibold text-white"
        >
          {name}
        </motion.span>
      </AnimatePresence>
    </div>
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
  value: React.ReactNode;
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
    <div className="rounded-2xl border border-white/10 bg-stadium-950/60 px-3.5 py-3 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-400/35 hover:bg-stadium-900/75 hover:shadow-glow-sm">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <div className={`stat-mono mt-1 text-xl font-bold ${colorMap[accent]}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[10px] text-slate-400">{sub}</div>}
    </div>
  );
}
