import { lazy, Suspense, useMemo, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useStadiumPageMotion, useGsapAmbientGlow } from '../hooks/useStadiumMotion';

const LazyParticleScatterHero = lazy(() => import('../components/three/ParticleScatterHero'));
import {
  Activity,
  ArrowRight,
  Bot,
  Crosshair,
  Database,
  Flame,
  FlaskConical,
  Handshake,
  Layers,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import { ScoreboardHero } from '../components/ScoreboardHero';
import { AnimatedNumber, LiveBeacon } from '../components/BroadcastMotion';
import { RechartsMomentumChart } from '../components/RechartsAnalytics';

export function LandingPage() {
  const prefersReduced = useReducedMotion();
  const pageRef = useRef<HTMLDivElement | null>(null);
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const ambientOrbRef = useRef<HTMLDivElement | null>(null);
  const {
    match,
    intelligence,
    balls,
    leaderboard,
    loading,
    error,
    aiConfigured,
    dbMode,
    wsStatus,
    lastSeq,
    refreshMatch,
  } = useMatch();

  const inn = match?.activeInnings;
  const winProb = intelligence?.winProbability;
  const forecast = intelligence?.nextOverForecast;
  const partnership = intelligence?.partnership;
  const topBatter = intelligence?.playerImpact?.batters?.[0] || null;
  const topBowler = intelligence?.playerImpact?.bowlers?.[0] || null;

  // GSAP entrance timeline + ScrollTrigger reveals + subtle ambient floodlight motion
  useStadiumPageMotion(pageRef, [Boolean(match)]);
  useGsapAmbientGlow(ambientOrbRef);

  // Deduplicate recent events strictly by monotonically increasing seq
  // so WebSocket reconnect/replay can never render duplicate timeline rows.
  const uniqueRecentBalls = useMemo(() => {
    const seen = new Set<number>();
    const result = [];
    for (const b of balls) {
      if (seen.has(b.seq)) continue;
      seen.add(b.seq);
      result.push(b);
      if (result.length >= 6) break;
    }
    return result;
  }, [balls]);

  const modules = [
    {
      to: '/live',
      icon: Activity,
      title: 'Live Arena & Replay',
      desc: 'LIVE stream + historical sequence REPLAY with synchronized scoreboard, 2D field, and commentary.',
      badge: 'LIVE + REPLAY',
    },
    {
      to: '/predictions',
      icon: Trophy,
      title: 'Intelligent Predictions',
      desc: 'Next-over bucket probabilities, wicket risk, projected ranges, crowd consensus, and 10/3 locked scoring.',
      badge: 'Model + Crowd',
    },
    {
      to: '/what-if',
      icon: FlaskConical,
      title: 'What-If Lab (1,000 Sims)',
      desc: 'Ball-fork counterfactuals plus pitch, bowling plan, and aggression sliders on an immutable snapshot.',
      badge: 'Signature Lab',
    },
    {
      to: '/ask',
      icon: Bot,
      title: 'AI Cricket Analyst',
      desc: 'Gemini-powered answers backed strictly by MongoDB calculations with citations & refusal guardrails.',
      badge: 'Grounded AI',
    },
    {
      to: '/chat',
      icon: MessageSquare,
      title: 'Fan Community',
      desc: 'Real WebSocket presence, persisted reactions, live match polls, 5/10s rate limit, and HTTP 422 moderation.',
      badge: 'HTTP 422 Guard',
    },
    {
      to: '/stream',
      icon: Layers,
      title: 'Stream Observability',
      desc: 'Live monotonic sequence audit, DB durability, replay high-water marks, and async AI processing metrics.',
      badge: 'Zero Gaps',
    },
  ];

  return (
    <div ref={pageRef} className="space-y-6">
      {/* Premium Broadcast Command Center Hero (GSAP + lazy Three.js Particle Scatter) */}
      <section
        ref={heroSectionRef}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-stadium-900/90 via-stadium-950/95 to-emerald-950/35 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 stadium-grid shadow-2xl"
      >
        <Suspense fallback={null}>
          <LazyParticleScatterHero hostRef={heroSectionRef} />
        </Suspense>
        {/* Subtle floodlight top edge & ambient glow */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/85 to-cyan-400/75" />
        <div ref={ambientOrbRef} data-gsap="parallax" className="pointer-events-none hidden sm:block absolute -right-24 -top-24 h-60 w-60 rounded-full bg-emerald-500/14 blur-3xl opacity-60" />
        <div data-gsap="parallax" className="pointer-events-none hidden sm:block absolute -left-24 -bottom-24 h-52 w-52 rounded-full bg-cyan-500/8 blur-3xl" />

        <div className="relative z-20 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5 max-w-3xl min-w-0">
            <div data-gsap="hero" className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] font-semibold uppercase tracking-[0.14em]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
                <LiveBeacon tone={wsStatus === 'live' ? 'emerald' : 'amber'} active={wsStatus !== 'offline'} size="xs" />
                {wsStatus === 'live' ? 'Broadcast Live' : `Stream ${wsStatus}`}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-300">
                <Database className="h-3 w-3 text-cyan-400" />
                DB: {dbMode}
              </span>
              <span className="stat-mono inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-300">
                <Zap className="h-3 w-3 text-emerald-400" />
                Seq #{lastSeq}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-300">
                <Sparkles className="h-3 w-3 text-amber-400" />
                {aiConfigured ? 'Gemini Live' : 'Deterministic Fallback'}
              </span>
            </div>

            <h1 data-gsap="hero" className="font-display type-hero font-bold tracking-tight text-white">
              Krikbuzz Live —{' '}
              <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                Every Ball Persisted. Replayed. Simulated. Understood.
              </span>
            </h1>

            <p data-gsap="hero" className="hidden sm:block text-xs sm:text-sm text-slate-300/90 max-w-2xl leading-relaxed">
              Your intelligent stadium command center — real-time MongoDB-backed scoring, race-safe WebSocket replay, live Gemini analytics, and a 1,000-trial counterfactual What-If Lab.
            </p>
          </div>

          {/* Primary CTAs — full-width stacked on mobile, clean horizontal row on tablet/desktop */}
          <div data-gsap="hero" className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-2.5 w-full sm:w-auto shrink-0">
            <Link
              to="/live"
              className="group relative inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 px-6 py-2.5 text-sm font-bold text-stadium-950 shadow-glow transition duration-200 hover:brightness-110 active:scale-[0.98]"
            >
              <span>Enter Live Match</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <div className="grid grid-cols-2 gap-2.5 sm:flex">
              <Link to="/what-if" className="btn-secondary w-full sm:w-auto">
                <FlaskConical className="h-4 w-4 text-emerald-400" />
                What-If Lab
              </Link>
              <Link to="/stream" className="btn-secondary w-full sm:w-auto">
                <Layers className="h-4 w-4 text-cyan-400" />
                Telemetry
              </Link>
            </div>
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={refreshMatch} />}

      {/* Live Match Card (immediately visible above the fold) */}
      {loading && !match ? (
        <LoadingState label="Connecting to live match command feed..." />
      ) : match ? (
        <ScoreboardHero match={match} balls={balls} />
      ) : null}

      {/* Match Intelligence Command Deck */}
      {match && inn && (
        <section aria-label="Match intelligence command center" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">Live Match Intelligence</h2>
            <span className="text-[11px] text-slate-400">
              Computed strictly from persisted MongoDB events (seq #{match.lastSeq})
            </span>
          </div>

          {/* 4-Card KPI Strip: CRR · Projected Score · Win Probability · Partnership */}
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {/* Current Run Rate */}
            <div data-gsap="stagger" className="broadcast-panel p-4 space-y-1 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-400/40 hover:shadow-glow-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                Current Run Rate
              </div>
              <div className="stat-mono text-2xl sm:text-3xl font-bold text-emerald-300">
                <AnimatedNumber value={inn.runRate} decimals={2} />
              </div>
              <div className="text-[11px] text-slate-400 stat-mono">
                {inn.requiredRunRate !== null
                  ? `Req RR: ${inn.requiredRunRate.toFixed(2)}`
                  : `${inn.runs} runs in ${inn.overs} ov`}
              </div>
            </div>

            {/* Projected Score */}
            <div data-gsap="stagger" className="broadcast-panel p-4 space-y-1 transition duration-200 hover:-translate-y-0.5 hover:border-cyan-400/40 hover:shadow-glow-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Crosshair className="h-3.5 w-3.5 text-cyan-400" />
                Projected Score
              </div>
              <div className="stat-mono text-2xl sm:text-3xl font-bold text-cyan-300">
                {forecast ? (
                  <AnimatedNumber value={forecast.projectedRange.expected} />
                ) : (
                  <AnimatedNumber value={inn.projectedScore} />
                )}
              </div>
              <div className="text-[11px] text-slate-400 stat-mono">
                {forecast
                  ? `Range: ${forecast.projectedRange.low}–${forecast.projectedRange.high}`
                  : `At current pace (${inn.projectedScore})`}
              </div>
            </div>

            {/* Win Probability (Model Output) */}
            <div data-gsap="stagger" className="broadcast-panel p-4 space-y-2 transition duration-200 hover:-translate-y-0.5 hover:border-emerald-400/40 hover:shadow-glow-sm">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  Win Probability
                </span>
                <span className="text-[9px] text-slate-400">Model Est.</span>
              </div>
              {winProb ? (
                <>
                  <div className="flex items-baseline justify-between text-xs font-bold">
                    <span className="text-emerald-300">
                      {winProb.battingTeam} <AnimatedNumber value={winProb.battingWinPct} className="stat-mono text-lg" />%
                    </span>
                    <span className="text-cyan-300">
                      <AnimatedNumber value={winProb.bowlingWinPct} className="stat-mono text-lg" />% {winProb.bowlingTeam}
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-stadium-950 border border-white/10">
                    <motion.div
                      initial={false}
                      animate={{ width: `${winProb.battingWinPct}%` }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400"
                    />
                    <motion.div
                      initial={false}
                      animate={{ width: `${winProb.bowlingWinPct}%` }}
                      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full bg-gradient-to-r from-cyan-500 to-sky-400"
                    />
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400">Awaiting model output...</div>
              )}
            </div>

            {/* Live Partnership (Computed from persisted balls) */}
            <div data-gsap="stagger" className="broadcast-panel p-4 space-y-1 transition duration-200 hover:-translate-y-0.5 hover:border-amber-400/40 hover:shadow-glow-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Handshake className="h-3.5 w-3.5 text-amber-400" />
                Current Partnership
              </div>
              {partnership ? (
                <>
                  <div className="stat-mono text-2xl sm:text-3xl font-bold text-white">
                    <AnimatedNumber value={partnership.runs} />{' '}
                    <span className="text-sm font-medium text-slate-400">({partnership.balls} b)</span>
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {partnership.batters[0]} &amp; {partnership.batters[1]} · {partnership.fours}×4 {partnership.sixes}×6
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400 pt-1">Awaiting partnership data...</div>
              )}
            </div>
          </div>

          {/* Momentum Chart + Recent Events Timeline + Player Impact */}
          <div data-gsap="reveal" className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4 min-w-0">
              <RechartsMomentumChart
                data={intelligence?.momentum || []}
                height={235}
                title="Recent Match Momentum (Over by Over)"
              />

              {/* Compact Player Impact Row */}
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
                <div className="broadcast-panel p-4 space-y-1 transition hover:border-emerald-400/35">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                    <Flame className="h-3 w-3" />
                    Top Batter Impact
                  </span>
                  {topBatter ? (
                    <>
                      <div className="font-display text-base font-bold text-white truncate">{topBatter.name}</div>
                      <div className="stat-mono text-xs text-slate-300">
                        {topBatter.runs} ({topBatter.balls}) · SR {topBatter.strikeRate}
                      </div>
                      <div className="text-[10px] text-slate-400">{topBatter.fours}×4 · {topBatter.sixes}×6</div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">Awaiting batter data...</p>
                  )}
                </div>

                <div className="broadcast-panel p-4 space-y-1 transition hover:border-cyan-400/35">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                    <ShieldCheck className="h-3 w-3" />
                    Top Bowler Impact
                  </span>
                  {topBowler ? (
                    <>
                      <div className="font-display text-base font-bold text-white truncate">{topBowler.name}</div>
                      <div className="stat-mono text-xs text-slate-300">
                        {topBowler.wickets}/{topBowler.runsConceded} ({topBowler.overs} ov)
                      </div>
                      <div className="text-[10px] text-slate-400">Econ {topBowler.economy.toFixed(2)}</div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">Awaiting bowler data...</p>
                  )}
                </div>
              </div>
            </div>

            {/* Deduplicated Animated Recent Events Timeline */}
            <div className="lg:col-span-5 broadcast-panel p-4 sm:p-5 space-y-3 min-w-0 flex flex-col">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">Recent Events Timeline</h3>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    Seq-deduplicated · Live WebSocket
                  </p>
                </div>
                <Link to="/live" className="text-xs font-semibold text-emerald-400 hover:underline whitespace-nowrap">
                  Full Feed →
                </Link>
              </div>

              {uniqueRecentBalls.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-8 text-xs text-slate-400">
                  Waiting for next persisted delivery...
                </div>
              ) : (
                <div className="relative space-y-2.5 pl-4" role="feed" aria-label="Recent match events">
                  <div className="pointer-events-none absolute bottom-2 left-[5px] top-2 w-px bg-white/10" aria-hidden="true" />
                  <AnimatePresence initial={false}>
                    {uniqueRecentBalls.map((b) => {
                      const dotColor =
                        b.eventType === 'wicket'
                          ? 'bg-rose-400'
                          : b.eventType === 'six'
                          ? 'bg-emerald-400 shadow-glow-sm'
                          : b.eventType === 'four'
                          ? 'bg-cyan-400'
                          : 'bg-slate-500';
                      const badgeColor =
                        b.eventType === 'wicket'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                          : b.eventType === 'six'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
                          : b.eventType === 'four'
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                          : 'bg-white/5 text-slate-200 border-white/10';
                      return (
                        <motion.div
                          key={b.seq}
                          initial={prefersReduced ? false : { opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 10 }}
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="relative flex items-start gap-2.5 rounded-xl border border-white/10 bg-stadium-950/75 px-3 py-2.5 text-xs transition hover:border-white/20"
                        >
                          <span
                            className={`absolute -left-[15px] top-3.5 h-2.5 w-2.5 rounded-full border-2 border-stadium-950 ${dotColor}`}
                            aria-hidden="true"
                          />
                          <span className={`stat-mono flex h-7 min-w-[2rem] shrink-0 items-center justify-center rounded-lg border px-1 text-[11px] font-bold ${badgeColor}`}>
                            {b.eventType === 'wicket' ? 'W' : b.eventType === 'wide' ? 'WD' : b.eventType === 'noball' ? 'NB' : b.totalRuns}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 stat-mono text-[10px] text-slate-400">
                              <span>#{b.seq} · Ov {b.overDisplay}</span>
                              <span className="text-slate-300 font-semibold">{b.scoreSnapshot.runs}/{b.scoreSnapshot.wickets}</span>
                            </div>
                            <p className="mt-0.5 text-slate-200 leading-snug line-clamp-2">{b.summaryText}</p>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Stadium Modules */}
      <section data-gsap="scroll-group" aria-label="Stadium features" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">Stadium Modules</h2>
          <span className="text-xs text-slate-400 hidden sm:inline">All routes connected to live backend APIs</span>
        </div>
        <div className="grid gap-3.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(({ to, icon: Icon, title, desc, badge }) => (
            <Link key={to} data-gsap="scroll-item" to={to} className="glass-panel-hover group flex flex-col gap-2.5 p-4">
              <div className="flex items-center justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 transition group-hover:scale-105">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                  {badge}
                </span>
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold text-white group-hover:text-emerald-300 transition">
                  {title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{desc}</p>
              </div>
              <span className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                Open <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Quick Predictor Standings */}
      <section data-gsap="reveal" className="glass-panel p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-sm font-bold text-white">Live Predictor Standings</h2>
          </div>
          <Link to="/predictions" className="text-xs font-semibold text-emerald-400 hover:underline whitespace-nowrap">
            Predict Now →
          </Link>
        </div>
        {leaderboard.length === 0 ? (
          <p className="text-xs text-slate-400">Sign up and predict the next over to claim the top spot.</p>
        ) : (
          <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {leaderboard.slice(0, 4).map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-stadium-950/60 px-3.5 py-2.5 transition hover:border-emerald-400/30"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="stat-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-xs font-bold text-emerald-300">
                    #{row.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{row.username}</div>
                    <div className="text-[10px] text-slate-400">{row.exactHits} exact · {row.adjacentHits} adj</div>
                  </div>
                </div>
                <span className="stat-mono text-sm font-bold text-emerald-300">{row.points} pt</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
