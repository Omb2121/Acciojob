export type CameraPresetId = 'overview' | 'aerial' | 'broadcast' | 'pitch' | 'pavilion';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  position: [number, number, number];
  target: [number, number, number];
}

// Shared proportional cricket stadium dimensions (1 unit ≈ 1 meter)
export const STADIUM = {
  fieldRx: 72, // oval radius X (east-west)
  fieldRz: 64, // oval radius Z (north-south)
  ropeRx: 67,
  ropeRz: 59,
  circleRx: 27.4, // 30-yard circle
  circleRz: 27.4,
  pitchLength: 20.12, // 22 yards
  pitchWidth: 3.05,
  bowlInnerRx: 74,
  bowlInnerRz: 66,
  towerRadiusX: 109,
  towerRadiusZ: 101,
  roofInnerRx: 78,
  roofInnerRz: 70,
  roofOuterRx: 112,
  roofOuterRz: 104,
  roofHeight: 33,
};

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Stadium Overview',
    shortLabel: 'Overview',
    position: [0, 56, 138],
    target: [0, 4, 0],
  },
  {
    id: 'aerial',
    label: 'Aerial View',
    shortLabel: 'Aerial',
    position: [0, 152, 26],
    target: [0, 0, 0],
  },
  {
    id: 'broadcast',
    label: 'Broadcast View',
    shortLabel: 'Broadcast',
    position: [4, 21, 56],
    target: [0, 2.2, -6],
  },
  {
    id: 'pitch',
    label: 'Pitch Level',
    shortLabel: 'Pitch',
    position: [5.5, 2.9, 17.5],
    target: [0, 0.9, -4],
  },
  {
    id: 'pavilion',
    label: 'Pavilion View',
    shortLabel: 'Pavilion',
    position: [0, 18, 66],
    target: [0, 14, -76],
  },
];

export const DEFAULT_PRESET = CAMERA_PRESETS[0];

export function hasWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

// Deterministic seeded angle so crowd/shots remain reproducible without Math.random in render
export function seededHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}
