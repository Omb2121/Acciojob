import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { BallRecord, MatchSummary } from '../../types';
import { paintScoreboardCanvas } from './textures';

export function StadiumScoreboard({
  match,
  latestBall,
  isReplay = false,
}: {
  match: MatchSummary;
  latestBall: BallRecord | null;
  isReplay?: boolean;
}) {
  const { canvas, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 330;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return { canvas: c, texture: t };
  }, []);

  useEffect(() => {
    paintScoreboardCanvas(canvas, match, latestBall, isReplay);
    texture.needsUpdate = true;
  }, [
    canvas,
    texture,
    match,
    match.lastSeq,
    match.activeInnings?.runs,
    match.activeInnings?.wickets,
    match.activeInnings?.overs,
    latestBall,
    isReplay,
  ]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <group name="stadium-scoreboard" position={[0, 38.5, -94]}>
      {/* Twin steel support pylons */}
      {[-12, 12].map((x, idx) => (
        <mesh key={idx} position={[x, -11, -1.5]}>
          <cylinderGeometry args={[0.85, 1.15, 22, 8]} />
          <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.35} />
        </mesh>
      ))}

      {/* Outer LED housing frame */}
      <mesh castShadow>
        <boxGeometry args={[36, 16, 2.2]} />
        <meshStandardMaterial color="#091322" metalness={0.72} roughness={0.32} />
      </mesh>

      {/* Neon teal frame bezel */}
      <mesh position={[0, 8.2, 0.9]}>
        <boxGeometry args={[36.4, 0.35, 0.4]} />
        <meshBasicMaterial color="#34d399" />
      </mesh>
      <mesh position={[0, -8.2, 0.9]}>
        <boxGeometry args={[36.4, 0.35, 0.4]} />
        <meshBasicMaterial color="#22d3ee" />
      </mesh>

      {/* Live CanvasTexture Screen facing the stadium */}
      <mesh position={[0, 0, 1.18]}>
        <planeGeometry args={[34.2, 14.6]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}
