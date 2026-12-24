import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Layers } from 'lucide-react';
import type { WhatIfResponse } from '../../types';
import { hasWebGL } from '../../lib/gpuTier';

function ExplodedBranchGeometry({
  result,
  explode,
}: {
  result: WhatIfResponse;
  explode: number; // 0..1
}) {
  const { actualTube, hypoTube, forkPoint, actualEnd, hypoEnd } = useMemo(() => {
    const rows = result.overByOverComparison || [];
    const spreadY = 0.8 + explode * 3.8;
    const spreadZ = explode * 3.2;

    const maxScore = Math.max(
      result.actualSnapshot.target || 0,
      result.baselineSummary.p90,
      result.hypotheticalSummary.p90,
      100
    );

    const toY = (runs: number) => (runs / maxScore) * 5.2;

    const actualPts: THREE.Vector3[] = [];
    const hypoPts: THREE.Vector3[] = [];

    if (rows.length >= 2) {
      rows.forEach((r, idx) => {
        const x = -8 + (idx / (rows.length - 1)) * 16;
        actualPts.push(new THREE.Vector3(x, toY(r.actualP50) - spreadY * 0.28, -spreadZ));
        hypoPts.push(new THREE.Vector3(x, toY(r.hypoP50) + spreadY * 0.45, spreadZ));
      });
    } else {
      actualPts.push(new THREE.Vector3(-8, 1.2, -spreadZ), new THREE.Vector3(8, toY(result.baselineSummary.median), -spreadZ));
      hypoPts.push(new THREE.Vector3(-8, 1.2, spreadZ), new THREE.Vector3(8, toY(result.hypotheticalSummary.median) + spreadY * 0.35, spreadZ));
    }

    const aCurve = new THREE.CatmullRomCurve3(actualPts);
    const hCurve = new THREE.CatmullRomCurve3(hypoPts);
    return {
      actualTube: new THREE.TubeGeometry(aCurve, 44, 0.22, 8, false),
      hypoTube: new THREE.TubeGeometry(hCurve, 44, 0.24, 8, false),
      forkPoint: actualPts[0],
      actualEnd: actualPts[actualPts.length - 1],
      hypoEnd: hypoPts[hypoPts.length - 1],
    };
  }, [result, explode]);

  useEffect(() => {
    return () => {
      actualTube.dispose();
      hypoTube.dispose();
    };
  }, [actualTube, hypoTube]);

  const layerGap = explode * 3.2;

  return (
    <group position={[0, -1.6, 0]}>
      {/* Base technical datum grid */}
      <gridHelper args={[24, 16, '#0e7490', '#0f1f38']} position={[0, -0.4, 0]} />

      {/* Actual Branch Depth Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, -layerGap]}>
        <planeGeometry args={[18, 2.2]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.1} side={2} depthWrite={false} />
      </mesh>

      {/* Hypothetical Branch Depth Plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.25 + explode * 1.4, layerGap]}>
        <planeGeometry args={[18, 2.2]} />
        <meshBasicMaterial color="#34d399" transparent opacity={0.12} side={2} depthWrite={false} />
      </mesh>

      {/* Actual progression spline (cyan) */}
      <mesh geometry={actualTube}>
        <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={0.75} roughness={0.3} />
      </mesh>

      {/* Hypothetical progression spline (emerald) */}
      <mesh geometry={hypoTube}>
        <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={0.9} roughness={0.3} />
      </mesh>

      {/* Fork node sphere (amber) */}
      <mesh position={[forkPoint.x, forkPoint.y + explode * 0.4, 0]}>
        <sphereGeometry args={[0.48, 16, 16]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.95} />
      </mesh>

      {/* Actual end marker */}
      <mesh position={actualEnd}>
        <octahedronGeometry args={[0.52, 0]} />
        <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={1.1} />
      </mesh>

      {/* Hypothetical end marker */}
      <mesh position={hypoEnd}>
        <octahedronGeometry args={[0.58, 0]} />
        <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.2} />
      </mesh>
    </group>
  );
}

export function ExplodedTimeline3D({ result }: { result: WhatIfResponse }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [explode, setExplode] = useState(65);
  const [inView, setInView] = useState(true);
  const [webglOk] = useState(() => hasWebGL());

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver((e) => setInView(e[0]?.isIntersecting ?? true), { threshold: 0.05 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  if (!webglOk) return null;

  return (
    <div ref={containerRef} className="broadcast-panel overflow-hidden border border-emerald-400/25 bg-[#030b18]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-300" />
          <div>
            <h3 className="font-display text-sm font-bold text-white">3D Exploded Branching Timeline</h3>
            <p className="text-[10px] text-slate-400">
              Separate Actual (cyan) vs Hypothetical (emerald) progression splines in 3D space
            </p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-[11px] text-emerald-200 stat-mono">
          <span>Explode {explode}%</span>
          <input
            type="range"
            min={0}
            max={100}
            value={explode}
            onChange={(e) => setExplode(Number(e.target.value))}
            className="w-24 sm:w-32 accent-emerald-400 cursor-pointer"
          />
        </label>
      </div>

      <div className="relative h-[300px] sm:h-[360px] w-full">
        <Canvas
          dpr={[1, 1.5]}
          frameloop={inView ? 'always' : 'demand'}
          camera={{ position: [0, 7.5, 16.5], fov: 44, near: 0.5, far: 120 }}
        >
          <color attach="background" args={['#030b18']} />
          <ambientLight intensity={0.7} />
          <directionalLight position={[10, 14, 10]} intensity={1.2} />
          <ExplodedBranchGeometry result={result} explode={explode / 100} />
          <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={7} maxDistance={32} />
        </Canvas>
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex items-center justify-center gap-4 text-[10px] stat-mono">
          <span className="text-amber-300">● Fork Point</span>
          <span className="text-cyan-300">◆ Actual ({result.baselineSummary.median})</span>
          <span className="text-emerald-300">◆ Hypothetical ({result.hypotheticalSummary.median})</span>
        </div>
      </div>
    </div>
  );
}

export default ExplodedTimeline3D;
