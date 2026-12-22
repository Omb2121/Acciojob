import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { BallRecord } from '../../types';
import { STADIUM, getIllustrativeShotSpec } from './constants';

/**
 * Toggleable illustrative 3D Wagon Wheel showing recent innings shots
 * (color-coded: 6 emerald, 4 cyan, W rose, runs white, extras amber).
 * Clearly labeled as illustrative, NOT real Hawkeye ball tracking.
 */
export function WagonWheel3D({
  balls,
  visible,
  innings,
}: {
  balls: BallRecord[];
  visible: boolean;
  innings: number;
}) {
  const arcs = useMemo(() => {
    if (!visible) return [];
    const relevant = balls
      .filter((b) => b.innings === innings && b.eventType !== 'dot')
      .slice(0, 24);

    const start = new THREE.Vector3(0, 0.85, -STADIUM.pitchLength / 2 + 2.2);

    return relevant.map((b) => {
      const { angle, dist, apex, color } = getIllustrativeShotSpec(b.seq, b.eventType, b.batRuns);
      const end = new THREE.Vector3(
        Math.cos(angle) * Math.min(STADIUM.ropeRx, dist),
        b.eventType === 'six' ? 3.2 : 0.22,
        Math.sin(angle) * Math.min(STADIUM.ropeRz, dist * 0.92)
      );
      const mid = start.clone().lerp(end, 0.5);
      mid.y = Math.max(0.8, apex * 0.85);
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const radius = b.eventType === 'six' ? 0.16 : b.eventType === 'four' ? 0.13 : 0.08;
      const geometry = new THREE.TubeGeometry(curve, 20, radius, 6, false);
      return {
        seq: b.seq,
        color,
        end,
        opacity: b.eventType === 'four' || b.eventType === 'six' ? 0.72 : 0.35,
        geometry,
      };
    });
  }, [balls, visible, innings]);

  useEffect(() => {
    return () => {
      arcs.forEach((a) => a.geometry.dispose());
    };
  }, [arcs]);

  if (!visible || arcs.length === 0) return null;

  return (
    <group name="illustrative-wagon-wheel-3d">
      {arcs.map((a) => (
        <group key={a.seq}>
          <mesh geometry={a.geometry}>
            <meshBasicMaterial color={a.color} transparent opacity={a.opacity} depthWrite={false} />
          </mesh>
          <mesh position={a.end}>
            <sphereGeometry args={[0.38, 8, 8]} />
            <meshBasicMaterial color={a.color} transparent opacity={Math.min(1, a.opacity + 0.2)} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
