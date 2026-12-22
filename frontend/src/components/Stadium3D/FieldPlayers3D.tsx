import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STADIUM } from './constants';

export type FieldPhase = 'powerplay' | 'middle' | 'death';

export interface SelectedPlayer3D {
  id: string;
  role: 'Striker' | 'Non-Striker' | 'Bowler' | 'Keeper' | 'Fielder' | 'Umpire';
  name: string;
  positionLabel: string;
}

interface PlayerLayoutItem extends SelectedPlayer3D {
  target: [number, number, number];
  jersey: string;
  hasBat?: boolean;
  hasHelmet?: boolean;
}

function getFielderSpots(phase: FieldPhase): Array<{ id: string; label: string; pos: [number, number, number] }> {
  if (phase === 'powerplay') {
    return [
      { id: 'f1', label: 'First Slip', pos: [4.5, 0, -14.5] },
      { id: 'f2', label: 'Backward Point', pos: [21, 0, -9] },
      { id: 'f3', label: 'Cover', pos: [23, 0, 5] },
      { id: 'f4', label: 'Mid-Off', pos: [12, 0, 21] },
      { id: 'f5', label: 'Mid-On', pos: [-12, 0, 21] },
      { id: 'f6', label: 'Mid-Wicket', pos: [-24, 0, 6] },
      { id: 'f7', label: 'Square Leg', pos: [-22, 0, -7] },
      { id: 'f8', label: 'Fine Leg', pos: [-16, 0, -34] },
      { id: 'f9', label: 'Third Man', pos: [24, 0, -40] },
    ];
  }
  if (phase === 'death') {
    return [
      { id: 'f1', label: 'Deep Third', pos: [30, 0, -48] },
      { id: 'f2', label: 'Deep Point', pos: [52, 0, -10] },
      { id: 'f3', label: 'Deep Cover', pos: [54, 0, 14] },
      { id: 'f4', label: 'Long-Off', pos: [26, 0, 50] },
      { id: 'f5', label: 'Long-On', pos: [-24, 0, 51] },
      { id: 'f6', label: 'Deep Mid-Wicket', pos: [-54, 0, 16] },
      { id: 'f7', label: 'Deep Square Leg', pos: [-52, 0, -12] },
      { id: 'f8', label: 'Short Fine', pos: [-18, 0, -24] },
      { id: 'f9', label: 'Short Extra Cover', pos: [19, 0, 10] },
    ];
  }
  return [
    { id: 'f1', label: 'Slip / Gully', pos: [7, 0, -16] },
    { id: 'f2', label: 'Deep Point', pos: [48, 0, -6] },
    { id: 'f3', label: 'Extra Cover', pos: [24, 0, 10] },
    { id: 'f4', label: 'Long-Off', pos: [22, 0, 46] },
    { id: 'f5', label: 'Long-On', pos: [-22, 0, 47] },
    { id: 'f6', label: 'Deep Mid-Wicket', pos: [-50, 0, 12] },
    { id: 'f7', label: 'Square Leg', pos: [-26, 0, -8] },
    { id: 'f8', label: 'Deep Fine Leg', pos: [-24, 0, -46] },
    { id: 'f9', label: 'Short Third', pos: [20, 0, -22] },
  ];
}

