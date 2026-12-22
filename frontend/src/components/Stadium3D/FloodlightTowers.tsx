import { STADIUM } from './constants';

const TOWER_ANGLES = [0.48, 1.57, 2.66, 3.62, 4.71, 5.8];

export function FloodlightTowers({ lowQuality = false }: { lowQuality?: boolean }) {
  return (
    <group name="floodlight-towers">
      {/* Night-match balanced ambient + hemisphere sky/turf bounce */}
      <hemisphereLight args={['#7dd3fc', '#0d3b26', 0.55]} />
      <ambientLight intensity={0.42} color="#dbeafe" />

      {/* Main key directional floodlight casting soft stadium shadows */}
      <directionalLight
        position={[68, 92, 62]}
        intensity={1.55}
        color="#f8fafc"
        castShadow={!lowQuality}
        shadow-mapSize-width={lowQuality ? 512 : 1024}
        shadow-mapSize-height={lowQuality ? 512 : 1024}
        shadow-camera-left={-90}
        shadow-camera-right={90}
        shadow-camera-top={90}
        shadow-camera-bottom={-90}
        shadow-camera-near={15}
        shadow-camera-far={240}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-70, 74, -58]} intensity={0.72} color="#bae6fd" />

      {TOWER_ANGLES.map((ang, i) => {
        const x = Math.cos(ang) * STADIUM.towerRadiusX;
        const z = Math.sin(ang) * STADIUM.towerRadiusZ;
        const towerH = 62;
        const lookAngle = Math.atan2(-x, -z);

        return (
          <group key={i} position={[x, 0, z]} rotation={[0, lookAngle, 0]}>
            {/* Concrete pylon base */}
            <mesh position={[0, 2, 0]}>
              <cylinderGeometry args={[2.2, 2.8, 4, 8]} />
              <meshStandardMaterial color="#1e293b" roughness={0.85} />
            </mesh>

            {/* Tapered lattice-steel tower shaft */}
            <mesh position={[0, towerH / 2 + 2, 0]} castShadow>
              <cylinderGeometry args={[0.85, 1.75, towerH, 8]} />
              <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.35} />
            </mesh>

            {/* Elevated head frame & glowing LED floodlight bank */}
            <group position={[0, towerH + 1, 0.8]} rotation={[0.36, 0, 0]}>
              <mesh>
                <boxGeometry args={[14, 7.6, 1.1]} />
                <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.3} />
              </mesh>
              {/* Emissive LED array face */}
              <mesh position={[0, 0, 0.62]}>
                <planeGeometry args={[12.8, 6.4]} />
                <meshBasicMaterial color="#f0f9ff" />
              </mesh>
              {/* Subtle volumetric floodlight glow cone (pure additive transparent geometry) */}
              <mesh position={[0, 0, 14]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[15, 28, 16, 1, true]} />
                <meshBasicMaterial
                  color="#bae6fd"
                  transparent
                  opacity={0.045}
                  depthWrite={false}
                  side={2}
                />
              </mesh>
            </group>

            {/* Real localized fill point light (only on 4 main corners for performance) */}
            {!lowQuality && i % 2 === 0 && (
              <pointLight
                position={[0, towerH - 2, 4]}
                intensity={140}
                distance={155}
                decay={1.45}
                color="#e0f2fe"
              />
            )}
          </group>
        );
      })}
    </group>
  );
}
