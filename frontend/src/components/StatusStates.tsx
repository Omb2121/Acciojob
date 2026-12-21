import { AlertTriangle, Loader2, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { WsStatus } from '../types';

export function ConnectionBadge({
  status,
  lastSeq,
  onReconnect,
}: {
  status: WsStatus;
  lastSeq: number;
  onReconnect?: () => void;
}) {
  const styles: Record<WsStatus, { bg: string; dot: string; label: string }> = {
    live: {
      bg: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      dot: 'bg-emerald-400 animate-pulse-live',
      label: 'LIVE',
    },
    replaying: {
      bg: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
      dot: 'bg-sky-400 animate-pulse',
      label: 'SYNCING',
    },
    connecting: {
      bg: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      dot: 'bg-amber-400 animate-pulse',
      label: 'CONNECTING',
    },
    reconnecting: {
      bg: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      dot: 'bg-amber-400 animate-pulse',
      label: 'RECONNECTING',
    },
    offline: {
      bg: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
      dot: 'bg-rose-400',
      label: 'OFFLINE',
    },
  };

  const s = styles[status];
  return (
    <div className="flex items-center gap-2">
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${s.bg}`}
      >
        <span className={`h-2 w-2 rounded-full ${s.dot}`} />
        {status === 'offline' ? <WifiOff className="h-3 w-3" /> : <Wifi className="h-3 w-3" />}
        <span>{s.label}</span>
        <span className="stat-mono text-[10px] opacity-80">#{lastSeq}</span>
      </span>
      {(status === 'offline' || status === 'reconnecting') && onReconnect && (
        <button
          type="button"
          onClick={onReconnect}
          aria-label="Reconnect live feed"
          className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 transition hover:border-emerald-400/40 hover:text-emerald-300"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Loading stadium telemetry...' }: { label?: string }) {
  return (
    <div className="glass-panel flex flex-col items-center justify-center gap-3 p-12 text-center" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      <p className="text-sm text-slate-300">{label}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary !py-1.5 !text-xs">
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass-panel flex flex-col items-center justify-center gap-2 p-10 text-center">
      <h3 className="font-display text-base font-semibold text-white">{title}</h3>
      <p className="max-w-md text-sm text-slate-400">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
