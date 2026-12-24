import { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { gsap, useGSAP } from '../lib/gsap';
import { useStadiumPageMotion } from '../hooks/useStadiumMotion';
import { useJellyScroll } from '../hooks/useJellyScroll';
import { Check, CheckCircle2, Clock, Lock, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { apiRequest } from '../lib/api';
import { AnimatedNumber } from '../components/BroadcastMotion';
import { ErrorBanner } from '../components/StatusStates';
import {
  RechartsAccuracyChart,
  RechartsBucketProbChart,
  RechartsPlayerImpactChart,
  RechartsProgressionChart,
} from '../components/RechartsAnalytics';
import type { PredictionBucket, PredictionRecord } from '../types';

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 Runs', hint: 'Tight bowling / wicket over' },
  { value: '6-10', label: '6–10 Runs', hint: 'Steady rotation + a boundary' },
  { value: '11+', label: '11+ Runs', hint: 'Explosive over / big hitting' },
];

export function PredictionsPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { user, refreshUser } = useAuth();
  const { match, intelligence, leaderboard, refreshLeaderboard, matchId } = useMatch();
  useStadiumPageMotion(pageRef, []);
  useJellyScroll(pageRef);
  const inn = match?.activeInnings;
  const forecast = intelligence?.nextOverForecast;

  const [selectedOver, setSelectedOver] = useState<number>(1);
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [summary, setSummary] = useState<{ total: number; counts: Record<PredictionBucket, number> }>({
    total: 0,
    counts: { '0-5': 0, '6-10': 0, '11+': 0 },
  });
  const [submitting, setSubmitting] = useState(false);
  const lockBannerRef = useRef<HTMLDivElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string; key: number } | null>(null);

  // GSAP confirmation pulse when prediction locks on backend
  useGSAP(
    () => {
      const el = lockBannerRef.current;
      if (!el || feedback?.type !== 'ok') return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          el,
          { scale: 0.94, opacity: 0, y: -6 },
          { scale: 1, opacity: 1, y: 0, duration: 0.45, ease: 'back.out(1.8)', clearProps: 'transform,opacity' }
        );
      });
      return () => mm.revert();
    },
    { dependencies: [feedback?.key] }
  );

  const openOver = inn?.openPredictionOver || 1;
  const currentInnings = inn?.number || 1;
  // Real match-state countdown until the next open over locks at ball 1
  const ballsUntilLock =
    inn && selectedOver === openOver && openOver === (inn.currentOverNumber ?? 1) + 1
      ? Math.max(0, 6 - (inn.ballsInCurrentOver ?? 0))
      : null;

  useEffect(() => {
    if (selectedOver < openOver && match) {
      setSelectedOver(Math.min(match.maxOvers, openOver));
    }
  }, [openOver, selectedOver, match]);

  const loadMyPredictions = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const data = await apiRequest<{ predictions: PredictionRecord[] }>(`/api/matches/${matchId}/predictions/me`);
      setMyPredictions(data.predictions);
    } catch {
      // ignore
    }
  }, [user, matchId]);

  const loadSummary = useCallback(async () => {
    try {
      const data = await apiRequest<{ total: number; counts: Record<PredictionBucket, number> }>(
        `/api/matches/${matchId}/predictions/summary?innings=${currentInnings}&overNumber=${selectedOver}`
      );
      setSummary({ total: data.total, counts: data.counts });
    } catch {
      // ignore
    }
  }, [matchId, currentInnings, selectedOver]);

  useEffect(() => {
    loadMyPredictions();
    refreshLeaderboard();
  }, [loadMyPredictions, refreshLeaderboard, inn?.completedOvers]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({
          innings: currentInnings,
          overNumber: selectedOver,
          bucket: selectedBucket,
        }),
      });
      setFeedback({
        type: 'ok',
        text: `Locked in "${selectedBucket}" for Innings ${currentInnings}, Over ${selectedOver}!`,
        key: Date.now(),
      });
      await Promise.all([loadMyPredictions(), loadSummary(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Prediction failed',
        key: Date.now(),
      });
    } finally {
      setSubmitting(false);
    }
  }

  const selectableOvers = match
    ? Array.from({ length: Math.max(0, match.maxOvers - openOver + 1) }, (_, i) => openOver + i).slice(0, 6)
    : [];

  const settledMine = myPredictions.filter((p) => p.status === 'settled');
  const exactMine = settledMine.filter((p) => p.outcome === 'exact').length;
  const adjMine = settledMine.filter((p) => p.outcome === 'adjacent').length;
  const missMine = settledMine.filter((p) => p.outcome === 'miss').length;
  const avgPts =
    settledMine.length > 0
      ? (settledMine.reduce((s, p) => s + (p.pointsAwarded || 0), 0) / settledMine.length).toFixed(1)
      : '0.0';
  const hitRate =
    settledMine.length > 0 ? Math.round(((exactMine + adjMine) / settledMine.length) * 100) : 0;

  const chartData = BUCKETS.map((b) => {
    const modelPct = forecast?.buckets.find((x) => x.bucket === b.value)?.probabilityPct ?? 0;
    const crowdPct = summary.total > 0 ? Math.round((summary.counts[b.value] / summary.total) * 100) : 0;
    return { label: b.label, modelPct, crowdPct };
  });

  return (
    <div ref={pageRef} className="space-y-6">
      <div data-gsap="hero" className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display type-page font-bold text-white">Predictions & Live Leaderboard</h1>
          <p className="text-xs text-slate-400">
            One prediction per user per over • Locked at over start •{' '}
            <strong className="text-emerald-300">10 pts exact</strong>,{' '}
            <strong className="text-sky-300">3 pts adjacent</strong>
          </p>
        </div>
        {inn && (
          <span className="stat-mono rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            Current: {inn.battingTeam} <AnimatedNumber value={inn.runs} />/<AnimatedNumber value={inn.wickets} /> ({inn.overs} ov)
          </span>
        )}
      </div>

      {/* Primary Interaction (left) + Leaderboard (right desktop / below mobile) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* Prediction Arena Card */}
          <div data-gsap="stagger">
            <div data-jelly className="broadcast-panel relative overflow-hidden p-5 sm:p-6 space-y-5">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400/80 via-cyan-400/70 to-amber-400/60" />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white">Predict an Upcoming Over</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 stat-mono">
                <Lock className="h-3 w-3" />
                {ballsUntilLock !== null
                  ? `Locks in ${ballsUntilLock} legal ball${ballsUntilLock === 1 ? '' : 's'}`
                  : 'Locks at ball 1'}
              </span>
            </div>

            {!user ? (
              <div className="rounded-2xl border border-white/10 bg-stadium-950/60 p-6 text-center space-y-3">
                <p className="text-sm text-slate-300">Sign in to lock your over predictions and climb the live leaderboard.</p>
                <Link to="/auth" className="btn-primary w-full sm:w-auto">Sign In / Sign Up</Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Select Open Over (Innings {currentInnings})
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {selectableOvers.map((ov) => (
                      <button
                        key={ov}
                        type="button"
                        aria-pressed={selectedOver === ov}
                        onClick={() => setSelectedOver(ov)}
                        className={`stat-mono min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                          selectedOver === ov
                            ? 'border-emerald-400 bg-emerald-500 text-stadium-950 shadow-glow-sm'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:border-emerald-400/40'
                        }`}
                      >
                        Over {ov}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Choose Runs Bucket
                  </label>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {BUCKETS.map((b) => {
                      const pct = summary.total > 0 ? Math.round((summary.counts[b.value] / summary.total) * 100) : 0;
                      const active = selectedBucket === b.value;
                      return (
                        <motion.button
                          key={b.value}
                          type="button"
                          whileTap={{ scale: 0.98 }}
                          aria-pressed={active}
                          onClick={() => setSelectedBucket(b.value)}
                          className={`relative flex flex-col items-start gap-1 overflow-hidden rounded-2xl border p-4 text-left transition ${
                            active
                              ? 'border-transparent bg-emerald-500/15'
                              : 'border-white/10 bg-stadium-950/60 hover:border-white/25'
                          }`}
                        >
                          {active && (
                            <motion.div
                              layoutId="pred-bucket-active-ring"
                              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                              className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-emerald-400 shadow-glow-sm"
                            />
                          )}
                          <div className="relative flex w-full items-center justify-between">
                            <span className="stat-mono text-base font-bold text-white">{b.label}</span>
                            {active && (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-stadium-950">
                                <Check className="h-3 w-3 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <span className="relative text-[11px] text-slate-400">{b.hint}</span>
                          <div className="relative mt-2 w-full">
                            <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                              <span>Crowd ({summary.counts[b.value]})</span>
                              <span className="stat-mono">{pct}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <motion.div
                                initial={false}
                                animate={{ width: `${pct}%` }}
                                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                                className="h-full rounded-full bg-emerald-400"
                              />
                            </div>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {feedback && (
                    feedback.type === 'err' ? (
                      <motion.div
                        key={feedback.key}
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                      >
                        <ErrorBanner message={feedback.text} />
                      </motion.div>
                    ) : (
                      <div
                        ref={lockBannerRef}
                        key={feedback.key}
                        className="flex items-center gap-2.5 rounded-xl border border-emerald-400/55 bg-emerald-500/20 px-4 py-3 text-xs font-semibold text-emerald-100 shadow-glow-sm"
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
                        <span>{feedback.text}</span>
                      </div>
                    )
                  )}
                </AnimatePresence>

                <button type="submit" disabled={submitting || selectableOvers.length === 0} className="btn-primary w-full sm:w-auto">
                  {selectableOvers.length === 0
                    ? 'All Overs Locked'
                    : submitting
                    ? 'Locking prediction...'
                    : `Lock Prediction: Over ${selectedOver} (${selectedBucket})`}
                </button>
              </form>
            )}
            </div>
          </div>

          {/* Model vs Crowd Distribution Analytics */}
          {forecast && (
            <div data-jelly className="broadcast-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  <h2 className="font-display text-sm font-bold text-white">
                    Predicted Runs Distribution — Over {forecast.targetOver} ({forecast.phase})
                  </h2>
                </div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  Model vs Crowd
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-stadium-950/70 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Expected</span>
                  <span className="stat-mono text-xl font-bold text-emerald-300">
                    <AnimatedNumber value={forecast.expectedRuns} decimals={1} />
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-stadium-950/70 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Wicket Risk</span>
                  <span className="stat-mono text-xl font-bold text-amber-300">
                    <AnimatedNumber value={forecast.wicketProbabilityPct} />%
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-stadium-950/70 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Proj. Range</span>
                  <span className="stat-mono text-sm sm:text-base font-bold text-cyan-300">
                    {forecast.projectedRange.low}–{forecast.projectedRange.high}
                  </span>
                </div>
              </div>
              <RechartsBucketProbChart data={chartData} />
              <p className="text-[11px] text-slate-400">{forecast.modelNote}</p>
            </div>
          )}

          {/* Personal Accuracy Analytics + History */}
          {user && (
            <div className="broadcast-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-white">Your Accuracy & History</h3>
                <span className="stat-mono text-xs font-bold text-emerald-300">
                  <AnimatedNumber value={user.points} /> total pts
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-2.5">
                  <span className="block text-[10px] uppercase text-slate-400">Hit Rate</span>
                  <span className="stat-mono text-base font-bold text-emerald-300"><AnimatedNumber value={hitRate} />%</span>
                </div>
                <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-2.5">
                  <span className="block text-[10px] uppercase text-slate-400">Exact / Adj</span>
                  <span className="stat-mono text-base font-bold text-cyan-300">{exactMine} / {adjMine}</span>
                </div>
                <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-2.5">
                  <span className="block text-[10px] uppercase text-slate-400">Avg Pts / Ov</span>
                  <span className="stat-mono text-base font-bold text-white">{avgPts}</span>
                </div>
              </div>

              <RechartsAccuracyChart exact={exactMine} adjacent={adjMine} miss={missMine} />

              {myPredictions.length === 0 ? (
                <p className="text-xs text-slate-400">You have not placed any predictions yet.</p>
              ) : (
                <div className="space-y-2">
                  {myPredictions.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-stadium-950/60 px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="stat-mono font-bold text-white">Inn {p.innings} · Ov {p.overNumber}</span>
                        <span className="rounded-md bg-white/10 px-2 py-0.5 stat-mono font-semibold text-emerald-300">
                          {p.bucket}
                        </span>
                      </div>
                      {p.status === 'pending' ? (
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <Clock className="h-3.5 w-3.5" />
                          Pending
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400">
                            Actual: <strong className="stat-mono text-white">{p.actualRuns}</strong> ({p.actualBucket})
                          </span>
                          <span
                            className={`stat-mono rounded-md px-2 py-0.5 font-bold ${
                              p.outcome === 'exact'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : p.outcome === 'adjacent'
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-white/5 text-slate-400'
                            }`}
                          >
                            +{p.pointsAwarded} pt ({p.outcome})
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Animated Live Leaderboard (sits below prediction card on mobile!) */}
        <div data-gsap="stagger" className="lg:col-span-5 min-w-0">
          <div data-jelly className="space-y-6">
          <div className="broadcast-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/10 bg-stadium-850/70 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white">Live Leaderboard</h2>
              </div>
              <button type="button" onClick={refreshLeaderboard} className="min-h-[36px] text-xs font-semibold text-emerald-400 hover:underline">
                Refresh
              </button>
            </div>
            <div className="divide-y divide-white/5">
              {leaderboard.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No players ranked yet. Be the first!
                </div>
              ) : (
                leaderboard.map((row) => (
                  <motion.div
                    layout="position"
                    key={row.id}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className={`flex items-center justify-between px-5 py-3 text-xs transition ${
                      user?.id === row.id ? 'bg-emerald-500/10' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`stat-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-bold ${
                          row.rank === 1
                            ? 'bg-amber-400/20 text-amber-300'
                            : row.rank === 2
                            ? 'bg-slate-300/20 text-slate-200'
                            : row.rank === 3
                            ? 'bg-orange-400/20 text-orange-300'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {row.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-white">
                          <span className="truncate">{row.username}</span>
                          {user?.id === row.id && <span className="text-[10px] text-emerald-400">(You)</span>}
                          {typeof row.streak === 'number' && row.streak >= 2 && (
                            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-300">
                              {row.streak}🔥 streak
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {row.exactHits} exact · {row.adjacentHits} adjacent · {row.predictionsCount} total
                          {typeof row.accuracyPct === 'number' && row.predictionsCount > 0 && (
                            <> · {row.accuracyPct}% acc</>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="stat-mono text-sm font-bold text-emerald-300">
                      <AnimatedNumber value={row.points} /> pt
                    </span>
                  </motion.div>
                ))
              )}
            </div>
          </div>

          {/* Score Projection Mini-Chart */}
          <RechartsProgressionChart
            data={intelligence?.momentum || []}
            target={inn?.target}
            height={210}
            title="Live Score Projection Trajectory"
          />
          </div>
        </div>
      </div>

      {/* Player Performance Comparisons */}
      <section data-gsap="reveal" aria-label="Player performance comparisons">
        <div data-jelly className="space-y-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <h2 className="font-display text-base font-bold text-white">Player Performance Comparisons</h2>
        </div>
        <RechartsPlayerImpactChart
          batters={intelligence?.playerImpact?.batters || []}
          bowlers={intelligence?.playerImpact?.bowlers || []}
        />
        </div>
      </section>
    </div>
  );
}
