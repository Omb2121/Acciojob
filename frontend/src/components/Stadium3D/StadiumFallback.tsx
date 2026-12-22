import { AlertTriangle } from 'lucide-react';

export function StadiumFallback({ onSwitch2D }: { onSwitch2D?: () => void }) {
  return (
    <div className="flex h-[380px] sm:h-[460px] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-amber-500/35 bg-stadium-950/90 p-6 text-center">
      <AlertTriangle className="h-8 w-8 text-amber-400" />
      <h3 className="font-display text-base font-bold text-white">3D WebGL View Unavailable</h3>
      <p className="max-w-md text-xs text-slate-400">
        Your browser or device does not currently expose WebGL hardware rendering. Switch back to the crisp Interactive 2D Stadium to continue following every live delivery.
      </p>
      {onSwitch2D && (
        <button type="button" onClick={onSwitch2D} className="btn-primary !text-xs">
          Switch to 2D Stadium
        </button>
      )}
    </div>
  );
}