function PlayerFigure({
  item,
  isSelected,
  onSelect,
}: {
  item: PlayerLayoutItem;
  isSelected: boolean;
  onSelect: (p: SelectedPlayer3D) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const targetVec = useMemo(() => new THREE.Vector3(...item.target), [item.target]);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const speed = Math.min(1, delta * 3.2);
    g.position.lerp(targetVec, speed);
  });

  return (
    <group
      ref={groupRef}
      position={item.target}
      onClick={(e) => {
        e.stopPropagation();
        onSelect({ id: item.id, role: item.role, name: item.name, positionLabel: item.positionLabel });
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Subtle selection ring */}
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
          <ringGeometry args={[0.9, 1.35, 24]} />
          <meshBasicMaterial color="#2dd4bf" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      )}

      {/* Ground contact shadow disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <circleGeometry args={[0.68, 12]} />
        <meshBasicMaterial color="#020617" transparent opacity={0.4} depthWrite={false} />
      </mesh>

      {/* Legs / trousers */}
      <mesh position={[0, 0.52, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.28, 0.95, 8]} />
        <meshStandardMaterial color={item.role === 'Umpire' ? '#1e293b' : '#f1f5f9'} roughness={0.78} />
      </mesh>

      {/* Torso / team jersey */}
      <mesh position={[0, 1.28, 0]} castShadow>
        <capsuleGeometry args={[0.3, 0.55, 5, 8]} />
        <meshStandardMaterial
          color={item.jersey}
          emissive={isSelected ? item.jersey : '#000000'}
          emissiveIntensity={isSelected ? 0.45 : 0}
          roughness={0.55}
        />
      </mesh>

      {/* Head / helmet */}
      <mesh position={[0, 1.98, 0]} castShadow>
        <sphereGeometry args={[0.26, 10, 10]} />
        <meshStandardMaterial
          color={item.hasHelmet ? '#0f172a' : '#f5d0a9'}
          roughness={item.hasHelmet ? 0.28 : 0.72}
          metalness={item.hasHelmet ? 0.45 : 0}
        />
      </mesh>

      {/* Willow bat for batters */}
      {item.hasBat && (
        <mesh position={[0.42, 0.85, 0.16]} rotation={[0.18, 0, -0.35]}>
          <boxGeometry args={[0.12, 1.08, 0.06]} />
          <meshStandardMaterial color="#e8cfa2" roughness={0.6} />
        </mesh>
      )}
    </group>
  );
}

export function FieldPlayers3D({
  strikerName,
  nonStrikerName,
  bowlerName,
  bowlingTeam,
  battingColor = '#38bdf8',
  bowlingColor = '#fbbf24',
  phase = 'middle',
  selectedId,
  onSelectPlayer,
}: {
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
  bowlingTeam: string;
  battingColor?: string;
  bowlingColor?: string;
  phase?: FieldPhase;
  selectedId: string | null;
  onSelectPlayer: (p: SelectedPlayer3D) => void;
}) {
  const half = STADIUM.pitchLength / 2;

  const players = useMemo<PlayerLayoutItem[]>(() => {
    const fielders = getFielderSpots(phase).map((f) => ({
      id: f.id,
      role: 'Fielder' as const,
      name: `${bowlingTeam} Fielder`,
      positionLabel: `${f.label} (${phase})`,
      target: f.pos,
      jersey: bowlingColor,
    }));

    return [
      {
        id: 'striker',
        role: 'Striker',
        name: strikerName || 'Striker',
        positionLabel: 'On Strike · Batting Crease',
        target: [0.35, 0, -half + 2.5],
        jersey: battingColor,
        hasBat: true,
        hasHelmet: true,
      },
      {
        id: 'non-striker',
        role: 'Non-Striker',
        name: nonStrikerName || 'Non-Striker',
        positionLabel: 'Non-Striker · Backing Up',
        target: [-1.15, 0, half - 2.4],
        jersey: battingColor,
        hasBat: true,
        hasHelmet: true,
      },
      {
        id: 'bowler',
        role: 'Bowler',
        name: bowlerName || 'Bowler',
        positionLabel: 'Bowler · Run-up Mark',
        target: [0.65, 0, half + 6.5],
        jersey: bowlingColor,
      },
      {
        id: 'keeper',
        role: 'Keeper',
        name: `${bowlingTeam} Keeper`,
        positionLabel: 'Wicketkeeper',
        target: [0, 0, -half - 4.2],
        jersey: bowlingColor,
        hasHelmet: true,
      },
      {
        id: 'umpire',
        role: 'Umpire',
        name: 'Standing Umpire',
        positionLabel: "Bowler's End",
        target: [0, 0, half + 1.15],
        jersey: '#e2e8f0',
      },
      ...fielders,
    ];
  }, [strikerName, nonStrikerName, bowlerName, bowlingTeam, battingColor, bowlingColor, phase, half]);

  return (
    <group name="field-players-3d">
      {players.map((p) => (
        <PlayerFigure
          key={p.id}
          item={p}
          isSelected={selectedId === p.id}
          onSelect={onSelectPlayer}
        />
      ))}
    </group>
  );
}
