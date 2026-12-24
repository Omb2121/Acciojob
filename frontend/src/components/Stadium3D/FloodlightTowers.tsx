import { LIGHTING_THEMES, STADIUM, type LightingTheme } from './constants';

// 6 floodlight towers placed diagonally so ZERO pylons block the Overview/Broadcast/Pavilion/Jumbotron sightlines
const TOWER_ANGLES = [0.42, 1.08, 2.06, 2.72, 3.66, 5.76];

export function FloodlightTowers({
  lowQuality = false,
  theme = LIGHTING_THEMES.night,
}: {
  lowQuality?: boolean;
  theme?: LightingTheme;
}) {
  return (
    <group name="floodlight-towers">
      {/* Dynamic balanced ambient + hemisphere sky/turf bounce */}
      <hemisphereLight args={[theme.hemiSky, theme.hemiGround, theme.hemiIntensity]} />
      <ambientLight intensity={theme.ambientIntensity} color={theme.ambientColor} />

      {/* Main key directional floodlight / sun casting soft stadium shadows */}
      <directionalLight
        position={[68, 92, 62]}
        intensity={theme.keyIntensity}
        color={theme.keyColor}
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
      <directionalLight position={[-70, 74, -58]} intensity={theme.fillIntensity} color={theme.fillColor} />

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
                <meshBasicMaterial color={theme.towerGlow > 0 ? '#f0f9ff' : '#cbd5e1'} />
              </mesh>
              {/* Subtle volumetric floodlight glow cone (pure additive transparent geometry) */}
              {theme.coneOpacity > 0 && (
                <mesh position={[0, 0, 14]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[15, 28, 16, 1, true]} />
                  <meshBasicMaterial
                    color="#bae6fd"
                    transparent
                    opacity={theme.coneOpacity}
                    depthWrite={false}
                    side={2}
                  />
                </mesh>
              )}
            </group>

            {/* Real localized fill point light (only on 3 corners for performance) */}
            {!lowQuality && theme.towerGlow > 0 && i % 2 === 0 && (
              <pointLight
                position={[0, towerH - 2, 4]}
                intensity={theme.towerGlow}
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
