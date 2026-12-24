import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Radio, X } from 'lucide-react';
import type { BallRecord, MatchSummary, ScorecardData } from '../../types';
import {
  CAMERA_PRESETS,
  DEFAULT_PRESET,
  LIGHTING_THEMES,
  hasWebGLSupport,
  type CameraPresetId,
  type LightingMode,
} from './constants';
import { playBroadcastEventCue } from '../../lib/stadiumAudio';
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
import { WagonWheel3D } from './WagonWheel3D';
import { FieldPlayers3D, type FieldPhase, type SelectedPlayer3D } from './FieldPlayers3D';
import { CelebrationFX3D } from './CelebrationFX3D';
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

const LIGHTING_ORDER: LightingMode[] = ['night', 'twilight', 'day'];

export function StadiumScene({
  match,
  balls,
  scorecard = null,
  selectedBallOverride = null,
  isReplay = false,
  onSwitch2D,
}: {
  match: MatchSummary;
  balls: BallRecord[];
  scorecard?: ScorecardData | null;
  selectedBallOverride?: BallRecord | null;
  isReplay?: boolean;
  onSwitch2D?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastAudioSeqRef = useRef<number | null>(null);
  const [presetId, setPresetId] = useState<CameraPresetId>(DEFAULT_PRESET.id);
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [showWagonWheel, setShowWagonWheel] = useState(false);
  const [lightingMode, setLightingMode] = useState<LightingMode>('night');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<SelectedPlayer3D | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true));
  const [webglOk] = useState(() => hasWebGLSupport());
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const activePreset = useMemo(
    () => CAMERA_PRESETS.find((p) => p.id === presetId) || DEFAULT_PRESET,
    [presetId]
  );

  const lightingTheme = LIGHTING_THEMES[lightingMode];
  const latestBall = selectedBallOverride || balls[0] || null;
  const inn = match.activeInnings;
  const isWicketNow = !isReplay && latestBall?.eventType === 'wicket';
  const boardAccent =
    latestBall?.eventType === 'wicket' && !isReplay
      ? '#fb7185'
      : latestBall?.eventType === 'four' && !isReplay
      ? '#22d3ee'
      : '#10b981';

  // Tactical fielding phase based on real active innings over count
  const fieldPhase: FieldPhase = useMemo(() => {
    const ov = inn?.currentOverNumber ?? 1;
    if (ov <= Math.max(2, Math.floor(match.maxOvers * 0.3))) return 'powerplay';
    if (ov >= Math.max(match.maxOvers - 4, Math.ceil(match.maxOvers * 0.75))) return 'death';
    return 'middle';
  }, [inn?.currentOverNumber, match.maxOvers]);

  const battingColor =
    match.teams.home.code === inn?.battingTeam ? match.teams.home.color : match.teams.away.color;
  const bowlingColor =
    match.teams.home.code === inn?.bowlingTeam ? match.teams.home.color : match.teams.away.color;

  // Lookup real player scorecard stats for the clicked 3D figure
  const selectedPlayerStats = useMemo(() => {
    if (!selectedPlayer || !scorecard || !inn) return null;
    const scInn = scorecard.innings.find((i) => i.number === inn.number);
    if (!scInn) return null;
    if (selectedPlayer.role === 'Striker' || selectedPlayer.role === 'Non-Striker') {
      const b = scInn.batters.find((x) => x.name === selectedPlayer.name);
      if (!b) return null;
      return `${b.runs} (${b.balls}) · 4s: ${b.fours} · 6s: ${b.sixes} · SR ${b.strikeRate.toFixed(1)}`;
    }
    if (selectedPlayer.role === 'Bowler') {
      const bw = scInn.bowlers.find((x) => x.name === selectedPlayer.name);
      if (!bw) return null;
      return `${bw.overs} ov · ${bw.runsConceded} R · ${bw.wickets} W · Econ ${bw.economy.toFixed(2)}`;
    }
    return null;
  }, [selectedPlayer, scorecard, inn]);

  // Opt-in stadium audio cue strictly on NEW live FOUR/SIX/WICKET events
  useEffect(() => {
    if (!latestBall) return;
    if (lastAudioSeqRef.current === null) {
      lastAudioSeqRef.current = latestBall.seq;
      return;
    }
    if (lastAudioSeqRef.current !== latestBall.seq) {
      lastAudioSeqRef.current = latestBall.seq;
      if (
        !isReplay &&
        audioEnabled &&
        (latestBall.eventType === 'four' ||
          latestBall.eventType === 'six' ||
          latestBall.eventType === 'wicket')
      ) {
        playBroadcastEventCue(latestBall.eventType, true);
      }
    }
  }, [latestBall, isReplay, audioEnabled]);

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
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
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
    setSelectedPlayer(null);
  };

  const handleCycleLighting = () => {
    setLightingMode((prev) => LIGHTING_ORDER[(LIGHTING_ORDER.indexOf(prev) + 1) % LIGHTING_ORDER.length]);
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
        isFullscreen ? 'h-screen w-screen rounded-none' : 'h-[450px] sm:h-[540px] lg:h-[620px] w-full'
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
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-200">
            {fieldPhase}
          </span>
        </div>
      )}

      {/* Subtle Drag / Explore Hint (top-right) */}
      <div className="pointer-events-none absolute right-3 top-3 z-20 hidden sm:flex items-center gap-1.5 rounded-full border border-white/10 bg-stadium-950/75 px-3 py-1 text-[10px] font-medium text-slate-300 backdrop-blur-md">
        Drag to orbit 360° · Click player for stats · Scroll to zoom
      </div>

      {/* Selected Player Real-Stats Info Card */}
      {selectedPlayer && (
        <div className="absolute left-3 top-16 z-20 max-w-[260px] rounded-xl border border-teal-400/40 bg-stadium-950/92 p-3 text-xs shadow-xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
                {selectedPlayer.role}
              </div>
              <div className="font-display text-sm font-bold text-white">{selectedPlayer.name}</div>
              <div className="text-[11px] text-slate-300">{selectedPlayer.positionLabel}</div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlayer(null)}
              aria-label="Close player card"
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {selectedPlayerStats && (
            <div className="mt-2 border-t border-white/10 pt-2 stat-mono text-[11px] font-semibold text-emerald-300">
              {selectedPlayerStats}
            </div>
          )}
        </div>
      )}

      {/* Real-time 3D WebGL Stadium Canvas */}
      <CanvasErrorBoundary fallback={<StadiumFallback onSwitch2D={onSwitch2D} />}>
        <Canvas
          shadows={!isMobile}
          dpr={isMobile ? [1, 1.15] : [1, 1.35]}
          frameloop={inView && tabVisible ? 'always' : 'demand'}
          camera={{ position: DEFAULT_PRESET.position, fov: 44, near: 0.5, far: 480 }}
          gl={{ antialias: !isMobile, powerPreference: 'high-performance' }}
          onPointerMissed={() => setSelectedPlayer(null)}
        >
          <color attach="background" args={[lightingTheme.sky]} />
          <fog attach="fog" args={[lightingTheme.fog, lightingTheme.fogNear, lightingTheme.fogFar]} />

          <FloodlightTowers lowQuality={isMobile} theme={lightingTheme} />
          <CricketGround />
          <CricketPitch />
          <Wickets wicketActive={isWicketNow} />
          <BoundaryBoards accentColor={boardAccent} />
          <StadiumStands />
          <CrowdInstances compact={isMobile} />
          <StadiumRoof />
          <StadiumScoreboard match={match} latestBall={latestBall} isReplay={isReplay} />

          {inn && (
            <FieldPlayers3D
              strikerName={inn.striker}
              nonStrikerName={inn.nonStriker}
              bowlerName={inn.currentBowler}
              bowlingTeam={inn.bowlingTeam}
              battingColor={battingColor}
              bowlingColor={bowlingColor}
              phase={fieldPhase}
              selectedId={selectedPlayer?.id ?? null}
              onSelectPlayer={setSelectedPlayer}
            />
          )}

          <WagonWheel3D
            balls={balls}
            visible={showWagonWheel}
            innings={inn?.number ?? 1}
          />
          <DeliveryEffect ball={latestBall} suppressBurst={isReplay} />
          <CelebrationFX3D ball={latestBall} suppress={isReplay} />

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
          showWagonWheel={showWagonWheel}
          onToggleWagonWheel={() => setShowWagonWheel((v) => !v)}
          lightingMode={lightingMode}
          onCycleLighting={handleCycleLighting}
          audioEnabled={audioEnabled}
          onToggleAudio={() => setAudioEnabled((v) => !v)}
        />
        <p className="pointer-events-none text-center text-[10px] text-slate-200/80 drop-shadow">
          Interactive procedural 3D stadium synced to live MongoDB events (shot arcs & fielder spots are illustrative, not Hawkeye tracking).
        </p>
      </div>
    </div>
  );
}

export default StadiumScene;
