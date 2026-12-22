import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { BallRecord } from '../../types';
import { seededHash } from './constants';

const PARTICLE_COUNT = 72;

/**
 * Lightweight event-driven firework / flash celebration for live FOUR, SIX, and WICKET deliveries.
 * Strictly suppressed during historical replay or on idle balls.
 */
export function CelebrationFX3D({
  ball,
  suppress = false,
}: {
  ball: BallRecord | null;
  suppress?: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const flashLightRef = useRef<THREE.PointLight | null>(null);
  const timerRef = useRef(10);
  const lastSeqRef = useRef<number | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const isCelebration =
    Boolean(ball) &&
    !suppress &&
    (ball?.eventType === 'four' || ball?.eventType === 'six' || ball?.eventType === 'wicket');

  const colorHex =
    ball?.eventType === 'six' ? '#34d399' : ball?.eventType === 'four' ? '#22d3ee' : '#fb7185';

  const vectors = useMemo(() => {
    const seqSeed = ball?.seq ?? 1;
    return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const ang = seededHash(seqSeed * 13 + i) * Math.PI * 2;
      const spread = 8 + seededHash(seqSeed * 7 + i * 3) * 34;
      const speedY = 14 + seededHash(seqSeed * 19 + i * 5) * 24;
      const originX = (seededHash(seqSeed + i % 3) - 0.5) * 60;
      const originZ = -35 + (seededHash(seqSeed * 2 + i % 3) - 0.5) * 35;
      return {
        ox: originX,
        oy: 28,
        oz: originZ,
        vx: Math.cos(ang) * spread,
        vy: speedY,
        vz: Math.sin(ang) * spread,
        scale: 0.45 + seededHash(i * 11) * 0.55,
      };
    });
  }, [ball?.seq]);

  useEffect(() => {
    if (!ball) return;
    if (lastSeqRef.current === null) {
      // Do not burst on very first mount with an already-existing historical ball
      lastSeqRef.current = ball.seq;
      return;
    }
    if (lastSeqRef.current !== ball.seq) {
      lastSeqRef.current = ball.seq;
      if (isCelebration) {
        timerRef.current = 0;
      }
    }
  }, [ball, isCelebration]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    if (timerRef.current > 2.2) {
      if (mesh.visible) mesh.visible = false;
      if (flashLightRef.current) flashLightRef.current.intensity = 0;
      return;
    }

    timerRef.current += delta;
    const t = timerRef.current;
    const fade = Math.max(0, 1 - t / 2.2);
    mesh.visible = true;

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const v = vectors[i];
      const y = Math.max(2, v.oy + v.vy * t - 11.5 * t * t);
      dummy.position.set(v.ox + v.vx * t * 0.55, y, v.oz + v.vz * t * 0.55);
      const s = v.scale * fade * 1.15;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    if (flashLightRef.current) {
      flashLightRef.current.intensity = Math.max(0, (1 - t / 0.85) * 420);
    }
  });

  return (
    <group name="celebration-fx-3d">
      <pointLight
        ref={flashLightRef}
        position={[0, 44, 0]}
        intensity={0}
        distance={210}
        decay={1.2}
        color={colorHex}
      />
      <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]} visible={false}>
        <octahedronGeometry args={[0.75, 0]} />
        <meshBasicMaterial color={colorHex} transparent opacity={0.95} />
      </instancedMesh>
    </group>
  );
}
