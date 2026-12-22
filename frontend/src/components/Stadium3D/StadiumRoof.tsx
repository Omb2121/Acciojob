import { useMemo } from 'react';
import { STADIUM } from './constants';

export function StadiumRoof() {
  // 28 sweeping radial steel roof trusses + support columns
  const trussAngles = useMemo(
    () => Array.from({ length: 28 }, (_, i) => (i * Math.PI * 2) / 28),
    []
  );

  return (
    <group name="stadium-roof">
      {/* Cantilevered translucent stadium canopy ring */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, STADIUM.roofHeight, 0]}
        scale={[1, STADIUM.roofOuterRz / STADIUM.roofOuterRx, 1]}
        castShadow
      >
        <ringGeometry args={[STADIUM.roofInnerRx, STADIUM.roofOuterRx + 2, 72]} />
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.42}
          metalness={0.55}
          transparent
          opacity={0.88}
          side={2}
        />
      </mesh>

      {/* Inner illuminated canopy halo ring */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, STADIUM.roofHeight - 0.15, 0]}
        scale={[STADIUM.roofInnerRx, STADIUM.roofInnerRz, 1]}
      >
        <torusGeometry args={[1, 0.0045, 8, 84]} />
        <meshBasicMaterial color="#22d3ee" />
      </mesh>

      {/* Outer steel compression ring */}
      <mesh
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, STADIUM.roofHeight + 0.3, 0]}
        scale={[STADIUM.roofOuterRx + 1.5, STADIUM.roofOuterRz + 1.5, 1]}
      >
        <torusGeometry args={[1, 0.009, 8, 84]} />
        <meshStandardMaterial color="#334155" metalness={0.78} roughness={0.3} />
      </mesh>

      {/* Radial steel trusses & perimeter vertical columns */}
      {trussAngles.map((ang, i) => {
        const innerX = Math.cos(ang) * STADIUM.roofInnerRx;
        const innerZ = Math.sin(ang) * STADIUM.roofInnerRz;
        const outerX = Math.cos(ang) * (STADIUM.roofOuterRx + 1);
        const outerZ = Math.sin(ang) * (STADIUM.roofOuterRz + 1);
        const midX = (innerX + outerX) / 2;
        const midZ = (innerZ + outerZ) / 2;
        const len = Math.hypot(outerX - innerX, outerZ - innerZ);

        return (
          <group key={i}>
            {/* Roof cantilever truss beam */}
            <mesh
              position={[midX, STADIUM.roofHeight - 0.45, midZ]}
              rotation={[0, -ang, 0]}
            >
              <boxGeometry args={[len, 0.75, 0.65]} />
              <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.35} />
            </mesh>
            {/* Outer vertical steel column */}
            <mesh position={[outerX, STADIUM.roofHeight / 2, outerZ]}>
              <cylinderGeometry args={[0.55, 0.72, STADIUM.roofHeight, 8]} />
              <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.38} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
