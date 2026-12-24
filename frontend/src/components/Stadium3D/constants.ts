export type CameraPresetId = 'overview' | 'aerial' | 'broadcast' | 'pitch' | 'pavilion';
export type LightingMode = 'night' | 'twilight' | 'day';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface LightingTheme {
  id: LightingMode;
  label: string;
  sky: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambientIntensity: number;
  ambientColor: string;
  keyIntensity: number;
  keyColor: string;
  fillIntensity: number;
  fillColor: string;
  towerGlow: number;
  coneOpacity: number;
}

export const LIGHTING_THEMES: Record<LightingMode, LightingTheme> = {
  night: {
    id: 'night',
    label: 'Night',
    sky: '#030916',
    fog: '#030916',
    fogNear: 165,
    fogFar: 380,
    hemiSky: '#93c5fd',
    hemiGround: '#14532d',
    hemiIntensity: 0.85,
    ambientIntensity: 0.62,
    ambientColor: '#e0f2fe',
    keyIntensity: 2.05,
    keyColor: '#f8fafc',
    fillIntensity: 0.95,
    fillColor: '#bae6fd',
    towerGlow: 160,
    coneOpacity: 0.055,
  },
  twilight: {
    id: 'twilight',
    label: 'Twilight',
    sky: '#1e1b4b',
    fog: '#312e81',
    fogNear: 130,
    fogFar: 330,
    hemiSky: '#fb923c',
    hemiGround: '#14532d',
    hemiIntensity: 0.78,
    ambientIntensity: 0.52,
    ambientColor: '#fed7aa',
    keyIntensity: 1.8,
    keyColor: '#ffedd5',
    fillIntensity: 0.68,
    fillColor: '#a5f3fc',
    towerGlow: 105,
    coneOpacity: 0.032,
  },
  day: {
    id: 'day',
    label: 'Day',
    sky: '#0ea5e9',
    fog: '#7dd3fc',
    fogNear: 165,
    fogFar: 380,
    hemiSky: '#e0f2fe',
    hemiGround: '#15803d',
    hemiIntensity: 1.05,
    ambientIntensity: 0.75,
    ambientColor: '#f8fafc',
    keyIntensity: 2.15,
    keyColor: '#fffbeb',
    fillIntensity: 0.55,
    fillColor: '#e0f2fe',
    towerGlow: 0,
    coneOpacity: 0,
  },
};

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
    position: [0, 72, 122],
    target: [0, 4, -8],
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

/**
 * Deterministic illustrative shot endpoint (NOT real Hawkeye tracking).
 * Shared by DeliveryEffect and WagonWheel3D so both views agree on every ball.
 */
export function getIllustrativeShotSpec(seq: number, eventType: string, batRuns = 0) {
  const angle = ((seq * 137.508) % 320 + 20) * (Math.PI / 180);
  let dist = 16;
  let apex = 2.8;
  let color = '#94a3b8';

  switch (eventType) {
    case 'six':
      dist = 66;
      apex = 24;
      color = '#34d399';
      break;
    case 'four':
      dist = 60;
      apex = 3.6;
      color = '#22d3ee';
      break;
    case 'wicket':
      dist = 1.5;
      apex = 1.6;
      color = '#fb7185';
      break;
    case 'wide':
    case 'noball':
      dist = 18;
      apex = 2.4;
      color = '#fbbf24';
      break;
    case 'run':
      dist = batRuns >= 2 ? 38 : 22;
      apex = batRuns >= 2 ? 4.8 : 2.5;
      color = '#e2e8f0';
      break;
    default:
      dist = 10;
      apex = 1.2;
      color = '#64748b';
  }

  return { angle, dist, apex, color };
}
