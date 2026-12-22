import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Radio } from 'lucide-react';
import type { BallRecord, MatchSummary } from '../../types';
import { CAMERA_PRESETS, DEFAULT_PRESET, hasWebGLSupport, type CameraPresetId } from './constants';
import { CricketGround } from './CricketGround';
import { CricketPitch } from './CricketPitch';
import { Wickets } from './Wickets';
import { BoundaryBoards } from './BoundaryBoards';
import { StadiumStands } from './StadiumStands';
import { CrowdInstances } from './CrowdInstances';
import { StadiumRoof } from './StadiumRoof';
import { FloodlightTowers } from './FloodlightTowers';
import { StadiumScoreboard } from './StadiumScoreboard';
import { DeliveryEffect } from './DeliveryEffect';
import { StadiumCamera } from './StadiumCamera';
import { StadiumControls } from './StadiumControls';
import { StadiumFallback } from './StadiumFallback';

class CanvasErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function StadiumScene({
  match,
  balls,
  selectedBallOverride = null,
  isReplay = false,
  onSwitch2D,
}: {
  match: MatchSummary;
  balls: BallRecord[];
  selectedBallOverride?: BallRecord | null;
  isReplay?: boolean;
  onSwitch2D?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [presetId, setPresetId] = useState<CameraPresetId>(DEFAULT_PRESET.id);
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [inView, setInView] = useState(true);
  const [webglOk] = useState(() => hasWebGLSupport());
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const activePreset = useMemo(
    () => CAMERA_PRESETS.find((p) => p.id === presetId) || DEFAULT_PRESET,
    [presetId]
  );

  const latestBall = selectedBallOverride || balls[0] || null;
  const inn = match.activeInnings;
  const isWicketNow = !isReplay && latestBall?.eventType === 'wicket';
  const boardAccent =
    latestBall?.eventType === 'wicket' && !isReplay
      ? '#fb7185'
      : latestBall?.eventType === 'four' && !isReplay
      ? '#22d3ee'
      : '#10b981';

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Pause rendering when scrolled out of viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleSelectPreset = (id: CameraPresetId) => {
    setPresetId(id);
    setPresetTrigger((n) => n + 1);
  };

  const handleReset = () => {
    setPresetId(DEFAULT_PRESET.id);
    setPresetTrigger((n) => n + 1);
  };

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // ignore unsupported fullscreen API
    }
  };

  if (!webglOk) {
    return <StadiumFallback onSwitch2D={onSwitch2D} />;
  }

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-2xl border border-teal-400/25 bg-[#020813] shadow-2xl ${
        isFullscreen ? 'h-screen w-screen rounded-none' : 'h-[430px] sm:h-[520px] lg:h-[600px] w-full'
      }`}
    >
      {/* Floating Live Match Info Overlay (top-left) */}
      {inn && (
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-stadium-950/82 px-3 py-2 backdrop-blur-md">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            <Radio className="h-3 w-3" />
            {isReplay ? 'REPLAY 3D' : 'LIVE 3D'}
          </span>
          <span className="stat-mono text-sm font-bold text-white">
            {inn.battingTeam} {inn.runs}/{inn.wickets}
          </span>
          <span className="stat-mono text-xs text-slate-300">({inn.overs} ov)</span>
        </div>
      )}

      {/* Subtle Drag / Explore Hint (top-right) */}
      <div className="pointer-events-none absolute right-3 top-3 z-20 hidden sm:flex items-center gap-1.5 rounded-full border border-white/10 bg-stadium-950/75 px-3 py-1 text-[10px] font-medium text-slate-300 backdrop-blur-md">
        Drag to orbit 360° · Scroll to zoom · Right-drag to pan
      </div>

      {/* Real-time 3D WebGL Stadium Canvas */}
      <CanvasErrorBoundary fallback={<StadiumFallback onSwitch2D={onSwitch2D} />}>
        <Canvas
          shadows={!isMobile}
          dpr={isMobile ? [1, 1.35] : [1, 1.75]}
          frameloop={inView ? 'always' : 'demand'}
          camera={{ position: DEFAULT_PRESET.position, fov: 44, near: 0.5, far: 480 }}
          gl={{ antialias: !isMobile, powerPreference: 'high-performance' }}
        >
          {/* Deep midnight stadium sky & atmospheric depth fog */}
          <color attach="background" args={['#030916']} />
          <fog attach="fog" args={['#030916', 145, 340]} />

          <FloodlightTowers lowQuality={isMobile} />
          <CricketGround />
          <CricketPitch />
          <Wickets wicketActive={isWicketNow} />
          <BoundaryBoards accentColor={boardAccent} />
          <StadiumStands />
          <CrowdInstances compact={isMobile} />
          <StadiumRoof />
          <StadiumScoreboard match={match} latestBall={latestBall} isReplay={isReplay} />
          <DeliveryEffect ball={latestBall} suppressBurst={isReplay} />

          <StadiumCamera
            preset={activePreset}
            presetTrigger={presetTrigger}
            autoRotate={autoRotate}
            onUserInteract={() => setAutoRotate(false)}
          />
        </Canvas>
      </CanvasErrorBoundary>

      {/* Bottom Floating Camera Controls + Tracking Disclaimer */}
      <div className="absolute inset-x-2.5 bottom-2.5 z-20 space-y-1.5">
        <StadiumControls
          activePreset={presetId}
          onSelectPreset={handleSelectPreset}
          onReset={handleReset}
          autoRotate={autoRotate}
          onToggleAutoRotate={() => setAutoRotate((v) => !v)}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />
        <p className="pointer-events-none text-center text-[10px] text-slate-300/80 drop-shadow">
          Interactive procedural 3D stadium synced to live MongoDB events (shot arc is illustrative, not Hawkeye tracking).
        </p>
      </div>
    </div>
  );
}

export default StadiumScene;
