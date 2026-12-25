import { useCallback, useEffect, useState } from 'react';
import {
  Clapperboard,
  Database,
  Flame,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useMatch } from '../context/MatchContext';
import { ErrorBanner } from '../components/StatusStates';

interface AdminOverview {
  globalSeq: number;
  counts: { balls: number; users: number; predictions: number; chatMessages: number };
  simulator: { running: boolean; matchId: string; intervalMs: number; ticksCount: number; lastBallAt: string | null; lastError: string | null };
  websocket: { activeClients: number; totalConnections: number; rooms: Record<string, number> };
  dbMode: string;
  aiConfigured: boolean;
}

interface AdminUserRow {
  id: string;
  username: string;
  email: string;
  role: string;
  points: number;
  predictionsCount: number;
}

interface StageDirectorItem {
  id: string;
  matchId: string;
  requestedEvent: 'six' | 'four' | 'wicket';
  status: 'queued' | 'processing' | 'completed' | 'failed';
  requestedBy: { userId: string; username: string; email: string };
  deliverySeq: number | null;
  deliverySummary: string;
  errorMessage: string;
  requestedAt: string | null;
  completedAt: string | null;
}

export function AdminDashboardPage() {
  const { matchId, stageDirectorTick, refreshMatch, refreshScorecard } = useMatch();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [stageActive, setStageActive] = useState<StageDirectorItem | null>(null);
  const [stageHistory, setStageHistory] = useState<StageDirectorItem[]>([]);
  const [stageBusy, setStageBusy] = useState(false);
  const [count, setCount] = useState(1);
  const [event, setEvent] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStageDirector = useCallback(async () => {
    try {
      const sd = await apiRequest<{ active: StageDirectorItem | null; history: StageDirectorItem[] }>(
        `/api/admin/matches/${matchId}/stage-director`
      );
      setStageActive(sd.active || null);
      setStageHistory(Array.isArray(sd.history) ? sd.history : []);
    } catch {
      // handled cleanly by overview load error
    }
  }, [matchId]);

  const loadAdmin = useCallback(async () => {
    try {
      const [ov, us, sd] = await Promise.all([
        apiRequest<AdminOverview>('/api/admin/overview'),
        apiRequest<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiRequest<{ active: StageDirectorItem | null; history: StageDirectorItem[] }>(
          `/api/admin/matches/${matchId}/stage-director`
        ),
      ]);
      setOverview(ov);
      setUsers(us.users);
      setStageActive(sd.active || null);
      setStageHistory(Array.isArray(sd.history) ? sd.history : []);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to load admin overview' });
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  // Refresh Stage Director queue & history in real time whenever WS broadcasts an update
  useEffect(() => {
    if (stageDirectorTick > 0) {
      loadStageDirector();
    }
  }, [stageDirectorTick, loadStageDirector]);

  async function queueStageEvent(requested: 'six' | 'four' | 'wicket') {
    setStageBusy(true);
    setMsg(null);
    try {
      const res = await apiRequest<{
        event: StageDirectorItem;
        active: StageDirectorItem | null;
        history: StageDirectorItem[];
      }>(`/api/admin/matches/${matchId}/stage-director`, {
        method: 'POST',
        body: JSON.stringify({ event: requested }),
      });
      setStageActive(res.active || null);
      setStageHistory(res.history || []);
      setMsg({
        ok: true,
        text: `Stage Director queued ${requested.toUpperCase()} for the next live simulator delivery.`,
      });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to queue Stage Director event' });
    } finally {
      setStageBusy(false);
    }
  }

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = { count };
      if (event) payload.event = event;
      const res = await apiRequest<{ simulatedCount: number; lastSeq: number }>(`/api/matches/${matchId}/simulate`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMsg({ ok: true, text: `Simulated ${res.simulatedCount} delivery(s). Latest global seq #${res.lastSeq}.` });
      await Promise.all([loadAdmin(), refreshMatch(), refreshScorecard()]);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Simulation failed' });
    } finally {
      setBusy(false);
    }
  }

  async function toggleSimulator() {
    if (!overview) return;
    setBusy(true);
    setMsg(null);
    try {
      const action = overview.simulator.running ? 'stop' : 'start';
      await apiRequest('/api/admin/simulator/toggle', {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setMsg({ ok: true, text: `Continuous demo simulator ${action === 'start' ? 'started' : 'paused'}.` });
      await loadAdmin();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Toggle failed' });
    } finally {
      setBusy(false);
    }
  }

  async function handleNewRound() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ seasonRound: number; lastSeq: number }>(`/api/admin/matches/${matchId}/new-round`, {
        method: 'POST',
      });
      setMsg({
        ok: true,
        text: `Rolled over to Round ${res.seasonRound}. Global seq preserved at #${res.lastSeq} (never reset!).`,
      });
      await Promise.all([loadAdmin(), refreshMatch(), refreshScorecard()]);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Rollover failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-0.5 text-[11px] font-semibold text-amber-300">
            <Shield className="h-3.5 w-3.5" />
            Admin Control Room
          </div>
          <h1 className="mt-1 font-display type-page font-bold text-white">Stadium Operations Dashboard</h1>
          <p className="text-xs text-slate-400">
            Execute admin-only <code className="text-emerald-300">POST /api/matches/{matchId}/simulate</code>, inspect live telemetry, and manage rounds.
          </p>
        </div>
        <button type="button" onClick={loadAdmin} className="btn-secondary !py-2 !text-xs">
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Telemetry
        </button>
      </div>

      {msg && (
        msg.ok ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-medium text-emerald-200">
            {msg.text}
          </div>
        ) : (
          <ErrorBanner message={msg.text} />
        )
      )}

      {/* Telemetry cards */}
      {loading && !overview ? (
        <div className="glass-panel flex items-center justify-center gap-2 p-8 text-xs text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
          Loading admin telemetry...
        </div>
      ) : overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Global Seq Counter" value={`#${overview.globalSeq}`} sub="Monotonic, persisted" />
          <StatCard label="Persisted Balls" value={String(overview.counts.balls)} sub={`DB: ${overview.dbMode}`} />
          <StatCard label="Active WS Clients" value={String(overview.websocket.activeClients)} sub={`${overview.websocket.totalConnections} total`} />
          <StatCard label="Users / Predictions" value={`${overview.counts.users} / ${overview.counts.predictions}`} sub={`${overview.counts.chatMessages} chat msgs`} />
        </div>
      ) : null}

      {/* ADMIN STAGE DIRECTOR — One-time queued override for the REAL simulator */}
      <section aria-label="Admin Stage Director" className="broadcast-panel relative overflow-hidden border border-emerald-400/35 p-5 sm:p-6 space-y-5">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-400 via-cyan-400 to-rose-400" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
              <Clapperboard className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">Stage Director</h2>
              <p className="text-xs text-slate-400">
                Queue a one-time override for the next real delivery — persisted with monotonic seq, prediction scoring, WS broadcast &amp; Gemini commentary.
              </p>
            </div>
          </div>

          <div
            role="status"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider stat-mono ${
              stageActive?.status === 'processing'
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                : stageActive?.status === 'queued'
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            {stageActive && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {stageActive
              ? `${stageActive.status}: ${stageActive.requestedEvent.toUpperCase()}`
              : 'IDLE · Auto-Sim Active'}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            disabled={stageBusy || Boolean(stageActive)}
            onClick={() => queueStageEvent('six')}
            className="flex min-h-[58px] items-center justify-center gap-2.5 rounded-2xl border border-emerald-300/60 bg-gradient-to-r from-emerald-500/25 to-teal-500/20 px-4 py-3 text-sm font-extrabold uppercase tracking-wider text-emerald-200 shadow-glow-sm transition hover:from-emerald-400/35 hover:to-teal-400/30 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Sparkles className="h-5 w-5" />
            <span>Force Six</span>
          </button>

          <button
            type="button"
            disabled={stageBusy || Boolean(stageActive)}
            onClick={() => queueStageEvent('four')}
            className="flex min-h-[58px] items-center justify-center gap-2.5 rounded-2xl border border-cyan-300/60 bg-gradient-to-r from-cyan-500/25 to-sky-500/20 px-4 py-3 text-sm font-extrabold uppercase tracking-wider text-cyan-200 transition hover:from-cyan-400/35 hover:to-sky-400/30 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Zap className="h-5 w-5" />
            <span>Force Four</span>
          </button>

          <button
            type="button"
            disabled={stageBusy || Boolean(stageActive)}
            onClick={() => queueStageEvent('wicket')}
            className="flex min-h-[58px] items-center justify-center gap-2.5 rounded-2xl border border-rose-300/60 bg-gradient-to-r from-rose-500/25 to-amber-500/15 px-4 py-3 text-sm font-extrabold uppercase tracking-wider text-rose-200 transition hover:from-rose-400/35 hover:to-amber-400/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Flame className="h-5 w-5" />
            <span>Force Wicket</span>
          </button>
        </div>

        {/* Stage Director Audit History */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-stadium-950/60">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Stage Director Event History</span>
            <span className="stat-mono text-emerald-300">{stageHistory.length} event{stageHistory.length === 1 ? '' : 's'}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/5 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2">Requested</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Seq</th>
                  <th className="px-3 py-2">Admin</th>
                  <th className="px-4 py-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {stageHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-5 text-center text-xs text-slate-400">
                      No Stage Director events triggered yet. Normal autonomous simulation is running.
                    </td>
                  </tr>
                ) : (
                  stageHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2 font-bold uppercase">
                        <span
                          className={
                            item.requestedEvent === 'six'
                              ? 'text-emerald-300'
                              : item.requestedEvent === 'four'
                              ? 'text-cyan-300'
                              : 'text-rose-300'
                          }
                        >
                          {item.requestedEvent}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase stat-mono ${
                            item.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : item.status === 'processing'
                              ? 'bg-cyan-500/20 text-cyan-200'
                              : item.status === 'queued'
                              ? 'bg-amber-500/20 text-amber-200'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="stat-mono px-3 py-2 text-slate-200">
                        {item.deliverySeq !== null ? `#${item.deliverySeq}` : '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-300">
                        <span className="font-medium text-white">{item.requestedBy.username}</span>{' '}
                        <span className="hidden sm:inline text-slate-400">({item.requestedBy.email})</span>
                      </td>
                      <td className="stat-mono px-4 py-2 text-right text-slate-400">
                        {item.requestedAt ? new Date(item.requestedAt).toLocaleTimeString() : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Manual simulate trigger */}
        <form onSubmit={handleSimulate} className="glass-panel p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-emerald-400" />
            <h2 className="font-display text-lg font-bold text-white">Trigger Ball Simulation</h2>
          </div>
          <p className="text-xs text-slate-400">
            Inject deliveries directly through the persist-before-broadcast pipeline for live demonstrations.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="sim-count" className="text-xs font-medium text-slate-300">Deliveries (1–30)</label>
              <input
                id="sim-count"
                type="number"
                min={1}
                max={30}
                value={count}
                onChange={(e) => setCount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
                className="input-field stat-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sim-event" className="text-xs font-medium text-slate-300">Optional Forced Event</label>
              <select
                id="sim-event"
                value={event}
                onChange={(e) => setEvent(e.target.value)}
                className="input-field"
              >
                <option value="">Random (Phase-Aware)</option>
                <option value="four">Boundary Four (4)</option>
                <option value="six">Maximum Six (6)</option>
                <option value="wicket">Wicket (W)</option>
                <option value="single">Single (1)</option>
                <option value="dot">Dot Ball (0)</option>
                <option value="wide">Wide (+1 Extra)</option>
                <option value="noball">No Ball (+1 Extra)</option>
              </select>
            </div>
          </div>

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            Simulate {count} Ball{count > 1 ? 's' : ''}
          </button>
        </form>

        {/* Continuous demo simulator control */}
        <div className="glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-sky-400" />
              <h2 className="font-display text-lg font-bold text-white">Continuous Demo Engine</h2>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                overview?.simulator.running
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-500/20 text-slate-300'
              }`}
            >
              {overview?.simulator.running ? 'RUNNING' : 'PAUSED'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
              <span className="text-slate-400 block">Interval</span>
              <span className="stat-mono font-bold text-white">{overview?.simulator.intervalMs ?? 2800} ms</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-stadium-950/60 p-3">
              <span className="text-slate-400 block">Auto-ticks this boot</span>
              <span className="stat-mono font-bold text-white">{overview?.simulator.ticksCount ?? 0}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={toggleSimulator} className="btn-secondary flex-1">
              {overview?.simulator.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {overview?.simulator.running ? 'Pause Auto-Sim' : 'Resume Auto-Sim'}
            </button>
            <button type="button" disabled={busy} onClick={handleNewRound} className="btn-secondary flex-1">
              <RotateCcw className="h-4 w-4 text-amber-300" />
              Start New Round
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Starting a new round resets innings scores to 0/0 while keeping the global sequence counter climbing forever.
          </p>
        </div>
      </div>

      {/* User directory */}
      <div className="glass-panel overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/10 bg-stadium-850/70 px-5 py-3.5">
          <Users className="h-4 w-4 text-emerald-400" />
          <h2 className="font-display text-base font-bold text-white">Registered Accounts</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Username</th>
                <th className="px-5 py-2.5">Email</th>
                <th className="px-3 py-2.5">Role</th>
                <th className="px-3 py-2.5 text-right">Points</th>
                <th className="px-5 py-2.5 text-right">Predictions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-6 text-center text-xs text-slate-400">
                    {loading ? 'Loading registered accounts...' : 'No registered accounts found.'}
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-2.5 font-semibold text-white">{u.username}</td>
                    <td className="px-5 py-2.5 text-slate-300">{u.email}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          u.role === 'admin' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="stat-mono px-3 py-2.5 text-right font-bold text-emerald-300">{u.points}</td>
                    <td className="stat-mono px-5 py-2.5 text-right text-slate-300">{u.predictionsCount}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="broadcast-panel p-4">
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">{label}</span>
      <span className="stat-mono mt-1 block text-2xl font-bold text-white">{value}</span>
      <span className="mt-0.5 block text-[11px] text-slate-400">{sub}</span>
    </div>
  );
}
