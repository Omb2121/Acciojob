import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bot,
  Database,
  Flame,
  FlaskConical,
  Layers,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import { ScoreboardHero } from '../components/ScoreboardHero';
import { LiveBeacon } from '../components/BroadcastMotion';
import { RechartsMomentumChart } from '../components/RechartsAnalytics';

export function LandingPage() {
  const { match, intelligence, balls, leaderboard, loading, error, aiConfigured, dbMode, wsStatus, lastSeq, refreshMatch } = useMatch();

  const winProb = intelligence?.winProbability;
  const forecast = intelligence?.nextOverForecast;
  const topBatter = intelligence?.playerImpact?.batters?.[0] || null;
  const topBowler = intelligence?.playerImpact?.bowlers?.[0] || null;

  const modules = [
    {
      to: '/live',
      icon: Activity,
      title: 'Live Arena & Replay',
      desc: 'Switch seamlessly between LIVE stream and historical ball-by-ball REPLAY with 2D field & commentary sync.',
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
      desc: 'Gemini-powered answers backed strictly by MongoDB calculations with evidence citations & refusal guardrails.',
      badge: 'Grounded AI',
    },
    {
      to: '/chat',
      icon: MessageSquare,
      title: 'Fan Community',
      desc: 'Real WebSocket presence, emoji reactions, live match polls, 5/10s rate limit, and HTTP 422 AI moderation.',
      badge: 'HTTP 422 Guard',
    },
    {
      to: '/stream',
      icon: Layers,
      title: 'Stream Observability',
      desc: 'Verify monotonic sequence integrity, DB durability, replay high-water marks, and async AI status live.',
      badge: 'Zero Gaps',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Broadcast Hero */}
      <section className="flex flex-col gap-4 pt-1 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-300">
              <Zap className="h-3 w-3" />
              Intelligent Digital Cricket Stadium
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-300">
              <Database className="h-3 w-3 text-cyan-400" />
              DB: {dbMode}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-300">
              <LiveBeacon tone={wsStatus === 'live' ? 'emerald' : 'amber'} active={wsStatus !== 'offline'} size="xs" />
              WS: {wsStatus} #{lastSeq}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-slate-300">
              <Sparkles className="h-3 w-3 text-amber-400" />
              {aiConfigured ? 'Gemini Live' : 'Deterministic Fallback'}
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            Krikbuzz Live —{' '}
            <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
              Every Ball Persisted. Replayed. Simulated. Understood.
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link to="/live" className="btn-primary !py-2.5">
            Enter Live Arena
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/what-if" className="btn-secondary !py-2.5">
            <FlaskConical className="h-4 w-4 text-emerald-400" />
            What-If Lab
          </Link>
          <Link to="/stream" className="btn-secondary !py-2.5">
            <Layers className="h-4 w-4 text-cyan-400" />
            Observability
          </Link>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={refreshMatch} />}

      {/* Live Scoreboard */}
      {loading && !match ? (
        <LoadingState label="Connecting to demo match feed..." />
      ) : match ? (
        <ScoreboardHero match={match} balls={balls} />
      ) : null}

      {/* Live Match Intelligence Dashboard */}
      {match && (
        <section aria-label="Live match intelligence" className="grid gap-5 lg:grid-cols-12">
          {/* Win Prob + Projected Range + Player Impact */}
          <div className="lg:col-span-5 space-y-4">
            {/* Model Win Probability */}
            <div className="broadcast-panel relative overflow-hidden p-5 space-y-3">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400/80 via-cyan-400/70 to-amber-400/60" />
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-white">Model Win Probability</h2>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Statistical Estimate</span>
              </div>

              {winProb ? (
                <>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-bold text-emerald-300">
                      {winProb.battingTeam} <span className="stat-mono text-lg">{winProb.battingWinPct}%</span>
                    </span>
                    <span className="font-bold text-cyan-300">
                      <span className="stat-mono text-lg">{winProb.bowlingWinPct}%</span> {winProb.bowlingTeam}
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-stadium-950/90 border border-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                      style={{ width: `${winProb.battingWinPct}%` }}
                    />
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 to-sky-400 transition-all duration-500"
                      style={{ width: `${winProb.bowlingWinPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">{winProb.basis}</p>
                </>
              ) : (
                <p className="text-xs text-slate-400">Loading model probabilities...</p>
              )}

              {forecast && (
                <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
                  <MiniKpi label="Projected Range" value={`${forecast.projectedRange.low}–${forecast.projectedRange.high}`} accent="emerald" />
                  <MiniKpi label={`Ov ${forecast.targetOver} Exp.`} value={`${forecast.expectedRuns} r`} accent="cyan" />
                  <MiniKpi label="Wicket Risk" value={`${forecast.wicketProbabilityPct}%`} accent="amber" />
                </div>
              )}
            </div>

            {/* Player Impact Cards */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="broadcast-panel p-4 space-y-1.5">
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

              <div className="broadcast-panel p-4 space-y-1.5">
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

          {/* Right Recharts Momentum Graph + Recent Events */}
          <div className="lg:col-span-7 space-y-4">
            <RechartsMomentumChart data={intelligence?.momentum || []} height={210} title="Live Match Momentum (Over by Over)" />

            <div className="broadcast-panel p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">Recent Match Events</h2>
                <Link to="/live" className="text-[11px] font-semibold text-emerald-400 hover:underline">
                  Full Arena →
                </Link>
              </div>
              {balls.length === 0 ? (
                <p className="text-xs text-slate-400">Waiting for deliveries...</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {balls.slice(0, 4).map((b) => (
                    <div key={b.seq} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-stadium-950/70 px-3 py-2 text-xs">
                      <span
                        className={`stat-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
                          b.eventType === 'wicket'
                            ? 'bg-rose-500/20 text-rose-300'
                            : b.eventType === 'six'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : b.eventType === 'four'
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'bg-white/10 text-slate-200'
                        }`}
                      >
                        {b.eventType === 'wicket' ? 'W' : b.eventType === 'wide' ? 'WD' : b.eventType === 'noball' ? 'NB' : b.totalRuns}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="stat-mono text-[10px] text-slate-400">
                          #{b.seq} · Ov {b.overDisplay} · {b.scoreSnapshot.runs}/{b.scoreSnapshot.wickets}
                        </div>
                        <div className="truncate text-slate-200">{b.summaryText}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Stadium Modules */}
      <section aria-label="Stadium features" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">Stadium Modules</h2>
          <span className="text-xs text-slate-400">All routes connected to live backend APIs</span>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(({ to, icon: Icon, title, desc, badge }) => (
            <Link key={to} to={to} className="glass-panel-hover group flex flex-col gap-2.5 p-4">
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
      <section className="glass-panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-sm font-bold text-white">Live Predictor Standings</h2>
          </div>
          <Link to="/predictions" className="text-xs font-semibold text-emerald-400 hover:underline">
            Make a Prediction →
          </Link>
        </div>
        {leaderboard.length === 0 ? (
          <p className="text-xs text-slate-400">Sign up and predict the next over to claim the top spot.</p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {leaderboard.slice(0, 4).map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-stadium-950/60 px-3.5 py-2.5"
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

function MiniKpi({ label, value, accent }: { label: string; value: string; accent: 'emerald' | 'cyan' | 'amber' }) {
  const color = accent === 'emerald' ? 'text-emerald-300' : accent === 'cyan' ? 'text-cyan-300' : 'text-amber-300';
  return (
    <div className="rounded-xl border border-white/10 bg-stadium-950/75 px-2.5 py-2">
      <span className="block text-[9px] uppercase tracking-wider text-slate-400 truncate">{label}</span>
      <span className={`stat-mono text-sm font-bold ${color}`}>{value}</span>
    </div>
  );
}
