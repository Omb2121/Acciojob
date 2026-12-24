import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Layers, RotateCcw } from 'lucide-react';
import type { BallRecord, MatchSummary } from '../../types';
import { getIllustrativeShotSpec } from '../Stadium3D/constants';
import { hasWebGL } from '../../lib/gpuTier';

function buildEllipsePoints(rx: number, rz: number, y = 0, segments = 96): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
  }
  return pts;
}

function BlueprintGeometry({
  reveal,
  balls,
  innings,
  phase,
}: {
  reveal: number; // 0..1
  balls: BallRecord[];
  innings: number;
  phase: 'powerplay' | 'middle' | 'death';
}) {
  const lineObjects = useMemo(() => {
    const makeLine = (pts: THREE.Vector3[], color: string, opacity: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      return new THREE.Line(geo, mat);
    };

    const outer = makeLine(buildEllipsePoints(34, 30, 0.02), '#22d3ee', 0.85);
    const mid = makeLine(buildEllipsePoints(28, 24.5, 0.02), '#0ea5e9', 0.35);
    const circle30 = makeLine(buildEllipsePoints(14.5, 14.5, 0.03), '#34d399', 0.72);
    const pitchOutline = makeLine(
      [
        new THREE.Vector3(-1.55, 0.04, -10),
        new THREE.Vector3(1.55, 0.04, -10),
        new THREE.Vector3(1.55, 0.04, 10),
        new THREE.Vector3(-1.55, 0.04, 10),
        new THREE.Vector3(-1.55, 0.04, -10),
      ],
      '#34d399',
      0.95
    );

    const creaseNorth = makeLine(
      [new THREE.Vector3(-2.6, 0.05, -8.8), new THREE.Vector3(2.6, 0.05, -8.8)],
      '#67e8f9',
      0.95
    );
    const creaseSouth = makeLine(
      [new THREE.Vector3(-2.6, 0.05, 8.8), new THREE.Vector3(2.6, 0.05, 8.8)],
      '#67e8f9',
      0.95
    );

    // Technical axis crosshairs
    const axisX = makeLine([new THREE.Vector3(-36, 0.01, 0), new THREE.Vector3(36, 0.01, 0)], '#1e3a8a', 0.65);
    const axisZ = makeLine([new THREE.Vector3(0, 0.01, -32), new THREE.Vector3(0, 0.01, 32)], '#1e3a8a', 0.65);

    return [outer, mid, circle30, pitchOutline, creaseNorth, creaseSouth, axisX, axisZ];
  }, []);

  // Trajectory arcs sourced strictly from real persisted deliveries (illustrative direction)
  const trajectoryTubes = useMemo(() => {
    const relevant = balls.filter((b) => b.innings === innings).slice(0, 14);
    const start = new THREE.Vector3(0, 0.45, -8.5);
    return relevant.map((b) => {
      const { angle, dist, apex, color } = getIllustrativeShotSpec(b.seq, b.eventType, b.batRuns);
      const rScale = 0.48;
      const end = new THREE.Vector3(
        Math.cos(angle) * Math.min(31, dist * rScale),
        b.eventType === 'six' ? 1.8 : 0.12,
        Math.sin(angle) * Math.min(27, dist * rScale * 0.9)
      );
      const mid = start.clone().lerp(end, 0.5);
      mid.y = Math.max(0.5, apex * 0.42);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const geo = new THREE.TubeGeometry(curve, 18, b.eventType === 'four' || b.eventType === 'six' ? 0.12 : 0.06, 6, false);
      return { seq: b.seq, geo, color, end };
    });
  }, [balls, innings]);

  const fielderCoords = useMemo<[number, number][]>(() => {
    if (phase === 'powerplay') {
      return [
        [3.2, -7], [10, -4], [11, 2.5], [6, 10], [-6, 10], [-11, 2.5], [-10, -4], [-8, -16], [11, -18],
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
      lineObjects.forEach((l) => {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      });
    };
  }, [lineObjects]);

  useEffect(() => {
    return () => {
      trajectoryTubes.forEach((t) => t.geo.dispose());
    };
  }, [trajectoryTubes]);

  const showFielders = reveal >= 0.35;
  const showTrajectories = reveal >= 0.65;

  return (
    <group>
      {/* Blueprint technical grid floor */}
      <gridHelper args={[84, 28, '#0e7490', '#0c2742']} position={[0, -0.02, 0]} />

      {/* CAD oval & pitch wireframe lines */}
      {lineObjects.map((obj, idx) => (
        <primitive key={idx} object={obj} />
      ))}

      {/* Translucent blueprint pitch deck plane fading in with reveal */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[3.1, 20]} />
        <meshBasicMaterial color="#10b981" transparent opacity={0.12 + reveal * 0.2} depthWrite={false} />
      </mesh>

      {/* Wireframe wicket markers at both bowling ends */}
      {[-8.8, 8.8].map((z, i) => (
        <mesh key={i} position={[0, 0.4, z]}>
          <boxGeometry args={[0.38, 0.8, 0.1]} />
          <meshBasicMaterial color="#22d3ee" wireframe />
        </mesh>
      ))}

      {/* Fielding position tactical rings */}
      {showFielders &&
        fielderCoords.map(([fx, fz], i) => (
          <group key={i} position={[fx, 0.08, fz]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.55, 0.85, 20]} />
              <meshBasicMaterial
                color="#38bdf8"
                transparent
                opacity={Math.min(1, (reveal - 0.35) * 3)}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.9, 6]} />
              <meshBasicMaterial color="#22d3ee" transparent opacity={0.75} />
            </mesh>
          </group>
        ))}

      {/* Illustrative delivery trajectories sourced from real persisted ball events */}
      {showTrajectories &&
        trajectoryTubes.map((t) => (
          <group key={t.seq}>
            <mesh geometry={t.geo}>
              <meshBasicMaterial
                color={t.color}
                transparent
                opacity={Math.min(0.85, (reveal - 0.65) * 2.5)}
              />
            </mesh>
            <mesh position={t.end}>
              <sphereGeometry args={[0.25, 8, 8]} />
              <meshBasicMaterial color={t.color} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

export function BlueprintPitchScene({
  match,
  balls,
}: {
  match: MatchSummary;
  balls: BallRecord[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [reveal, setReveal] = useState(100);
  const [inView, setInView] = useState(true);
  const [webglOk] = useState(() => hasWebGL());
  const [resetTick, setResetTick] = useState(0);

  const inn = match.activeInnings;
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

  if (!webglOk) {
    return (
      <div className="broadcast-panel p-8 text-center text-xs text-slate-300">
        WebGL is unavailable on this device — use the 2D Interactive Stadium tab instead.
      </div>
    );
  }

  return (
    <div ref={containerRef} className="broadcast-panel overflow-hidden border border-cyan-400/25 bg-[#020a18]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-cyan-300" />
          <div>
            <h2 className="font-display text-sm font-bold text-white">Blueprint Reveal — Technical Pitch CAD</h2>
            <p className="text-[10px] text-slate-400">
              Scrub layers from wireframe pitch → fielding rings → illustrative delivery trajectories ({phase.toUpperCase()})
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-[11px] text-cyan-200 stat-mono">
            <span>Reveal {reveal}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={reveal}
              onChange={(e) => setReveal(Number(e.target.value))}
              className="w-24 sm:w-32 accent-cyan-400 cursor-pointer"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setReveal(100);
              setResetTick((n) => n + 1);
            }}
            aria-label="Reset blueprint view"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/40"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="relative h-[400px] sm:h-[480px] w-full">
        <Canvas
          key={resetTick}
          dpr={[1, 1.5]}
          frameloop={inView ? 'always' : 'demand'}
          camera={{ position: [0, 39, 50], fov: 42, near: 0.5, far: 250 }}
        >
          <color attach="background" args={['#020a18']} />
          <BlueprintGeometry
            reveal={reveal / 100}
            balls={balls}
            innings={inn?.number ?? 1}
            phase={phase}
          />
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.07}
            minDistance={12}
            maxDistance={95}
            maxPolarAngle={Math.PI / 2 - 0.06}
          />
        </Canvas>
        <p className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] text-cyan-200/75">
          Drag to orbit · Scroll to zoom · Trajectories are illustrative reconstructions from real ball outcomes (not Hawkeye tracking).
        </p>
      </div>
    </div>
  );
}

export default BlueprintPitchScene;
