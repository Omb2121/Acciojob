import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Droplets, Eye, Layers, Minus, Plus, RotateCcw } from 'lucide-react';
import type { BallRecord, MatchSummary, ScorecardData } from '../../types';
import { getIllustrativeShotSpec } from '../Stadium3D/constants';
import { detectGpuTier } from '../../lib/gpuTier';
import { CricketField2D } from '../CricketField2D';

const LIQUID_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * Cursor-following organic liquid reveal mask sitting slightly over the top-down ground.
 * Inside the liquid meniscus the overlay becomes transparent to uncover the glowing CAD pitch,
 * trajectory arcs & tactical zones; outside it softly tints the ground in midnight blueprint navy.
 */
const LIQUID_FRAG = /* glsl */ `
  uniform vec2 uCursor;
  uniform float uRadius;
  uniform float uTime;
  uniform float uRevealAll;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    // Organic liquid wave distortion around cursor radius
    float ang = atan(vWorldPos.z - uCursor.y, vWorldPos.x - uCursor.x);
    float wave = sin(ang * 5.0 + uTime * 2.4) * 0.75 + cos(ang * 3.0 - uTime * 1.9) * 0.55;
    float d = length(vec2(vWorldPos.x - uCursor.x, vWorldPos.z - uCursor.y)) + wave;

    // Outside mask: subtle translucent navy blueprint veil (still lets outfield shape show through)
    float mask = smoothstep(uRadius - 1.8, uRadius + 1.4, d);
    float effectiveMask = mask * (1.0 - uRevealAll);

    // Subtle crisp emerald/cyan liquid meniscus rim right along the reveal edge
    float rim = (1.0 - smoothstep(0.0, 1.45, abs(d - uRadius))) * (1.0 - uRevealAll);
    vec3 veilColor = vec3(0.015, 0.045, 0.105);
    vec3 rimColor = mix(vec3(0.13, 0.83, 0.93), vec3(0.20, 0.83, 0.60), 0.5 + 0.5 * sin(uTime * 1.6 + ang));

    // Faint blueprint coordinate hatch on masked region
    float grid = step(0.96, fract(vWorldPos.x * 0.25)) + step(0.96, fract(vWorldPos.z * 0.25));
    veilColor += vec3(0.02, 0.16, 0.22) * min(1.0, grid) * 0.55;

    vec3 outCol = mix(veilColor, rimColor, rim * 0.95);
    float outAlpha = max(effectiveMask * 0.72, rim * 0.85);
    gl_FragColor = vec4(outCol, outAlpha);
  }
`;

function paintTechnicalPitchTexture(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.fillStyle = '#072433';
  ctx.fillRect(0, 0, 256, 1024);

  // Subtle length-zone blueprint bands (Yorker, Full, Good Length, Short)
  const zones = [
    { y: 70, h: 120, color: 'rgba(251, 113, 133, 0.28)', label: 'YORKER' },
    { y: 190, h: 160, color: 'rgba(52, 211, 153, 0.22)', label: 'FULL' },
    { y: 350, h: 210, color: 'rgba(34, 211, 238, 0.24)', label: 'GOOD LENGTH' },
    { y: 560, h: 180, color: 'rgba(251, 191, 36, 0.20)', label: 'SHORT' },
  ];
  for (const z of zones) {
    ctx.fillStyle = z.color;
    ctx.fillRect(10, z.y, 236, z.h);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(10, z.y + z.h);
    ctx.lineTo(246, z.y + z.h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(z.label, 128, z.y + z.h / 2 + 7);
  }

  // Crisp popping & bowling crease lines
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 5;
  [70, 954, 130, 894].forEach((y) => {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  });

  // Outer pitch perimeter frame
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 1018);

  return c;
}

function buildEllipsePoints(rx: number, rz: number, y = 0, segments = 96): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
  }
  return pts;
}

