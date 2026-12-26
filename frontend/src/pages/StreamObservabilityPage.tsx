import { useCallback, useEffect, useRef, useState } from 'react';
import { useStadiumPageMotion } from '../hooks/useStadiumMotion';
import {
  Activity,
  CheckCircle2,
  Database,
  Layers,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
  AlertTriangle,
} from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { apiRequest, getWsBase } from '../lib/api';
import { LiveBeacon } from '../components/BroadcastMotion';
import { ErrorBanner, LoadingState } from '../components/StatusStates';
import type { ObservabilityData } from '../types';

export function StreamObservabilityPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { matchId, wsStatus, wsMeta, lastSeq, reconnectWs } = useMatch();
  const [data, setData] = useState<ObservabilityData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [replayTesting, setReplayTesting] = useState(false);
  const [replayProof, setReplayProof] = useState<{
    since: number;
    receivedSeqs: number[];
    orderOk: boolean;
    duplicates: number;
    elapsedMs: number;
    error?: string;
  } | null>(null);
  useStadiumPageMotion(pageRef, [Boolean(data)]);

  const runLiveReplayTest = useCallback(() => {
    const startSeq = Math.max(0, lastSeq - 8);
    setReplayTesting(true);
    setReplayProof(null);
    const t0 = performance.now();
    const receivedSeqs: number[] = [];
    const seen = new Set<number>();
    let duplicates = 0;
    let orderOk = true;
    let prev = startSeq;
    let settled = false;

    const ws = new WebSocket(`${getWsBase()}?matchId=${encodeURIComponent(matchId)}&since=${startSeq}`);
    const finish = (errMsg?: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ignore close errors
      }
      setReplayProof({
        since: startSeq,
        receivedSeqs,
        orderOk,
        duplicates,
        elapsedMs: Math.round(performance.now() - t0),
        error: errMsg,
      });
      setReplayTesting(false);
    };

    const timer = window.setTimeout(() => finish('Replay probe timed out after 5s'), 5000);

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data));
        if (msg.type === 'ball' && Number.isInteger(msg.seq)) {
          if (seen.has(msg.seq)) duplicates += 1;
          seen.add(msg.seq);
          if (msg.seq <= prev) orderOk = false;
          prev = msg.seq;
          receivedSeqs.push(msg.seq);
        } else if (msg.type === 'sync_complete') {
          finish();
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => finish('WebSocket connection error during replay test');
  }, [lastSeq, matchId]);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<ObservabilityData>(`/api/matches/${matchId}/events/observability`);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch observability telemetry');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    load();
  }, [load, lastSeq]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, [autoRefresh, load]);

  if (loading && !data) {
    return <LoadingState label="Inspecting event stream telemetry & sequence integrity..." />;
  }

  const seqOk = Boolean(data?.sequence.monotonic && data.sequence.gaps === 0 && data.sequence.duplicates === 0);

  return (
    <div ref={pageRef} className="space-y-6">
      <div data-gsap="hero" className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-0.5 text-[11px] font-semibold text-cyan-300">
            <Layers className="h-3.5 w-3.5" />
            Event Stream Observability
          </div>
          <h1 className="font-display type-page font-bold text-white">Realtime Pipeline Telemetry</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Live audit of monotonic sequence persistence, MongoDB durability, WebSocket replay cursors, and async AI processing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              autoRefresh
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            {autoRefresh ? 'Auto-sync ON (5s)' : 'Auto-sync PAUSED'}
          </button>
          <button type="button" onClick={load} className="btn-secondary !py-2 !px-3 !text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button type="button" onClick={reconnectWs} className="btn-secondary !py-2 !px-3 !text-xs">
            <Wifi className="h-3.5 w-3.5" />
            Reconnect Stream
          </button>
          <button
            type="button"
            disabled={replayTesting || lastSeq === 0}
            onClick={runLiveReplayTest}
            className="btn-primary !py-2 !px-3 !text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${replayTesting ? 'animate-spin' : ''}`} />
            {replayTesting ? 'Replaying…' : 'Test Reconnect Replay'}
          </button>
        </div>
      </div>

      {replayProof && (
        <div
          role="status"
          className={`broadcast-panel flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs border ${
            !replayProof.error && replayProof.orderOk && replayProof.duplicates === 0
              ? 'border-cyan-400/45 bg-cyan-950/20 text-cyan-100'
              : 'border-amber-400/45 bg-amber-950/20 text-amber-100'
          }`}
        >
          <div className="space-y-0.5">
            <div className="font-semibold">
              {replayProof.error
                ? `Replay test failed: ${replayProof.error}`
                : `Live /ws Replay Verified — Replayed ${replayProof.receivedSeqs.length} ball(s) from since=${replayProof.since} in ${replayProof.elapsedMs}ms`}
            </div>
            {!replayProof.error && (
              <div className="stat-mono text-[11px] text-slate-300">
                Sequence order: {replayProof.orderOk ? 'STRICTLY ASCENDING' : 'VIOLATION'} • Duplicates: {replayProof.duplicates} • Balls: [{replayProof.receivedSeqs.join(', ')}]
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setReplayProof(null)}
            className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/10"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      {data && (
        <>
          {/* Integrity Verdict Banner */}
          <div
            className={`broadcast-panel flex flex-wrap items-center justify-between gap-3 p-4 border ${
              seqOk ? 'border-emerald-500/40 bg-emerald-950/20' : 'border-amber-500/45 bg-amber-950/20'
            }`}
          >
            <div className="flex items-center gap-3">
              {seqOk ? (
                <ShieldCheck className="h-6 w-6 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="h-6 w-6 text-amber-400 shrink-0" />
              )}
              <div>
                <h2 className="font-display text-sm font-bold text-white">
                  {seqOk
                    ? 'Sequence Integrity Verified — Monotonic, Gap-Free, Deduplicated'
                    : 'Sequence Anomaly Detected — Review Recent Ledger'}
                </h2>
                <p className="stat-mono text-[11px] text-slate-300">
                  Window inspected: #{data.sequence.firstSeq}–#{data.sequence.lastSeq} ({data.sequence.totalInspected} events) •
                  Gaps: {data.sequence.gaps} • Duplicates: {data.sequence.duplicates} • Out-of-order: {data.sequence.outOfOrder}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-200 stat-mono">
              <LiveBeacon tone={wsStatus === 'live' ? 'emerald' : 'amber'} size="xs" active={wsStatus !== 'offline'} />
              CLIENT #{lastSeq}
            </span>
          </div>

          {/* Primary Telemetry Grid */}
          <div data-gsap="stagger" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <ObsTile
              icon={Activity}
              label="Latest Global Seq"
              value={`#${data.sequence.globalSeq}`}
              sub={`Match cursor: #${data.sequence.matchLastSeq}`}
              tone="emerald"
            />
            <ObsTile
              icon={Database}
              label="MongoDB Persistence"
              value={data.database.connected ? 'CONNECTED' : 'DISCONNECTED'}
              sub={`Mode: ${data.database.mode} • ${data.database.totalPersistedForMatch} saved`}
              tone={data.database.connected ? 'emerald' : 'rose'}
            />
            <ObsTile
              icon={Radio}
              label="WebSocket Status"
              value={wsStatus.toUpperCase()}
              sub={`${data.websocket.activeClients} active · ${data.websocket.broadcastsSent ?? 0} sent`}
              tone={wsStatus === 'live' ? 'cyan' : 'amber'}
            />
            <ObsTile
              icon={RefreshCw}
              label="Replay & Recovery"
              value={`${wsMeta.since ?? 0} → ${wsMeta.highWaterMark ?? lastSeq}`}
              sub={`Replayed: ${wsMeta.replayed ?? 0} · Buffered: ${wsMeta.buffered ?? 0} · Reconnects: ${wsMeta.reconnectCount ?? 0}`}
              tone="cyan"
            />
          </div>

          {/* Secondary Pipeline Breakdown */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="broadcast-panel p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Database className="h-3.5 w-3.5 text-emerald-400" />
                Event Persistence Pipeline
              </div>
              <div className="space-y-1.5 text-xs">
                <KV label="Simulator running" value={data.simulator.running ? 'YES' : 'NO'} ok={data.simulator.running} />
                <KV label="Delivery interval" value={`${data.simulator.intervalMs} ms`} ok />
                <KV label="Simulator ticks" value={String(data.simulator.ticksCount)} ok />
                <KV label="Last persist error" value={data.simulator.lastError ? 'Error' : 'None'} ok={!data.simulator.lastError} />
              </div>
            </div>

            <div className="broadcast-panel p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Radio className="h-3.5 w-3.5 text-cyan-400" />
                WebSocket Hub Metrics
              </div>
              <div className="space-y-1.5 text-xs">
                <KV label="Total connections" value={String(data.websocket.totalConnections)} ok />
                <KV label="Server replays served" value={String(data.websocket.replaysServed ?? 0)} ok />
                <KV label="Buffered events flushed" value={String(data.websocket.bufferedFramesFlushed ?? 0)} ok />
                <KV label="Room subscribers" value={String(data.websocket.rooms?.[matchId] ?? 0)} ok />
              </div>
            </div>

            <div className="broadcast-panel p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Async AI Processing Window
              </div>
              <div className="space-y-1.5 text-xs">
                <KV label="Gemini API configured" value={data.ai.configured ? 'LIVE' : 'FALLBACK'} ok={data.ai.configured} />
                <KV label="Completed (last 200)" value={String(data.ai.recentWindow.completed)} ok />
                <KV label="Gemini / Fallback" value={`${data.ai.recentWindow.gemini} / ${data.ai.recentWindow.fallback}`} ok />
                <KV label="Pending / Failed" value={`${data.ai.recentWindow.pending} / ${data.ai.recentWindow.failed}`} ok={data.ai.recentWindow.failed === 0} />
              </div>
            </div>
          </div>

          {/* Live Event Ledger Table */}
          <div data-gsap="reveal" className="broadcast-panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-stadium-850/70 px-5 py-3">
              <h2 className="font-display text-sm font-bold text-white">Recent Persisted Event Ledger (Newest First)</h2>
              <span className="stat-mono text-[11px] text-slate-400">Updated {new Date(data.timestamp).toLocaleTimeString()}</span>
            </div>
            <div className="relative">
              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/5 text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Seq</th>
                    <th className="px-3 py-2.5">Inn/Ov</th>
                    <th className="px-3 py-2.5">Event</th>
                    <th className="px-3 py-2.5">Score</th>
                    <th className="px-3 py-2.5">Persisted</th>
                    <th className="px-3 py-2.5">AI Commentary</th>
                    <th className="px-4 py-2.5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {data.recentEvents.map((ev) => (
                    <tr key={ev.seq} className="hover:bg-white/[0.02]">
                      <td className="stat-mono px-4 py-2 font-bold text-emerald-300">#{ev.seq}</td>
                      <td className="stat-mono px-3 py-2 text-slate-300">I{ev.innings} · {ev.overDisplay}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`stat-mono rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                            ev.eventType === 'wicket'
                              ? 'bg-rose-500/20 text-rose-300'
                              : ev.eventType === 'six'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : ev.eventType === 'four'
                              ? 'bg-cyan-500/20 text-cyan-300'
                              : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {ev.eventType} (+{ev.runs})
                        </span>
                      </td>
                      <td className="stat-mono px-3 py-2 text-white">{ev.score}</td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1 text-emerald-300 text-[11px]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Saved
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`text-[10px] uppercase font-semibold ${
                            ev.commentarySource === 'gemini'
                              ? 'text-cyan-300'
                              : ev.aiStatus === 'pending'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {ev.aiStatus} ({ev.commentarySource})
                        </span>
                      </td>
                      <td className="stat-mono px-4 py-2 text-right text-slate-400">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-stadium-950/90 to-transparent sm:hidden" aria-hidden="true" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ObsTile({
  icon: Icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
  tone: 'emerald' | 'cyan' | 'amber' | 'rose';
}) {
  const colors = {
    emerald: 'text-emerald-300',
    cyan: 'text-cyan-300',
    amber: 'text-amber-300',
    rose: 'text-rose-300',
  }[tone];
  return (
    <div className="broadcast-panel p-4 space-y-1">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-300">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className={`stat-mono text-xl font-bold ${colors}`}>{value}</div>
      <div className="text-[11px] text-slate-300 truncate">{sub}</div>
    </div>
  );
}

function KV({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-white/5 pb-1 last:border-0 last:pb-0">
      <span className="text-slate-300">{label}</span>
      <span className={`stat-mono font-semibold ${ok ? 'text-slate-100' : 'text-amber-300'}`}>{value}</span>
    </div>
  );
}
