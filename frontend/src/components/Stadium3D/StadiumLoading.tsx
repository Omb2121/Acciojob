import { Loader2 } from 'lucide-react';

export function StadiumLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-[420px] sm:h-[520px] lg:h-[600px] w-full flex-col items-center justify-center gap-3 rounded-2xl border border-emerald-500/25 bg-gradient-to-b from-[#04111d] to-[#020812] text-center p-6"
    >
      <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      <p className="font-display text-sm font-bold text-white">Initializing 3D Digital Cricket Stadium...</p>
      <p className="max-w-xs text-xs text-slate-400">
        Generating procedural turf, multi-tier bowl, cantilevered roof, floodlight towers, and live jumbotron.
      </p>
    </div>
  );
}
