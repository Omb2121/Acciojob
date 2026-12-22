import { useEffect, useMemo } from 'react';
import { STADIUM } from './constants';
import { createOutfieldTexture } from './textures';

export function CricketGround() {
  const turfTexture = useMemo(() => createOutfieldTexture(), []);

  useEffect(() => {
    return () => {
      turfTexture.dispose();
    };
  }, [turfTexture]);

  return (
    <group name="cricket-ground">
      {/* Outer night stadium ground apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]} receiveShadow>
        <circleGeometry args={[185, 64]} />
        <meshStandardMaterial color="#050b16" roughness={0.96} metalness={0.05} />
      </mesh>

      {/* Oval concrete perimeter walkway track */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} scale={[STADIUM.fieldRx + 3, STADIUM.fieldRz + 3, 1]} receiveShadow>
        <circleGeometry args={[1, 72]} />
        <meshStandardMaterial color="#1b2638" roughness={0.9} metalness={0.12} />
      </mesh>

      {/* Main lush oval grass outfield */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} scale={[STADIUM.fieldRx, STADIUM.fieldRz, 1]} receiveShadow>
        <circleGeometry args={[1, 72]} />
        <meshStandardMaterial
          map={turfTexture}
          roughness={0.86}
          metalness={0.04}
        />
      </mesh>

      {/* Crisp 30-yard fielding circle marking (white ring) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <ringGeometry args={[STADIUM.circleRx - 0.14, STADIUM.circleRx + 0.14, 64]} />
        <meshBasicMaterial color="#e8f5ee" transparent opacity={0.78} />
      </mesh>

      {/* Outer boundary rope (thick glowing white/emerald oval ring) */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.11, 0]} scale={[STADIUM.ropeRx, STADIUM.ropeRz, 1]}>
        <torusGeometry args={[1, 0.0045, 8, 96]} />
        <meshStandardMaterial color="#f1f5f9" emissive="#34d399" emissiveIntensity={0.28} roughness={0.4} />
      </mesh>

      {/* Outer concrete sight-ring wall base */}
      <mesh position={[0, 1.0, 0]} scale={[STADIUM.bowlInnerRx, 1, STADIUM.bowlInnerRz]}>
        <cylinderGeometry args={[1, 1, 2, 72, 1, true]} />
        <meshStandardMaterial color="#0b1526" roughness={0.8} metalness={0.2} side={2} />
      </mesh>
    </group>
  );
}
