import { useEffect } from 'react';
import { gsap, ScrollTrigger } from '../lib/gsap';

/**
 * Restrained scroll-velocity "Jelly Scroll" deformation applied to `[data-jelly]` cards.
 * - Maximum skew is strictly clamped to ±2.2° so typography and controls remain readable.
 * - Automatically disabled when `prefers-reduced-motion: reduce` is active.
 * - Uses gsap.quickTo for zero React state updates during scrolling.
 */
export function useJellyScroll(containerRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-jelly]'));
      if (targets.length === 0) return;

      const setters = targets.map((el) =>
        gsap.quickTo(el, 'skewY', { duration: 0.45, ease: 'elastic.out(1, 0.42)' })
      );
      const resetAll = () => setters.forEach((fn) => fn(0));

      let clampTimer: number | undefined;
      const st = ScrollTrigger.create({
        trigger: root,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          const velocity = self.getVelocity();
          const skew = Math.max(-2.2, Math.min(2.2, velocity / 620));
          setters.forEach((fn) => fn(skew));
          window.clearTimeout(clampTimer);
          clampTimer = window.setTimeout(resetAll, 120);
        },
      });

      return () => {
        window.clearTimeout(clampTimer);
        st.kill();
        gsap.set(targets, { clearProps: 'transform' });
      };
    });

    return () => mm.revert();
  }, [containerRef]);
}
