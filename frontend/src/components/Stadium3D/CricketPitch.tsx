import { useEffect, useMemo } from 'react';
import { STADIUM } from './constants';
import { createPitchTexture } from './textures';

export function CricketPitch() {
  const pitchTexture = useMemo(() => createPitchTexture(), []);

  useEffect(() => {
    return () => {
      pitchTexture.dispose();
    };
  }, []);

  return (
    <group name="cricket-pitch">
      {/* Subtle slightly-lighter pitch apron square */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow>
        <planeGeometry args={[14, 24]} />
        <meshStandardMaterial color="#19663c" roughness={0.88} metalness={0.02} />
      </mesh>

      {/* 22-yard clay pitch strip with creases & footmarks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} receiveShadow>
        <planeGeometry args={[STADIUM.pitchWidth, STADIUM.pitchLength]} />
        <meshStandardMaterial map={pitchTexture} roughness={0.92} metalness={0.02} />
      </mesh>

      {/* Subtle sightscreen marks behind bowler/batter ends */}
      {[-STADIUM.ropeRz + 3.2, STADIUM.ropeRz - 3.2].map((zPos, i) => (
        <mesh key={i} position={[0, 2.2, zPos]} castShadow>
          <boxGeometry args={[14, 4.4, 0.5]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.65} metalness={0.1} />
        </mesh>
      ))}
    </group>
  );
}
