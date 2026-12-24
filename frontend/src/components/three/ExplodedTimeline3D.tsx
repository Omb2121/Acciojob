import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Layers, Minimize2, Maximize2, RotateCcw } from 'lucide-react';
import { gsap, ScrollTrigger } from '../../lib/gsap';
import type { WhatIfResponse } from '../../types';
import { detectGpuTier } from '../../lib/gpuTier';

function makeLabelTexture(title: string, subtitle: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 440;
  c.height = 104;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(4, 12, 26, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(4, 4, 432, 96, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = 'bold 20px monospace';
    ctx.fillText(title, 22, 40);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(subtitle, 22, 74);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function LayerBadge({
  position,
  texture,
}: {
  position: [number, number, number];
  texture: THREE.CanvasTexture;
}) {
  return (
    <sprite position={position} scale={[5.6, 1.32, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
}

function ExplodedScenarioContent({
  result,
  targetExplode,
}: {
  result: WhatIfResponse;
  targetExplode: number; // 0..1
}) {
  const groupRefs = {
    history: useRef<THREE.Group | null>(null),
    actual: useRef<THREE.Group | null>(null),
    hypo: useRef<THREE.Group | null>(null),
    dist: useRef<THREE.Group | null>(null),
  };
  const explodeRef = useRef(0);
  const connectorLineRef = useRef<THREE.Line | null>(null);
  const deltaBridgeRef = useRef<THREE.Line | null>(null);

  const forked = result.forkedBall;
  const hist = result.hypotheticalHistogram || result.histogram || [];
  const maxHistCount = Math.max(...hist.map((b) => b.count), 1);

  const { actualTube, hypoTube, actualEnd, hypoEnd, forkX } = useMemo(() => {
    const rows = result.overByOverComparison || [];
    const maxScore = Math.max(
      result.actualSnapshot.target || 0,
      result.baselineSummary.p90,
      result.hypotheticalSummary.p90,
      100
    );
    const toY = (runs: number) => (runs / maxScore) * 3.1;

    const aPts: THREE.Vector3[] = [];
    const hPts: THREE.Vector3[] = [];

    if (rows.length >= 2) {
      rows.forEach((r, idx) => {
        const x = -5.8 + (idx / (rows.length - 1)) * 13.6;
        aPts.push(new THREE.Vector3(x, toY(r.actualP50), 0));
        hPts.push(new THREE.Vector3(x, toY(r.hypoP50), 0));
      });
    } else {
      aPts.push(
        new THREE.Vector3(-5.8, 0.4, 0),
        new THREE.Vector3(7.8, toY(result.baselineSummary.median), 0)
      );
      hPts.push(
        new THREE.Vector3(-5.8, 0.4, 0),
        new THREE.Vector3(7.8, toY(result.hypotheticalSummary.median), 0)
      );
    }

    const aCurve = new THREE.CatmullRomCurve3(aPts);
    const hCurve = new THREE.CatmullRomCurve3(hPts);
    return {
      actualTube: new THREE.TubeGeometry(aCurve, 44, 0.2, 8, false),
      hypoTube: new THREE.TubeGeometry(hCurve, 44, 0.22, 8, false),
      actualEnd: aPts[aPts.length - 1],
      hypoEnd: hPts[hPts.length - 1],
      forkX: -5.8,
    };
  }, [result]);

  const labels = useMemo(() => {
    const f = result.forkedBall;
    const delta = result.deltaVsBaseline.medianRuns;
    const deltaLabel = `${delta >= 0 ? '+' : ''}${delta} runs`;
    return {
      history: makeLabelTexture(
        'LAYER 1 • ORIGINAL HISTORY',
        f ? `${f.replayedPriorBalls} balls • Fork at ${f.scoreBefore.runs}/${f.scoreBefore.wickets}` : `${result.actualSnapshot.runs}/${result.actualSnapshot.wickets} (${result.actualSnapshot.overs} ov)`,
        '#fbbf24'
      ),
      actual: makeLabelTexture(
        'LAYER 2 • ACTUAL BRANCH',
        f ? `${f.actualEventType.toUpperCase()} (+${f.actualTotalRuns}) → Median ${result.baselineSummary.median}` : `Baseline Median ${result.baselineSummary.median}`,
        '#22d3ee'
      ),
      hypo: makeLabelTexture(
        'LAYER 3 • ALTERNATIVE BRANCH',
        f ? `${f.hypotheticalEventType.toUpperCase()} (+${f.hypotheticalTotalRuns}) → Median ${result.hypotheticalSummary.median} (${deltaLabel})` : `Hypothetical ${result.hypotheticalSummary.median} (${deltaLabel})`,
        '#34d399'
      ),
      dist: makeLabelTexture(
        `LAYER 4 • ${result.parameters.iterations.toLocaleString()} MONTE CARLO TRIALS`,
        `P10–P90: ${result.hypotheticalSummary.p10}–${result.hypotheticalSummary.p90} (Hypothetical)`,
        '#6ee7b7'
      ),
    };
  }, [result]);

  // Dashed vertical fork-axis connector & endpoint delta bridge
  const connectorLines = useMemo(() => {
    const forkGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(forkX, 0, 0),
      new THREE.Vector3(forkX, 1, 0),
    ]);
    const forkMat = new THREE.LineDashedMaterial({ color: '#fbbf24', dashSize: 0.35, gapSize: 0.2 });
    const forkLine = new THREE.Line(forkGeo, forkMat);

    const bridgeGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(actualEnd.x, actualEnd.y, 0),
      new THREE.Vector3(hypoEnd.x, hypoEnd.y, 0),
    ]);
    const bridgeMat = new THREE.LineDashedMaterial({ color: '#34d399', dashSize: 0.28, gapSize: 0.18 });
    const bridgeLine = new THREE.Line(bridgeGeo, bridgeMat);

    return { forkLine, bridgeLine };
  }, [forkX, actualEnd, hypoEnd]);

  useEffect(() => {
    return () => {
      actualTube.dispose();
      hypoTube.dispose();
    };
  }, [actualTube, hypoTube]);

  useEffect(() => {
    return () => {
      Object.values(labels).forEach((t) => t.dispose());
    };
  }, [labels]);

  useEffect(() => {
    return () => {
      connectorLines.forkLine.geometry.dispose();
      (connectorLines.forkLine.material as THREE.Material).dispose();
      connectorLines.bridgeLine.geometry.dispose();
      (connectorLines.bridgeLine.material as THREE.Material).dispose();
    };
  }, [connectorLines]);

  useFrame((_, delta) => {
    explodeRef.current = THREE.MathUtils.lerp(explodeRef.current, targetExplode, Math.min(1, delta * 4.8));
    const e = explodeRef.current;

    const yHist = -2.4 * e;
    const yActual = 0.0;
    const yHypo = 2.6 * e;
    const yDist = 5.4 * e;
    const zSpread = 1.45 * e;

    if (groupRefs.history.current) {
      groupRefs.history.current.position.set(0, yHist, -zSpread);
    }
    if (groupRefs.actual.current) {
      groupRefs.actual.current.position.set(0, yActual, -zSpread * 0.35);
    }
    if (groupRefs.hypo.current) {
      groupRefs.hypo.current.position.set(0, yHypo, zSpread * 0.45);
    }
    if (groupRefs.dist.current) {
      groupRefs.dist.current.position.set(0, yDist, zSpread);
    }

    if (connectorLineRef.current) {
      const pos = connectorLineRef.current.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, forkX, yHist + 0.25, -zSpread);
      pos.setXYZ(1, forkX, yDist + 0.3, zSpread);
      pos.needsUpdate = true;
      connectorLineRef.current.computeLineDistances();
    }

    if (deltaBridgeRef.current) {
      const pos = deltaBridgeRef.current.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, actualEnd.x, actualEnd.y + yActual, -zSpread * 0.35);
      pos.setXYZ(1, hypoEnd.x, hypoEnd.y + yHypo, zSpread * 0.45);
      pos.needsUpdate = true;
      deltaBridgeRef.current.computeLineDistances();
    }
  });

  // 6 mini history node positions prior to fork point
  const historyNodes = [-9.2, -8.5, -7.8, -7.1, -6.4, forkX];

  return (
    <group position={[-0.6, -1.6, 0]}>
      {/* Base faint technical datum */}
      <gridHelper args={[26, 16, '#0e7490', '#0c2038']} position={[0, -3.2, 0]} />

      {/* Connecting dashed fork axis & delta bridge */}
      <primitive ref={connectorLineRef} object={connectorLines.forkLine} />
      <primitive ref={deltaBridgeRef} object={connectorLines.bridgeLine} />

      {/* LAYER 1: Original Match History Timeline */}
      <group ref={groupRefs.history}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1, 0, 0]}>
          <planeGeometry args={[20.5, 2.5]} />
          <meshBasicMaterial color="#1e293b" transparent opacity={0.42} side={2} depthWrite={false} />
        </mesh>
        {historyNodes.map((hx, idx) => (
          <mesh key={idx} position={[hx, 0.22, 0]}>
            <sphereGeometry args={[idx === historyNodes.length - 1 ? 0.38 : 0.2, 12, 12]} />
            <meshStandardMaterial
              color={idx === historyNodes.length - 1 ? '#fbbf24' : '#94a3b8'}
              emissive={idx === historyNodes.length - 1 ? '#f59e0b' : '#000000'}
              emissiveIntensity={idx === historyNodes.length - 1 ? 0.95 : 0}
            />
          </mesh>
        ))}
        <LayerBadge position={[-9.2, 0.9, 0]} texture={labels.history} />
      </group>

      {/* LAYER 2: Actual Delivery & Original Match Progression */}
      <group ref={groupRefs.actual}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0, 0]}>
          <planeGeometry args={[17, 2.1]} />
          <meshBasicMaterial color="#0891b2" transparent opacity={0.14} side={2} depthWrite={false} />
        </mesh>
        <mesh geometry={actualTube}>
          <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={0.8} roughness={0.28} />
        </mesh>
        <mesh position={actualEnd}>
          <octahedronGeometry args={[0.45, 0]} />
          <meshStandardMaterial color="#67e8f9" emissive="#06b6d4" emissiveIntensity={1.1} />
        </mesh>
        <LayerBadge position={[-8.8, 0.85, 0]} texture={labels.actual} />
      </group>

      {/* LAYER 3: Alternative Delivery & Hypothetical Progression */}
      <group ref={groupRefs.hypo}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0, 0]}>
          <planeGeometry args={[17, 2.1]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.16} side={2} depthWrite={false} />
        </mesh>
        <mesh geometry={hypoTube}>
          <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={0.95} roughness={0.26} />
        </mesh>
        <mesh position={hypoEnd}>
          <octahedronGeometry args={[0.5, 0]} />
          <meshStandardMaterial color="#6ee7b7" emissive="#10b981" emissiveIntensity={1.2} />
        </mesh>
        <LayerBadge position={[-8.8, 0.95, 0]} texture={labels.hypo} />
      </group>

      {/* LAYER 4: Real 1,000-Trial Monte Carlo Distribution Histogram Pillars */}
      <group ref={groupRefs.dist}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0, 0]}>
          <planeGeometry args={[17, 2.4]} />
          <meshBasicMaterial color="#059669" transparent opacity={0.12} side={2} depthWrite={false} />
        </mesh>
        {hist.map((bin, i) => {
          const x = -5.8 + (i / Math.max(1, hist.length - 1)) * 13.6;
          const h = Math.max(0.18, (bin.count / maxHistCount) * 2.5);
          const isMed =
            result.hypotheticalSummary.median >= bin.start && result.hypotheticalSummary.median <= bin.end;
          return (
            <mesh key={bin.range} position={[x, h / 2, 0]}>
              <boxGeometry args={[0.72, h, 0.72]} />
              <meshStandardMaterial
                color={isMed ? '#6ee7b7' : '#10b981'}
                emissive={isMed ? '#34d399' : '#047857'}
                emissiveIntensity={isMed ? 0.9 : 0.35}
                transparent
                opacity={0.82}
              />
            </mesh>
          );
        })}
        <LayerBadge position={[-8.8, 1.25, 0]} texture={labels.dist} />
      </group>

      {/* Explicit Fork Point Badge */}
      {forked && (
        <mesh position={[forkX, 0.3, 0]}>
          <ringGeometry args={[0.5, 0.75, 24]} />
          <meshBasicMaterial color="#fbbf24" side={2} />
        </mesh>
      )}
    </group>
  );
}

