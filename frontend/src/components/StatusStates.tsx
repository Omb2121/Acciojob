import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { WsStatus } from '../types';
import { LiveBeacon } from './BroadcastMotion';

export function ConnectionBadge({
  status,
  lastSeq,
  onReconnect,
}: {
  status: WsStatus;
  lastSeq: number;
  onReconnect?: () => void;
}) {
  const styles: Record<WsStatus, { bg: string; tone: 'emerald' | 'sky' | 'amber' | 'rose'; active: boolean; label: string }> = {
    live: {
      bg: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 shadow-[0_0_16px_-6px_rgba(52,211,153,0.5)]',
      tone: 'emerald',
      active: true,
      label: 'LIVE',
    },
    replaying: {
      bg: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
      tone: 'sky',
      active: true,
      label: 'SYNCING',
    },
    connecting: {
      bg: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      tone: 'amber',
      active: true,
      label: 'CONNECTING',
    },
    reconnecting: {
      bg: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      tone: 'amber',
      active: true,
      label: 'RECONNECTING',
    },
    offline: {
      bg: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
      tone: 'rose',
      active: false,
      label: 'OFFLINE',
    },
  };

  const s = styles[status];
  return (
    <div className="flex items-center gap-2">
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors duration-300 ${s.bg}`}
      >
        <LiveBeacon tone={s.tone} active={s.active} size="sm" />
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
    <div
      className="glass-panel p-6 sm:p-7 space-y-5"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3 flex-1">
          <div className="h-5 w-40 rounded-full skeleton-shimmer" />
          <div className="h-12 w-72 max-w-full rounded-xl skeleton-shimmer" />
          <div className="h-4 w-56 max-w-full rounded-lg skeleton-shimmer" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 lg:min-w-[380px]">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 border-t border-white/10 pt-4 text-xs text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export function ReconnectBanner({
  status,
  attempt,
  lastSeq,
  onReconnect,
}: {
  status: WsStatus;
  attempt?: number;
  lastSeq: number;
  onReconnect: () => void;
}) {
  const visible = status === 'reconnecting' || status === 'offline';
  const isOffline = status === 'offline';

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key={isOffline ? 'offline-banner' : 'reconnecting-banner'}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          role="alert"
          aria-live="assertive"
          className={`border-b px-4 py-2 text-xs sm:px-6 ${
            isOffline
              ? 'border-rose-500/40 bg-rose-950/70 text-rose-100'
              : 'border-amber-500/35 bg-amber-950/60 text-amber-100'
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {isOffline ? (
                <WifiOff className="h-4 w-4 shrink-0 text-rose-300" />
              ) : (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-300" />
              )}
              <span>
                {isOffline
                  ? `Live feed disconnected. Cursor held at seq #${lastSeq} for gap-free replay.`
                  : `Reconnecting live feed${attempt ? ` (attempt ${attempt})` : ''} from seq #${lastSeq}...`}
              </span>
            </div>
            <button
              type="button"
              onClick={onReconnect}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-white transition hover:bg-white/20"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reconnect now
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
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
