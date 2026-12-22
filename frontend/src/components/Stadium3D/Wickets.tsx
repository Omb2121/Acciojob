import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STADIUM } from './constants';

function WicketSet({
  z,
  rattled = false,
}: {
  z: number;
  rattled?: boolean;
}) {
  const bailLeftRef = useRef<THREE.Mesh | null>(null);
  const bailRightRef = useRef<THREE.Mesh | null>(null);
  const stumpMidRef = useRef<THREE.Mesh | null>(null);
  const clockRef = useRef(0);

  useFrame((_, delta) => {
    if (!rattled) {
      clockRef.current = 0;
      if (bailLeftRef.current) {
        bailLeftRef.current.position.set(-0.06, 0.72, 0);
        bailLeftRef.current.rotation.set(0, 0, Math.PI / 2);
      }
      if (bailRightRef.current) {
        bailRightRef.current.position.set(0.06, 0.72, 0);
        bailRightRef.current.rotation.set(0, 0, Math.PI / 2);
      }
      if (stumpMidRef.current) {
        stumpMidRef.current.rotation.x = 0;
      }
      return;
    }

    clockRef.current = Math.min(1.1, clockRef.current + delta);
    const t = clockRef.current;
    if (bailLeftRef.current) {
      bailLeftRef.current.position.set(-0.06 - t * 0.9, 0.72 + Math.sin(t * Math.PI) * 0.95, -t * 1.1);
      bailLeftRef.current.rotation.set(t * 7, t * 5, Math.PI / 2 + t * 6);
    }
    if (bailRightRef.current) {
      bailRightRef.current.position.set(0.06 + t * 0.95, 0.72 + Math.sin(t * Math.PI) * 1.05, -t * 0.9);
      bailRightRef.current.rotation.set(-t * 6, t * 4, Math.PI / 2 - t * 7);
    }
    if (stumpMidRef.current) {
      stumpMidRef.current.rotation.x = -Math.min(0.28, t * 0.9);
    }
  });

  const stumpPositions = [-0.114, 0, 0.114];

  return (
    <group position={[0, 0.03, z]}>
      {stumpPositions.map((x, idx) => (
        <mesh
          key={idx}
          ref={idx === 1 ? stumpMidRef : undefined}
          position={[x, 0.355, 0]}
          castShadow
        >
          <cylinderGeometry args={[0.02, 0.02, 0.71, 10]} />
          <meshStandardMaterial color="#e8cfa2" roughness={0.55} />
        </mesh>
      ))}
      {/* Glowing zing-style bails */}
      <mesh ref={bailLeftRef} position={[-0.06, 0.72, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 0.11, 8]} />
        <meshStandardMaterial
          color={rattled ? '#fb7185' : '#f3dfba'}
          emissive={rattled ? '#f43f5e' : '#000000'}
          emissiveIntensity={rattled ? 2.2 : 0}
          roughness={0.4}
        />
      </mesh>
      <mesh ref={bailRightRef} position={[0.06, 0.72, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 0.11, 8]} />
        <meshStandardMaterial
          color={rattled ? '#fb7185' : '#f3dfba'}
          emissive={rattled ? '#f43f5e' : '#000000'}
          emissiveIntensity={rattled ? 2.2 : 0}
          roughness={0.4}
        />
      </mesh>
    </group>
  );
}

export function Wickets({ wicketActive = false }: { wicketActive?: boolean }) {
  const half = STADIUM.pitchLength / 2 - 1.22; // bowling creases
  return (
    <group name="wickets">
      <WicketSet z={-half} rattled={wicketActive} />
      <WicketSet z={half} rattled={false} />
    </group>
  );
}
