import { useEffect, useMemo } from 'react';
import { STADIUM } from './constants';
import { createLedRibbonTexture } from './textures';

export function BoundaryBoards({ accentColor = '#10b981' }: { accentColor?: string }) {
  const ribbonTexture = useMemo(() => createLedRibbonTexture(), []);

  useEffect(() => {
    return () => {
      ribbonTexture.dispose();
    };
  }, [ribbonTexture]);

  return (
    <group name="boundary-boards">
      {/* Continuous glowing LED perimeter advertising boards */}
      <mesh position={[0, 0.95, 0]} scale={[STADIUM.fieldRx + 1.2, 1, STADIUM.fieldRz + 1.2]}>
        <cylinderGeometry args={[1, 1, 1.35, 72, 1, true]} />
        <meshStandardMaterial
          map={ribbonTexture}
          emissiveMap={ribbonTexture}
          emissive="#ffffff"
          emissiveIntensity={0.65}
          roughness={0.35}
          metalness={0.2}
          side={2}
        />
      </mesh>

      {/* Upper neon trim ring reacting subtly to live boundaries/wickets */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 1.66, 0]} scale={[STADIUM.fieldRx + 1.2, STADIUM.fieldRz + 1.2, 1]}>
        <torusGeometry args={[1, 0.004, 6, 84]} />
        <meshBasicMaterial color={accentColor} />
      </mesh>
    </group>
  );
}
