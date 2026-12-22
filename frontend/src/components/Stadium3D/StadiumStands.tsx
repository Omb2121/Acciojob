import { STADIUM } from './constants';

export function StadiumStands() {
  const tiers = [
    { name: 'lower-tier', innerRx: 75, innerRz: 67, outerRx: 87, outerRz: 79, yBottom: 1.5, height: 10.5, color: '#11223d' },
    { name: 'middle-tier', innerRx: 84, innerRz: 76, outerRx: 97, outerRz: 89, yBottom: 12.2, height: 9.8, color: '#0d1b33' },
    { name: 'upper-tier', innerRx: 92, innerRz: 84, outerRx: 107, outerRz: 99, yBottom: 22.0, height: 9.2, color: '#0b1629' },
  ];

  // Structural entry tunnels / vomitories evenly around lower bowl
  const tunnelAngles = [0.65, 1.35, 2.15, 2.85, 3.85, 4.55, 5.25, 5.85];

  return (
    <group name="stadium-stands">
      {tiers.map((t) => (
        <group key={t.name}>
          {/* Stepped concrete seating bowl skirt (inner slope) */}
          <mesh
            position={[0, t.yBottom + t.height / 2, 0]}
            scale={[(t.innerRx + t.outerRx) / 2, 1, (t.innerRz + t.outerRz) / 2]}
            receiveShadow
          >
            <cylinderGeometry
              args={[
                (t.outerRx / ((t.innerRx + t.outerRx) / 2)),
                (t.innerRx / ((t.innerRx + t.outerRx) / 2)),
                t.height,
                64,
                1,
                true,
              ]}
            />
            <meshStandardMaterial color={t.color} roughness={0.85} metalness={0.18} side={2} />
          </mesh>

          {/* Outer concrete facade wall */}
          <mesh
            position={[0, t.yBottom + t.height / 2, 0]}
            scale={[t.outerRx + 0.5, 1, t.outerRz + 0.5]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[1, 1, t.height + 0.4, 64, 1, true]} />
            <meshStandardMaterial color="#0b1526" roughness={0.75} metalness={0.28} side={2} />
          </mesh>

          {/* Glass & steel fascia tier railing */}
          <mesh
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, t.yBottom + 0.3, 0]}
            scale={[t.innerRx - 0.1, t.innerRz - 0.1, 1]}
          >
            <torusGeometry args={[1, 0.006, 6, 72]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0ea5e9"
              emissiveIntensity={0.35}
              metalness={0.65}
              roughness={0.25}
            />
          </mesh>

          {/* Subtle LED tier divider ribbon */}
          <mesh
            position={[0, t.yBottom, 0]}
            scale={[t.innerRx, 1, t.innerRz]}
          >
            <cylinderGeometry args={[1, 1, 0.75, 64, 1, true]} />
            <meshStandardMaterial color="#06182c" emissive="#10b981" emissiveIntensity={0.28} side={2} />
          </mesh>
        </group>
      ))}

      {/* Concrete outer stadium drum plinth */}
      <mesh position={[0, 16, 0]} scale={[STADIUM.roofOuterRx + 0.2, 1, STADIUM.roofOuterRz + 0.2]}>
        <cylinderGeometry args={[1, 0.96, 32, 48, 1, true]} />
        <meshStandardMaterial color="#07101f" roughness={0.8} metalness={0.22} side={2} />
      </mesh>

      {/* Entry tunnels / vomitories */}
      {tunnelAngles.map((ang, i) => {
        const x = Math.cos(ang) * (STADIUM.bowlInnerRx + 4);
        const z = Math.sin(ang) * (STADIUM.bowlInnerRz + 4);
        return (
          <group key={i} position={[x, 3.6, z]} rotation={[0, -ang + Math.PI / 2, 0]}>
            <mesh>
              <boxGeometry args={[6.4, 4.2, 2.2]} />
              <meshStandardMaterial color="#02050c" roughness={0.95} />
            </mesh>
            <mesh position={[0, 2.3, 0]}>
              <boxGeometry args={[7.2, 0.45, 2.6]} />
              <meshStandardMaterial color="#1e3a5f" metalness={0.4} roughness={0.5} />
            </mesh>
          </group>
        );
      })}

      {/* Iconic Pavilion & Dressing-Room Complex (North End, z = -76) */}
      <group position={[0, 0, -82]} name="pavilion-complex">
        {/* Dressing-room lower terrace */}
        <mesh position={[0, 5.5, 4]} castShadow receiveShadow>
          <boxGeometry args={[38, 11, 12]} />
          <meshStandardMaterial color="#0f1f38" roughness={0.55} metalness={0.35} />
        </mesh>
        {/* Players balcony glass rail */}
        <mesh position={[0, 11.4, 9.6]}>
          <boxGeometry args={[36, 1.3, 0.25]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.45} roughness={0.15} metalness={0.8} />
        </mesh>
        {/* Members & VIP glass lounge */}
        <mesh position={[0, 15.8, 2]} castShadow>
          <boxGeometry args={[34, 6.2, 10]} />
          <meshStandardMaterial color="#142d4f" emissive="#0ea5e9" emissiveIntensity={0.22} roughness={0.18} metalness={0.85} />
        </mesh>
        {/* Commentary & Broadcast Media Box */}
        <mesh position={[0, 22.2, 0]} castShadow>
          <boxGeometry args={[26, 4.4, 8]} />
          <meshStandardMaterial color="#0e2a3b" emissive="#10b981" emissiveIntensity={0.3} roughness={0.16} metalness={0.85} />
        </mesh>
        {/* Pavilion roof visor */}
        <mesh position={[0, 25.4, 1.5]} castShadow>
          <boxGeometry args={[32, 0.9, 13]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Glowing neon pavilion trim */}
        <mesh position={[0, 25.85, 7.9]}>
          <boxGeometry args={[31, 0.25, 0.2]} />
          <meshBasicMaterial color="#34d399" />
        </mesh>
      </group>
    </group>
  );
}
