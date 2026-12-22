import { useCallback, useEffect, useState } from 'react';
import {
  Database,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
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

export function AdminDashboardPage() {
  const { matchId, refreshMatch, refreshScorecard } = useMatch();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [count, setCount] = useState(1);
  const [event, setEvent] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadAdmin = useCallback(async () => {
    try {
      const [ov, us] = await Promise.all([
        apiRequest<AdminOverview>('/api/admin/overview'),
        apiRequest<{ users: AdminUserRow[] }>('/api/admin/users'),
      ]);
      setOverview(ov);
      setUsers(us.users);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to load admin overview' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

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
