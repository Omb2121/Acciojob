export type GpuTier = 'off' | 'low' | 'medium' | 'high';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function hasWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

/**
 * Classifies client device capability conservatively so low-end / mobile devices
 * stay snappy while capable desktops enjoy full Three.js fidelity.
 */
export function detectGpuTier(): GpuTier {
  if (typeof window === 'undefined') return 'off';
  if (prefersReducedMotion()) return 'off';
  if (!hasWebGL()) return 'off';

  const w = window.innerWidth;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const mem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4)
      : 4;

  if (w < 768 || cores <= 2 || mem <= 2) return 'low';
  if (w >= 1280 && cores >= 6 && mem >= 6) return 'high';
  return 'medium';
}

export function getHeroParticleCount(tier: GpuTier): number {
  switch (tier) {
    case 'high':
      return 90000;
    case 'medium':
      return 36000;
    case 'low':
      return 0; // static CSS fallback on mobile/low-end
    default:
      return 0;
  }
}
