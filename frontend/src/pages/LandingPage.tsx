import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bot,
  Database,
  FlaskConical,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import { ScoreboardHero } from '../components/ScoreboardHero';
import { MatchPulsePanel } from '../components/MatchPulsePanel';

export function LandingPage() {
  const { match, balls, leaderboard, loading, error, aiConfigured, dbMode, refreshMatch } = useMatch();

  const modules = [
    {
      to: '/live',
      icon: Activity,
      title: 'Live Scoreboard & Commentary',
      desc: 'Ordered WebSocket replay (/ws?matchId=demo&since=0), persist-before-broadcast pipeline, and async AI commentary.',
      badge: 'Realtime WS',
    },
    {
      to: '/predictions',
      icon: Trophy,
      title: 'Over Predictions & Leaderboard',
      desc: 'Pick 0-5, 6-10, or 11+ before each over starts. Earn 10 pts exact or 3 pts adjacent with automatic settlement.',
      badge: '10 / 3 Scoring',
    },
    {
      to: '/chat',
      icon: MessageSquare,
      title: 'Moderated Fan Chat',
      desc: 'Sliding-window 5 msg / 10s rate limiter with AI moderation blocking abusive messages via HTTP 422.',
      badge: 'HTTP 422 Guard',
    },
    {
      to: '/ask',
      icon: Bot,
      title: 'Ask Krikbuzz AI',
      desc: 'Fact-grounded Q&A calculated in backend from MongoDB ball records. Refuses unsupported trivia cleanly.',
      badge: 'Zero Hallucination',
    },
    {
      to: '/what-if',
      icon: FlaskConical,
      title: 'What-If Lab (1,000 Sims)',
      desc: 'Monte Carlo alternative innings engine running on an immutable snapshot with actual vs hypothetical charts.',
      badge: 'Signature Lab',
    },
    {
      to: '/auth',
      icon: ShieldCheck,
      title: 'Auth & Admin Controls',
      desc: 'JWT + bcrypt authentication with server-enforced fan/admin roles and admin-only simulation triggers.',
      badge: 'RBAC Secured',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Hero intro */}
      <section className="flex flex-col gap-5 pt-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-emerald-300">
              <Zap className="h-3 w-3" />
              The Intelligent Digital Cricket Stadium
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-slate-300">
              <Database className="h-3 w-3 text-sky-400" />
              DB: {dbMode}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-slate-300">
              <Sparkles className="h-3 w-3 text-amber-400" />
              {aiConfigured ? 'Gemini Live' : 'Deterministic Fallback'}
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
            Every ball persisted, replayed, and simulated{' '}
            <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-sky-300 bg-clip-text text-transparent">
              in real time.
            </span>
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-xl leading-relaxed">
            Built on persistent MongoDB sequence counters, race-safe WebSocket replay, grounded match intelligence, and a 1,000-simulation What-If Lab.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <Link to="/live" className="btn-primary">
            Enter Live Match
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/what-if" className="btn-secondary">
            <FlaskConical className="h-4 w-4 text-emerald-400" />
            Open What-If Lab
          </Link>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={refreshMatch} />}

      {/* Live Match Preview */}
      {loading && !match ? (
        <LoadingState label="Connecting to demo match feed..." />
      ) : match ? (
        <div className="space-y-5">
          <ScoreboardHero match={match} balls={balls} />
          <MatchPulsePanel match={match} balls={balls} />
        </div>
      ) : null}

      {/* Module cards */}
      <section aria-label="Stadium features" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">Stadium Modules</h2>
          <span className="text-xs text-slate-400">All routes connected to live backend APIs</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(({ to, icon: Icon, title, desc, badge }) => (
            <Link key={to} to={to} className="glass-panel-hover group flex flex-col gap-3 p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 transition group-hover:scale-105">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                  {badge}
                </span>
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-white group-hover:text-emerald-300 transition">
                  {title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{desc}</p>
              </div>
              <span className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                Launch <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Quick Top Predictors strip */}
      <section className="glass-panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-base font-semibold text-white">Live Predictor Standings</h2>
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
