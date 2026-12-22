import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { seededHash } from './constants';

const SEAT_COLORS = [
  new THREE.Color('#0f766e'), // deep teal
  new THREE.Color('#10b981'), // emerald
  new THREE.Color('#1e3a8a'), // royal navy
  new THREE.Color('#0284c7'), // stadium blue
  new THREE.Color('#334155'), // slate section
];

const CROWD_COLORS = [
  new THREE.Color('#38bdf8'), // India/blue shirt
  new THREE.Color('#f59e0b'), // Australia/gold shirt
  new THREE.Color('#34d399'), // emerald fan jersey
  new THREE.Color('#f8fafc'), // white tee
  new THREE.Color('#fb7185'), // coral/red accent
  new THREE.Color('#cbd5e1'), // light neutral
];

/**
 * Efficient single-draw-call InstancedMesh spectator seats + animated-free crowd clusters.
 */
export function CrowdInstances({ compact = false }: { compact?: boolean }) {
  const seatMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const crowdMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const { seats, spectators } = useMemo(() => {
    const seatList: Array<{ x: number; y: number; z: number; rotY: number; color: THREE.Color }> = [];
    const specList: Array<{ x: number; y: number; z: number; color: THREE.Color; scaleY: number }> = [];

    const tiers = [
      { innerRx: 75.8, innerRz: 67.8, dr: 1.85, yStart: 2.2, dy: 1.65, rows: compact ? 4 : 6, stepAngle: compact ? 0.085 : 0.062 },
      { innerRx: 84.8, innerRz: 76.8, dr: 1.9, yStart: 12.9, dy: 1.55, rows: compact ? 4 : 5, stepAngle: compact ? 0.09 : 0.065 },
      { innerRx: 92.8, innerRz: 84.8, dr: 2.0, yStart: 22.8, dy: 1.45, rows: compact ? 3 : 5, stepAngle: compact ? 0.095 : 0.07 },
    ];

    let seed = 1;
    for (const tier of tiers) {
      for (let r = 0; r < tier.rows; r += 1) {
        const rx = tier.innerRx + r * tier.dr;
        const rz = tier.innerRz + r * tier.dr;
        const y = tier.yStart + r * tier.dy;
        for (let ang = 0; ang < Math.PI * 2; ang += tier.stepAngle) {
          seed += 1;
          // Leave clean gap behind pavilion glass boxes at north end
          if (Math.sin(ang) < -0.92 && Math.abs(Math.cos(ang)) < 0.32) continue;

          const x = Math.cos(ang) * rx;
          const z = Math.sin(ang) * rz;
          const rotY = -ang + Math.PI / 2;
          const sectionIdx = Math.floor(((ang / (Math.PI * 2)) * 10) % SEAT_COLORS.length);

          seatList.push({ x, y, z, rotY, color: SEAT_COLORS[sectionIdx] });

          // Populate ~72% of seats with realistic multi-colored spectators
          const occ = seededHash(seed);
          if (occ > 0.28) {
            const cIdx = Math.floor(seededHash(seed + 13) * CROWD_COLORS.length);
            specList.push({
              x,
              y: y + 0.62,
              z,
              color: CROWD_COLORS[cIdx],
              scaleY: 0.85 + seededHash(seed + 29) * 0.35,
            });
          }
        }
      }
    }

    return { seats: seatList, spectators: specList };
  }, [compact]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (seatMeshRef.current) {
      seats.forEach((s, i) => {
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        seatMeshRef.current!.setMatrixAt(i, dummy.matrix);
        seatMeshRef.current!.setColorAt(i, s.color);
      });
      seatMeshRef.current.instanceMatrix.needsUpdate = true;
      if (seatMeshRef.current.instanceColor) seatMeshRef.current.instanceColor.needsUpdate = true;
    }

    if (crowdMeshRef.current) {
      spectators.forEach((sp, i) => {
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, sp.scaleY, 1);
        dummy.updateMatrix();
        crowdMeshRef.current!.setMatrixAt(i, dummy.matrix);
        crowdMeshRef.current!.setColorAt(i, sp.color);
      });
      crowdMeshRef.current.instanceMatrix.needsUpdate = true;
      if (crowdMeshRef.current.instanceColor) crowdMeshRef.current.instanceColor.needsUpdate = true;
    }
  }, [seats, spectators]);

  return (
    <group name="crowd-instances">
      {/* Instanced stadium seats */}
      <instancedMesh ref={seatMeshRef} args={[undefined, undefined, seats.length]}>
        <boxGeometry args={[1.45, 0.52, 0.9]} />
        <meshStandardMaterial roughness={0.72} metalness={0.1} />
      </instancedMesh>

      {/* Instanced spectator silhouettes */}
      <instancedMesh ref={crowdMeshRef} args={[undefined, undefined, spectators.length]}>
        <capsuleGeometry args={[0.38, 0.65, 4, 6]} />
        <meshStandardMaterial roughness={0.85} metalness={0.05} />
      </instancedMesh>
    </group>
  );
}