function TacticalGroundContent({
  balls,
  innings,
  phase,
  latestBall,
  isReplay,
  liquidMode,
  cursorWorldRef,
}: {
  balls: BallRecord[];
  innings: number;
  phase: 'powerplay' | 'middle' | 'death';
  latestBall: BallRecord | null;
  isReplay: boolean;
  liquidMode: boolean;
  cursorWorldRef: React.MutableRefObject<THREE.Vector2>;
}) {
  const pulseRingRef = useRef<THREE.Mesh | null>(null);
  const pulseAgeRef = useRef(10);
  const lastSeqRef = useRef<number | null>(null);
  const smoothCursorRef = useRef(new THREE.Vector2(0, -2));

  const pitchTexture = useMemo(() => {
    const t = new THREE.CanvasTexture(paintTechnicalPitchTexture());
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);

  const lineObjects = useMemo(() => {
    const makeLine = (pts: THREE.Vector3[], color: string, opacity: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      return new THREE.Line(geo, mat);
    };

    const boundaryRope = makeLine(buildEllipsePoints(34, 30, 0.04), '#34d399', 0.92);
    const outfieldEdge = makeLine(buildEllipsePoints(36, 32, 0.02), '#0ea5e9', 0.35);
    const circle30 = makeLine(buildEllipsePoints(14.5, 14.5, 0.05), '#22d3ee', 0.8);
    const axisX = makeLine([new THREE.Vector3(-37, 0.02, 0), new THREE.Vector3(37, 0.02, 0)], '#1e3a8a', 0.55);
    const axisZ = makeLine([new THREE.Vector3(0, 0.02, -33), new THREE.Vector3(0, 0.02, 33)], '#1e3a8a', 0.55);

    // Subtle 45° tactical sector lines
    const diagA = makeLine([new THREE.Vector3(-24, 0.02, -21), new THREE.Vector3(24, 0.02, 21)], '#0f2d4a', 0.48);
    const diagB = makeLine([new THREE.Vector3(-24, 0.02, 21), new THREE.Vector3(24, 0.02, -21)], '#0f2d4a', 0.48);

    return [boundaryRope, outfieldEdge, circle30, axisX, axisZ, diagA, diagB];
  }, []);

  const liquidUniforms = useMemo(
    () => ({
      uCursor: { value: new THREE.Vector2(0, -2) },
      uRadius: { value: 14.5 },
      uTime: { value: 0 },
      uRevealAll: { value: liquidMode ? 0 : 1 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Actual stored deliveries mapped to illustrative tactical arcs
  const trajectoryItems = useMemo(() => {
    const relevant = balls.filter((b) => b.innings === innings).slice(0, 18);
    const start = new THREE.Vector3(0, 0.32, -8.5);
    return relevant.map((b, idx) => {
      const { angle, dist, apex, color } = getIllustrativeShotSpec(b.seq, b.eventType, b.batRuns);
      const rScale = 0.49;
      const end = new THREE.Vector3(
        Math.cos(angle) * Math.min(33.2, dist * rScale),
        b.eventType === 'six' ? 1.6 : 0.14,
        Math.sin(angle) * Math.min(29.2, dist * rScale * 0.9)
      );
      const mid = start.clone().lerp(end, 0.5);
      mid.y = Math.max(0.45, apex * 0.38);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const isLatest = idx === 0;
      const radius = isLatest ? 0.2 : b.eventType === 'four' || b.eventType === 'six' ? 0.12 : 0.065;
      const geo = new THREE.TubeGeometry(curve, 18, radius, 6, false);
      return { ball: b, geo, color, end, isLatest };
    });
  }, [balls, innings]);

  const fielderCoords = useMemo<[number, number][]>(() => {
    if (phase === 'powerplay') {
      return [
        [3.5, -7.2], [10, -4], [11.2, 2.5], [6, 10], [-6, 10], [-11.2, 2.5], [-10, -4], [-8, -16], [11, -18],
      ];
    }
    if (phase === 'death') {
      return [
        [14, -22], [24, -4], [25, 6], [12, 23], [-12, 23], [-25, 6], [-24, -5], [-8, -11], [9, 5],
      ];
    }
    return [
      [4, -8], [22, -3], [11, 5], [10, 21], [-10, 21], [-23, 5], [-12, -4], [-11, -21], [9, -10],
    ];
  }, [phase]);

  useEffect(() => {
    return () => {
      pitchTexture.dispose();
    };
  }, [pitchTexture]);

  useEffect(() => {
    return () => {
      lineObjects.forEach((l) => {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      });
    };
  }, [lineObjects]);

  useEffect(() => {
    return () => {
      trajectoryItems.forEach((t) => t.geo.dispose());
    };
  }, [trajectoryItems]);

  useEffect(() => {
    if (!latestBall) return;
    if (lastSeqRef.current === null) {
      lastSeqRef.current = latestBall.seq;
      return;
    }
    if (lastSeqRef.current !== latestBall.seq) {
      lastSeqRef.current = latestBall.seq;
      if (
        !isReplay &&
        (latestBall.eventType === 'four' ||
          latestBall.eventType === 'six' ||
          latestBall.eventType === 'wicket')
      ) {
        pulseAgeRef.current = 0;
      }
    }
  }, [latestBall, isReplay]);

  useFrame((_, delta) => {
    liquidUniforms.uTime.value += delta;
    liquidUniforms.uRevealAll.value = THREE.MathUtils.lerp(
      liquidUniforms.uRevealAll.value,
      liquidMode ? 0 : 1,
      Math.min(1, delta * 5.5)
    );
    smoothCursorRef.current.lerp(cursorWorldRef.current, Math.min(1, delta * 8.5));
    liquidUniforms.uCursor.value.copy(smoothCursorRef.current);

    const ring = pulseRingRef.current;
    if (!ring || !latestBall) return;
    if (pulseAgeRef.current < 1.8) {
      pulseAgeRef.current += delta;
      const p = pulseAgeRef.current / 1.8;
      const maxS = latestBall.eventType === 'six' ? 18 : latestBall.eventType === 'four' ? 14 : 9;
      const s = 1 + p * maxS;
      ring.scale.set(s, s, 1);
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.9);
      ring.visible = true;
    } else {
      ring.visible = false;
    }
  });

  const pulseColor =
    latestBall?.eventType === 'wicket' ? '#fb7185' : latestBall?.eventType === 'four' ? '#22d3ee' : '#34d399';
  const latestItem = trajectoryItems[0];

  return (
    <group>
      {/* Subtle tactical midnight outfield surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} scale={[34.5, 30.5, 1]}>
        <circleGeometry args={[1, 72]} />
        <meshBasicMaterial color="#052126" />
      </mesh>

      {/* Technical blueprint floor grid */}
      <gridHelper args={[82, 28, '#0e7490', '#0b223a']} position={[0, -0.02, 0]} />

      {/* Oval boundary rope, 30-yard circle, axes & sectors */}
      {lineObjects.map((obj, i) => (
        <primitive key={i} object={obj} />
      ))}

      {/* Technical length-zone pitch deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <planeGeometry args={[3.4, 20.4]} />
        <meshBasicMaterial map={pitchTexture} />
      </mesh>

      {/* Wickets at both bowling ends */}
      {[-8.8, 8.8].map((z, endIdx) => (
        <group key={endIdx} position={[0, 0.35, z]}>
          {[-0.22, 0, 0.22].map((x, sIdx) => (
            <mesh key={sIdx} position={[x, 0, 0]}>
              <cylinderGeometry args={[0.045, 0.045, 0.72, 6]} />
              <meshBasicMaterial color="#fef08a" />
            </mesh>
          ))}
        </group>
      ))}

      {/* Batter & Bowler tactical markers */}
      <mesh position={[0.4, 0.28, -8.1]}>
        <cylinderGeometry args={[0.45, 0.45, 0.52, 12]} />
        <meshBasicMaterial color="#34d399" />
      </mesh>
      <mesh position={[0.5, 0.28, 10.6]}>
        <cylinderGeometry args={[0.45, 0.45, 0.52, 12]} />
        <meshBasicMaterial color="#fbbf24" />
      </mesh>

      {/* Phase-based illustrative fielding position rings */}
      {fielderCoords.map(([fx, fz], idx) => (
        <group key={idx} position={[fx, 0.09, fz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.55, 0.92, 22]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 0.5, 8]} />
            <meshBasicMaterial color="#7dd3fc" />
          </mesh>
        </group>
      ))}

      {/* Actual persisted delivery trajectory arcs & landing markers */}
      {trajectoryItems.map(({ ball, geo, color, end, isLatest }) => (
        <group key={ball.seq}>
          <mesh geometry={geo}>
            <meshBasicMaterial color={color} transparent opacity={isLatest ? 0.96 : 0.45} />
          </mesh>
          <mesh position={end}>
            <sphereGeometry args={[isLatest ? 0.42 : 0.26, 10, 10]} />
            <meshBasicMaterial color={color} />
          </mesh>
        </group>
      ))}

      {/* Distinct animated live pulse ring on FOUR / SIX / WICKET (suppressed on replay) */}
      <mesh
        ref={pulseRingRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={latestItem ? [latestItem.end.x, 0.18, latestItem.end.z] : [0, 0.18, -8.5]}
        visible={false}
      >
        <ringGeometry args={[0.55, 0.92, 32]} />
        <meshBasicMaterial color={pulseColor} transparent opacity={0.9} depthWrite={false} />
      </mesh>

      {/* Cursor-following GLSL Liquid Reveal Veil */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 2.2, 0]}>
        <planeGeometry args={[86, 76]} />
        <shaderMaterial
          vertexShader={LIQUID_VERT}
          fragmentShader={LIQUID_FRAG}
          uniforms={liquidUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function BlueprintCameraRig({
  controlsRef,
  resetTick,
  zoomAction,
}: {
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  resetTick: number;
  zoomAction: { dir: 'in' | 'out'; tick: number } | null;
}) {
  const { camera } = useThree();

  useEffect(() => {
    if (resetTick === 0) return;
    camera.position.set(0, 62, 10);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [resetTick, camera, controlsRef]);

  useEffect(() => {
    if (!zoomAction || !controlsRef.current) return;
    const factor = zoomAction.dir === 'in' ? 0.8 : 1.25;
    const dir = camera.position.clone().sub(controlsRef.current.target);
    const len = THREE.MathUtils.clamp(dir.length() * factor, 16, 105);
    camera.position.copy(controlsRef.current.target).add(dir.normalize().multiplyScalar(len));
    controlsRef.current.update();
  }, [zoomAction, camera, controlsRef]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan
      enableZoom
      enableRotate
      minDistance={16}
      maxDistance={105}
      maxPolarAngle={Math.PI / 2 - 0.08}
    />
  );
}

export function BlueprintPitchScene({
  match,
  balls,
  scorecard = null,
  selectedBallOverride = null,
  isReplay = false,
}: {
  match: MatchSummary;
  balls: BallRecord[];
  scorecard?: ScorecardData | null;
  selectedBallOverride?: BallRecord | null;
  isReplay?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const cursorWorldRef = useRef(new THREE.Vector2(0, -2));

  const [liquidMode, setLiquidMode] = useState(true);
  const [inView, setInView] = useState(true);
  const [tabActive, setTabActive] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true));
  const [resetTick, setResetTick] = useState(0);
  const [zoomAction, setZoomAction] = useState<{ dir: 'in' | 'out'; tick: number } | null>(null);
  const [tier] = useState(() => detectGpuTier());

  const inn = match.activeInnings;
  const latestBall = selectedBallOverride || balls[0] || null;
  const phase: 'powerplay' | 'middle' | 'death' = useMemo(() => {
    const ov = inn?.currentOverNumber ?? 1;
    if (ov <= Math.max(2, Math.floor(match.maxOvers * 0.3))) return 'powerplay';
    if (ov >= Math.max(match.maxOvers - 4, Math.ceil(match.maxOvers * 0.75))) return 'death';
    return 'middle';
  }, [inn?.currentOverNumber, match.maxOvers]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver((e) => setInView(e[0]?.isIntersecting ?? true), { threshold: 0.05 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const onVis = () => setTabActive(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Lightweight 2D SVG fallback for mobile, low-powered devices, no-WebGL, or reduced motion
  if (tier === 'off' || tier === 'low') {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-950/20 px-3 py-2 text-[11px] text-cyan-200">
          Showing lightweight 2D Tactical Blueprint SVG (optimized for mobile / low-power / reduced-motion).
        </div>
        <CricketField2D
          match={match}
          balls={balls}
          scorecard={scorecard}
          selectedBallOverride={selectedBallOverride}
        />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="broadcast-panel overflow-hidden border border-cyan-400/25 bg-[#020a18]">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-cyan-300" />
          <div>
            <h2 className="font-display text-sm font-bold text-white">Tactical Blueprint — Liquid Reveal</h2>
            <p className="text-[10px] text-slate-400">
              {liquidMode
                ? 'Sweep cursor over the ground to uncover pitch zones, trajectories & field rings'
                : 'Showing full unlocked technical blueprint'}{' '}
              ({phase.toUpperCase()} · {isReplay ? 'REPLAY' : 'LIVE'})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={liquidMode}
            onClick={() => setLiquidMode((v) => !v)}
            className={`inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              liquidMode
                ? 'border-cyan-400/55 bg-cyan-500/20 text-cyan-200'
                : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            {liquidMode ? <Droplets className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {liquidMode ? 'Liquid Cursor' : 'Full Blueprint'}
          </button>

          <button
            type="button"
            aria-label="Zoom in blueprint"
            onClick={() => setZoomAction({ dir: 'in', tick: Date.now() })}
            className="inline-flex h-[40px] w-[40px] sm:h-[34px] sm:w-[34px] items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-cyan-400/40"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Zoom out blueprint"
            onClick={() => setZoomAction({ dir: 'out', tick: Date.now() })}
            className="inline-flex h-[40px] w-[40px] sm:h-[34px] sm:w-[34px] items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-cyan-400/40"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset blueprint camera"
            onClick={() => setResetTick((n) => n + 1)}
            className="inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/40"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      {/* Interactive Top-Down Blueprint Canvas */}
      <div
        className="relative h-[430px] sm:h-[520px] w-full"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
          cursorWorldRef.current.set(nx * 36, ny * 31);
        }}
      >
        <Canvas
          dpr={[1, 1.25]}
          frameloop={inView && tabActive ? 'always' : 'demand'}
          camera={{ position: [0, 62, 10], fov: 44, near: 0.5, far: 250 }}
        >
          <color attach="background" args={['#020a18']} />
          <TacticalGroundContent
            balls={balls}
            innings={inn?.number ?? 1}
            phase={phase}
            latestBall={latestBall}
            isReplay={isReplay}
            liquidMode={liquidMode}
            cursorWorldRef={cursorWorldRef}
          />
          <BlueprintCameraRig controlsRef={controlsRef} resetTick={resetTick} zoomAction={zoomAction} />
        </Canvas>

        {/* Legend & Honest Disclaimer */}
        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex flex-wrap items-center justify-between gap-2 text-[10px] stat-mono">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-stadium-950/80 px-2.5 py-1 backdrop-blur-md">
            <span className="text-emerald-300">● Striker / Six</span>
            <span className="text-amber-300">● Bowler</span>
            <span className="text-cyan-300">● Four / Fielder</span>
            <span className="text-rose-300">● Wicket</span>
          </div>
          <span className="text-slate-300/80">
            Illustrative tactical placement & shot arcs from stored ball outcomes (not Hawk-Eye tracking).
          </span>
        </div>
      </div>
    </div>
  );
}

export default BlueprintPitchScene;
