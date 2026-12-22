import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Lock, Sparkles, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { apiRequest } from '../lib/api';
import { ErrorBanner } from '../components/StatusStates';
import { RechartsBucketProbChart } from '../components/RechartsAnalytics';
import type { PredictionBucket, PredictionRecord } from '../types';

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 Runs', hint: 'Tight bowling / wicket over' },
  { value: '6-10', label: '6–10 Runs', hint: 'Steady rotation + a boundary' },
  { value: '11+', label: '11+ Runs', hint: 'Explosive over / big hitting' },
];

export function PredictionsPage() {
  const { user, refreshUser } = useAuth();
  const { match, intelligence, leaderboard, refreshLeaderboard, matchId } = useMatch();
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
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const openOver = inn?.openPredictionOver || 1;
  const currentInnings = inn?.number || 1;

  // Keep selected over valid and open when live match advances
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
      setFeedback({ type: 'ok', text: `Locked in "${selectedBucket}" for Innings ${currentInnings}, Over ${selectedOver}!` });
      await Promise.all([loadMyPredictions(), loadSummary(), refreshUser()]);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Prediction failed' });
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
  const avgPts = settledMine.length > 0
    ? (settledMine.reduce((s, p) => s + (p.pointsAwarded || 0), 0) / settledMine.length).toFixed(1)
    : '0.0';
  const hitRate = settledMine.length > 0
    ? Math.round(((exactMine + adjMine) / settledMine.length) * 100)
    : 0;

  const chartData = BUCKETS.map((b) => {
    const modelPct = forecast?.buckets.find((x) => x.bucket === b.value)?.probabilityPct ?? 0;
    const crowdPct = summary.total > 0 ? Math.round((summary.counts[b.value] / summary.total) * 100) : 0;
    return { label: b.label, modelPct, crowdPct };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display type-page font-bold text-white">Predictions & Live Leaderboard</h1>
          <p className="text-xs text-slate-400">
            One prediction per user per over • Locked at over start • <strong className="text-emerald-300">10 pts exact</strong>, <strong className="text-sky-300">3 pts adjacent</strong>
          </p>
        </div>
        {inn && (
          <span className="stat-mono rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            Current: {inn.battingTeam} {inn.runs}/{inn.wickets} ({inn.overs} ov)
          </span>
        )}
      </div>

      {/* Intelligent Next-Over Probability Strip */}
      {forecast && (
        <div className="broadcast-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <h2 className="font-display text-sm font-bold text-white">
                Model Forecast — Over {forecast.targetOver} ({forecast.phase})
              </h2>
            </div>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              Statistical Estimate (Not Guaranteed)
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-white/10 bg-stadium-950/70 p-3">
                <span className="block text-[10px] uppercase tracking-wider text-slate-400">Expected Runs</span>
                <span className="stat-mono text-xl font-bold text-emerald-300">{forecast.expectedRuns}</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-stadium-950/70 p-3">
                <span className="block text-[10px] uppercase tracking-wider text-slate-400">Wicket Risk</span>
                <span className="stat-mono text-xl font-bold text-amber-300">{forecast.wicketProbabilityPct}%</span>
              </div>
              <div className="rounded-xl border border-white/10 bg-stadium-950/70 p-3">
                <span className="block text-[10px] uppercase tracking-wider text-slate-400">Score Range</span>
                <span className="stat-mono text-base font-bold text-cyan-300">
                  {forecast.projectedRange.low}–{forecast.projectedRange.high}
                </span>
              </div>
            </div>
            <div className="lg:col-span-7">
              <RechartsBucketProbChart data={chartData} />
            </div>
          </div>
          <p className="text-[11px] text-slate-400">{forecast.modelNote}</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Prediction form */}
        <div className="lg:col-span-3 space-y-6">
          <div className="glass-panel p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">Predict an Upcoming Over</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                <Lock className="h-3 w-3" />
                Locks at ball 1
              </span>
            </div>

            {!user ? (
              <div className="rounded-2xl border border-white/10 bg-stadium-950/60 p-6 text-center space-y-3">
                <p className="text-sm text-slate-300">Sign in to lock your over predictions and climb the live leaderboard.</p>
                <Link to="/auth" className="btn-primary">Sign In / Sign Up</Link>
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
                        className={`stat-mono rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                          selectedOver === ov
                            ? 'border-emerald-400 bg-emerald-500 text-stadium-950'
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
                        <button
                          key={b.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedBucket(b.value)}
                          className={`flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition ${
                            active
                              ? 'border-emerald-400 bg-emerald-500/15 shadow-glow-sm'
                              : 'border-white/10 bg-stadium-950/60 hover:border-white/25'
                          }`}
                        >
                          <span className="stat-mono text-base font-bold text-white">{b.label}</span>
                          <span className="text-[11px] text-slate-400">{b.hint}</span>
                          <div className="mt-2 w-full">
                            <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                              <span>Crowd</span>
                              <span className="stat-mono">{pct}% ({summary.counts[b.value]})</span>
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
                        </button>
                      );
                    })}
                  </div>
                </div>

                {feedback && (
                  feedback.type === 'err' ? (
                    <ErrorBanner message={feedback.text} />
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-medium text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {feedback.text}
                    </div>
                  )
                )}

                <button type="submit" disabled={submitting || selectableOvers.length === 0} className="btn-primary w-full sm:w-auto">
                  {selectableOvers.length === 0
                    ? 'All Overs Locked'
                    : submitting
                    ? 'Submitting...'
                    : `Lock Prediction: Over ${selectedOver} (${selectedBucket})`}
                </button>
              </form>
            )}
          </div>

          {/* Personal history + performance analytics */}
          {user && (
            <div className="glass-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-white">Your Predictions & Accuracy</h3>
                <span className="stat-mono text-xs text-emerald-300">{user.points} total pts</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-2.5">
                  <span className="block text-[10px] uppercase text-slate-400">Hit Rate</span>
                  <span className="stat-mono text-base font-bold text-emerald-300">{hitRate}%</span>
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
                          <span className="text-slate-400">Actual: <strong className="stat-mono text-white">{p.actualRuns}</strong> ({p.actualBucket})</span>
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

        {/* Live Leaderboard */}
        <div className="lg:col-span-2">
          <div className="glass-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/10 bg-stadium-850/70 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white">Live Leaderboard</h2>
              </div>
              <button type="button" onClick={refreshLeaderboard} className="text-[11px] font-semibold text-emerald-400 hover:underline">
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
                  <div
                    key={row.id}
                    className={`flex items-center justify-between px-5 py-3 text-xs ${
                      user?.id === row.id ? 'bg-emerald-500/10' : ''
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
                        <div className="truncate font-semibold text-white">
                          {row.username}
                          {user?.id === row.id && <span className="ml-1.5 text-[10px] text-emerald-400">(You)</span>}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {row.exactHits} exact · {row.adjacentHits} adjacent · {row.predictionsCount} total
                        </div>
                      </div>
                    </div>
                    <span className="stat-mono text-sm font-bold text-emerald-300">{row.points} pt</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
