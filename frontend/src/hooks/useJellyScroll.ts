import { useEffect } from 'react';
import { gsap, ScrollTrigger } from '../lib/gsap';
import { detectGpuTier } from '../lib/gpuTier';

/**
 * Restrained scroll-velocity "Jelly Scroll" deformation applied selectively to `[data-jelly]` cards.
 * - Combines subtle skewY (±2.2°), scaleY stretch (±0.018), and scaleX squash (±0.008)
 *   for natural volume-preserving wobble that keeps text, charts & buttons razor-readable.
 * - Smoothly settles via elastic spring when scrolling stops.
 * - Completely static on mobile (< 768px), low-powered devices, and prefers-reduced-motion.
 * - Uses gsap.quickTo for zero React state updates during scroll.
 */
export function useJellyScroll(
  containerRef: React.RefObject<HTMLElement | null>,
  deps: ReadonlyArray<unknown> = []
) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const tier = detectGpuTier();
    if (tier === 'off' || tier === 'low') return;

    const mm = gsap.matchMedia();
    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-jelly]'));
      if (targets.length === 0) return;

      const controllers = targets.map((el) => ({
        skewY: gsap.quickTo(el, 'skewY', { duration: 0.48, ease: 'elastic.out(1.05, 0.38)' }),
        scaleY: gsap.quickTo(el, 'scaleY', { duration: 0.48, ease: 'elastic.out(1.05, 0.38)' }),
        scaleX: gsap.quickTo(el, 'scaleX', { duration: 0.48, ease: 'elastic.out(1.05, 0.38)' }),
      }));

      const settleAll = () => {
        for (const c of controllers) {
          c.skewY(0);
          c.scaleY(1);
          c.scaleX(1);
        }
      };

      let settleTimer: number | undefined;
      const st = ScrollTrigger.create({
        trigger: root,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          const velocity = self.getVelocity();
          const norm = Math.max(-1, Math.min(1, velocity / 1500));
          const mag = Math.abs(norm);
          const skew = norm * 2.2;
          const sY = 1 + mag * 0.018;
          const sX = 1 - mag * 0.008;

          for (const c of controllers) {
            c.skewY(skew);
            c.scaleY(sY);
            c.scaleX(sX);
          }
          window.clearTimeout(settleTimer);
          settleTimer = window.setTimeout(settleAll, 110);
        },
      });

      return () => {
        window.clearTimeout(settleTimer);
        st.kill();
        gsap.set(targets, { clearProps: 'transform' });
      };
    });

    return () => mm.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, ...deps]);
}