function ResettableCamera({
  controlsRef,
  resetTick,
}: {
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  resetTick: number;
}) {
  const { camera } = useThree();
  useEffect(() => {
    if (resetTick === 0) return;
    camera.position.set(2.5, 6.2, 18.5);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.2, 0);
      controlsRef.current.update();
    }
  }, [resetTick, camera, controlsRef]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={8}
      maxDistance={36}
    />
  );
}

export function ExplodedTimeline3D({ result }: { result: WhatIfResponse }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const [explodePct, setExplodePct] = useState(0);
  const [inView, setInView] = useState(true);
  const [tabActive, setTabActive] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true));
  const [resetTick, setResetTick] = useState(0);
  const [tier] = useState(() => detectGpuTier());

  // Smoothly auto-explode outward whenever a new simulation result arrives
  useEffect(() => {
    setExplodePct(0);
    const id = window.setTimeout(() => setExplodePct(82), 120);
    return () => window.clearTimeout(id);
  }, [result.reproducibility?.seed, result.scenarioLabel]);

  // Optional gentle ScrollTrigger coupling (disabled under reduced motion)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || tier === 'off') return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const st = ScrollTrigger.create({
        trigger: el,
        start: 'top 88%',
        end: 'bottom 20%',
        onEnter: () => setExplodePct((p) => (p < 50 ? 82 : p)),
      });
      return () => st.kill();
    });
    return () => mm.revert();
  }, [tier]);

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

  const isExploded = explodePct >= 40;
  const f = result.forkedBall;

  // Responsive 2D layered fallback for mobile, low-powered devices, no-WebGL, or reduced motion
  if (tier === 'off' || tier === 'low') {
    const layers = [
      {
        title: `Layer 4 — ${result.parameters.iterations.toLocaleString()} Monte Carlo Trials`,
        detail: `Hypothetical P10–P90 range: ${result.hypotheticalSummary.p10}–${result.hypotheticalSummary.p90}`,
        cls: 'border-emerald-400/40 bg-emerald-950/25 text-emerald-200',
      },
      {
        title: 'Layer 3 — Alternative Branch (Hypothetical)',
        detail: f
          ? `${f.hypotheticalEventType.toUpperCase()} (+${f.hypotheticalTotalRuns}) → Median ${result.hypotheticalSummary.median}`
          : `Hypothetical Median ${result.hypotheticalSummary.median}`,
        cls: 'border-teal-400/40 bg-teal-950/25 text-teal-200',
      },
      {
        title: 'Layer 2 — Actual Branch (Real Match)',
        detail: f
          ? `${f.actualEventType.toUpperCase()} (+${f.actualTotalRuns}) → Median ${result.baselineSummary.median}`
          : `Baseline Median ${result.baselineSummary.median}`,
        cls: 'border-cyan-400/40 bg-cyan-950/25 text-cyan-200',
      },
      {
        title: 'Layer 1 — Original History (Immutable)',
        detail: f
          ? `${f.replayedPriorBalls} prior stored ball(s) replayed to fork point ${f.scoreBefore.runs}/${f.scoreBefore.wickets}`
          : `${result.actualSnapshot.runs}/${result.actualSnapshot.wickets} (${result.actualSnapshot.overs} ov)`,
        cls: 'border-amber-400/35 bg-amber-950/20 text-amber-200',
      },
    ];

    return (
      <div className="broadcast-panel p-4 space-y-2.5 border border-emerald-400/25">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-300" />
          <h3 className="font-display text-sm font-bold text-white">Exploded Scenario Layers (2D View)</h3>
        </div>
        <p className="text-[11px] text-slate-400">
          Lightweight 2D layer stack (optimized for mobile / reduced-motion). Real match history stays untouched.
        </p>
        <div className="space-y-2">
          {layers.map((l) => (
            <div key={l.title} className={`rounded-xl border px-3.5 py-2.5 text-xs ${l.cls}`}>
              <div className="stat-mono font-bold text-[11px]">{l.title}</div>
              <div className="text-slate-200">{l.detail}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="broadcast-panel overflow-hidden border border-emerald-400/25 bg-[#030b18]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-300" />
          <div>
            <h3 className="font-display text-sm font-bold text-white">3D Exploded-View Scenario Explorer</h3>
            <p className="text-[10px] text-slate-400">
              Drag to orbit • Separate History, Actual, Alternative & 1,000-Trial Monte Carlo layers
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setExplodePct(isExploded ? 0 : 88)}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              isExploded
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
            }`}
          >
            {isExploded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {isExploded ? 'Reassemble' : 'Explode'}
          </button>

          <label className="flex items-center gap-2 text-[11px] text-emerald-200 stat-mono">
            <span>{explodePct}%</span>
            <input
              type="range"
              aria-label="Explode 3D timeline layers"
              min={0}
              max={100}
              value={explodePct}
              onChange={(e) => setExplodePct(Number(e.target.value))}
              className="w-24 sm:w-28 accent-emerald-400 cursor-pointer"
            />
          </label>

          <button
            type="button"
            aria-label="Reset 3D explorer camera"
            onClick={() => setResetTick((n) => n + 1)}
            className="inline-flex h-[40px] w-[40px] sm:h-[34px] sm:w-[34px] items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-emerald-400/40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="relative h-[380px] sm:h-[440px] w-full">
        <Canvas
          dpr={[1, 1.25]}
          frameloop={inView && tabActive ? 'always' : 'demand'}
          camera={{ position: [2.5, 6.2, 18.5], fov: 42, near: 0.5, far: 120 }}
        >
          <color attach="background" args={['#030b18']} />
          <ambientLight intensity={0.85} />
          <directionalLight position={[10, 14, 10]} intensity={1.15} />
          <ExplodedScenarioContent result={result} targetExplode={explodePct / 100} />
          <ResettableCamera controlsRef={controlsRef} resetTick={resetTick} />
        </Canvas>
        <p className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] stat-mono text-slate-300/80">
          Hypothetical 3D layers computed from real Monte Carlo output • persisted: false • drag to orbit & zoom
        </p>
      </div>
    </div>
  );
}

export default ExplodedTimeline3D;
