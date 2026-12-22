import { type RefObject } from 'react';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap';

/**
 * Reusable GSAP page choreography hook:
 * - Uses official `useGSAP` scoped to `containerRef` (automatic cleanup on unmount / React StrictMode).
 * - Animates above-the-fold `[data-gsap="hero"]` and `[data-gsap="stagger"]` immediately on mount.
 * - Registers `ScrollTrigger` reveals for `[data-gsap="reveal"]` and `[data-gsap="scroll-group"]`.
 * - Uses `gsap.matchMedia()` so `prefers-reduced-motion` never hides content.
 * - Always clears inline `transform,opacity` when done so hover effects and grids remain crisp.
 * - Uses `gsap.from()` so elements stay fully visible (`opacity: 1`) if an animation ever fails.
 */
export function useStadiumPageMotion(
  containerRef: RefObject<HTMLElement | null>,
  deps: unknown[] = []
) {
  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const heroItems = root.querySelectorAll<HTMLElement>('[data-gsap="hero"]');
        if (heroItems.length > 0) {
          gsap.from(heroItems, {
            y: 26,
            opacity: 0,
            duration: 0.7,
            stagger: 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          });
        }

        const staggerItems = root.querySelectorAll<HTMLElement>('[data-gsap="stagger"]');
        if (staggerItems.length > 0) {
          gsap.from(staggerItems, {
            y: 22,
            scale: 0.96,
            opacity: 0,
            duration: 0.58,
            stagger: 0.06,
            delay: 0.14,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          });
        }

        const reveals = root.querySelectorAll<HTMLElement>('[data-gsap="reveal"]');
        reveals.forEach((el) => {
          gsap.from(el, {
            y: 30,
            opacity: 0,
            duration: 0.65,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 92%',
              once: true,
              invalidateOnRefresh: true,
            },
          });
        });

        const scrollGroups = root.querySelectorAll<HTMLElement>('[data-gsap="scroll-group"]');
        scrollGroups.forEach((group) => {
          const cards = group.querySelectorAll<HTMLElement>('[data-gsap="scroll-item"]');
          if (cards.length === 0) return;
          gsap.from(cards, {
            y: 28,
            scale: 0.96,
            opacity: 0,
            duration: 0.58,
            stagger: 0.07,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: group,
              start: 'top 90%',
              once: true,
              invalidateOnRefresh: true,
            },
          });
        });

        // Refresh triggers after async content mounts cleanly
        requestAnimationFrame(() => ScrollTrigger.refresh());
      });

      return () => mm.revert();
    },
    { scope: containerRef, dependencies: deps, revertOnUpdate: true }
  );
}

/**
 * Triggers a crisp GSAP celebration pulse on a real live ball event (4, 6, wicket)
 * or re-entrance of a specific element ref whenever `triggerKey` changes.
 */
export function useGsapEventPulse(
  targetRef: RefObject<HTMLElement | null>,
  triggerKey: string | number | null,
  kind: 'four' | 'six' | 'wicket' | 'none' = 'none'
) {
  useGSAP(
    () => {
      const el = targetRef.current;
      if (!el || !triggerKey || kind === 'none') return;

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (kind === 'six') {
          gsap.fromTo(
            el,
            { scale: 1.035, boxShadow: '0 0 0 2px rgba(52,211,153,0.7), 0 0 42px -4px rgba(16,185,129,0.55)' },
            { scale: 1, boxShadow: '0 20px 44px -22px rgba(0,0,0,0.8)', duration: 0.75, ease: 'elastic.out(1, 0.55)', clearProps: 'transform,boxShadow' }
          );
        } else if (kind === 'four') {
          gsap.fromTo(
            el,
            { scale: 1.02, boxShadow: '0 0 0 2px rgba(34,211,238,0.65), 0 0 36px -6px rgba(34,211,238,0.45)' },
            { scale: 1, boxShadow: '0 20px 44px -22px rgba(0,0,0,0.8)', duration: 0.6, ease: 'power3.out', clearProps: 'transform,boxShadow' }
          );
        } else if (kind === 'wicket') {
          gsap.fromTo(
            el,
            { x: -7, boxShadow: '0 0 0 2px rgba(244,63,94,0.75), 0 0 44px -6px rgba(244,63,94,0.5)' },
            { x: 0, boxShadow: '0 20px 44px -22px rgba(0,0,0,0.8)', duration: 0.52, ease: 'elastic.out(1.2, 0.3)', clearProps: 'transform,boxShadow' }
          );
        }
      });

      return () => mm.revert();
    },
    { dependencies: [triggerKey, kind] }
  );
}
