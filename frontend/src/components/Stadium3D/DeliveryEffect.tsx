import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BallRecord } from '../../types';
import { STADIUM } from './constants';

/**
 * Clearly labeled ILLUSTRATIVE 3D shot-direction arc & boundary impact ring
 * seeded deterministically from real ball `seq` and `eventType` (NOT real Hawkeye tracking).
 */
export function DeliveryEffect({
  ball,
  suppressBurst = false,
}: {
  ball: BallRecord | null;
  suppressBurst?: boolean;
}) {
  const ballMeshRef = useRef<THREE.Mesh | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const progressRef = useRef(0);
  const lastSeqRef = useRef<number | null>(null);

  const spec = useMemo(() => {
    if (!ball) return null;
    const angle = ((ball.seq * 137.508) % 320 + 20) * (Math.PI / 180);
    let dist = 16;
    let apex = 2.8;
    let color = '#94a3b8';

    switch (ball.eventType) {
      case 'six':
        dist = 66;
        apex = 24;
        color = '#34d399';
        break;
      case 'four':
        dist = 60;
        apex = 3.6;
        color = '#22d3ee';
        break;
      case 'wicket':
        dist = 1;
        apex = 1.6;
        color = '#fb7185';
        break;
      case 'wide':
      case 'noball':
        dist = 18;
        apex = 2.4;
        color = '#fbbf24';
        break;
      case 'run':
        dist = ball.batRuns >= 2 ? 38 : 22;
        apex = ball.batRuns >= 2 ? 4.8 : 2.5;
        color = '#e2e8f0';
        break;
      default:
        dist = 10;
        apex = 1.2;
        color = '#64748b';
    }

    const start = new THREE.Vector3(0, 0.9, -STADIUM.pitchLength / 2 + 2.2);
    const end = new THREE.Vector3(
      Math.cos(angle) * Math.min(STADIUM.ropeRx, dist),
      ball.eventType === 'six' ? 3.5 : 0.25,
      Math.sin(angle) * Math.min(STADIUM.ropeRz, dist * 0.92)
    );
    const mid = start.clone().lerp(end, 0.48);
    mid.y = apex;

    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const tubeGeo = new THREE.TubeGeometry(curve, 28, ball.eventType === 'six' ? 0.22 : 0.16, 8, false);

    return { curve, end, color, tubeGeo, isBig: ball.eventType === 'four' || ball.eventType === 'six' || ball.eventType === 'wicket' };
  }, [ball]);

  useEffect(() => {
    return () => {
      spec?.tubeGeo.dispose();
    };
  }, [spec]);

  useFrame((_, delta) => {
    if (!ball || !spec) return;
    if (lastSeqRef.current !== ball.seq) {
      lastSeqRef.current = ball.seq;
      progressRef.current = suppressBurst ? 1 : 0;
    }

    if (progressRef.current < 1) {
      progressRef.current = Math.min(1, progressRef.current + delta * 1.15);
    }

    const p = progressRef.current;
    if (ballMeshRef.current) {
      const pos = spec.curve.getPointAt(Math.min(1, p));
      ballMeshRef.current.position.copy(pos);
      ballMeshRef.current.visible = p < 0.99 || !suppressBurst;
    }

    if (ringRef.current) {
      if (spec.isBig && !suppressBurst && p > 0.55) {
        const rp = (p - 0.55) / 0.45;
        const s = 1 + rp * (ball.eventType === 'six' ? 14 : 9);
        ringRef.current.scale.set(s, s, 1);
        ringRef.current.position.set(spec.end.x, 0.16, spec.end.z);
        (ringRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - rp) * 0.85;
        ringRef.current.visible = true;
      } else {
        ringRef.current.visible = false;
      }
    }
  });

  if (!ball || !spec) return null;

  return (
    <group name="illustrative-delivery-effect">
      {/* Glowing 3D shot-direction tube arc trail */}
      <mesh geometry={spec.tubeGeo}>
        <meshBasicMaterial color={spec.color} transparent opacity={0.82} />
      </mesh>

      {/* Travelling cricket ball marker */}
      <mesh ref={ballMeshRef}>
        <sphereGeometry args={[ball.eventType === 'six' ? 0.55 : 0.42, 12, 12]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive={spec.color}
          emissiveIntensity={1.6}
          roughness={0.25}
        />
      </mesh>

      {/* Expanding boundary / wicket impact ring */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.7, 1.05, 32]} />
        <meshBasicMaterial color={spec.color} transparent opacity={0.8} depthWrite={false} />
      </mesh>
    </group>
  );
}
