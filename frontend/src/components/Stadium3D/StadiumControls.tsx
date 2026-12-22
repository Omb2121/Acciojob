import { Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import { CAMERA_PRESETS, type CameraPresetId } from './constants';

export function StadiumControls({
  activePreset,
  onSelectPreset,
  onReset,
  autoRotate,
  onToggleAutoRotate,
  isFullscreen,
  onToggleFullscreen,
}: {
  activePreset: CameraPresetId;
  onSelectPreset: (id: CameraPresetId) => void;
  onReset: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-stadium-950/88 p-2 backdrop-blur-md">
      {/* 5 Camera Presets */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
        {CAMERA_PRESETS.map((p) => {
          const active = activePreset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPreset(p.id)}
              aria-pressed={active}
              className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                active
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-stadium-950 shadow-glow-sm'
                  : 'border border-white/10 bg-white/5 text-slate-200 hover:border-teal-400/40 hover:text-white'
              }`}
            >
              {p.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Action Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleAutoRotate}
          aria-pressed={autoRotate}
          aria-label={autoRotate ? 'Pause auto-rotation' : 'Start auto-rotation'}
          className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
            autoRotate
              ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
              : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/25'
          }`}
        >
          {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{autoRotate ? 'Pause' : 'Orbit'}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          aria-label="Reset camera view"
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-400/40 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen 3D stadium' : 'Enter fullscreen 3D stadium'}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-teal-400/40 hover:text-white"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
