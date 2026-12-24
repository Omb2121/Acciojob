import { type RefObject, useRef } from 'react';
import { gsap, ScrollTrigger, useGSAP } from '../lib/gsap';

/**
 * Reusable GSAP page choreography hook:
 * - Uses official `useGSAP` scoped to `containerRef` (automatic cleanup on unmount / React StrictMode).
 * - Runs a coordinated `gsap.timeline()` for above-the-fold `[data-gsap="hero"]` and `[data-gsap="stagger"]`.
 * - Registers `ScrollTrigger` reveals strictly for below-the-fold `[data-gsap="reveal"]` and `[data-gsap="scroll-group"]`.
 * - Respects `prefers-reduced-motion` via `gsap.matchMedia()` so content is never stuck hidden.
 * - Uses `gsap.from()` + `clearProps: 'transform,opacity'` so elements stay visible if JS fails.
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
        const tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: 'transform,opacity' } });

        const heroItems = root.querySelectorAll<HTMLElement>('[data-gsap="hero"]');
        if (heroItems.length > 0) {
          tl.from(heroItems, {
            y: 26,
            opacity: 0,
            duration: 0.65,
            stagger: 0.075,
          });
        }

        const staggerItems = root.querySelectorAll<HTMLElement>('[data-gsap="stagger"]');
        if (staggerItems.length > 0) {
          tl.from(
            staggerItems,
            {
              y: 22,
              scale: 0.96,
              opacity: 0,
              duration: 0.55,
              stagger: 0.06,
              ease: 'power2.out',
            },
            heroItems.length > 0 ? '-=0.35' : 0
          );
        }

        const reveals = root.querySelectorAll<HTMLElement>('[data-gsap="reveal"]');
        reveals.forEach((el) => {
          gsap.from(el, {
            y: 24,
            scale: 0.985,
            opacity: 0,
            duration: 0.62,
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

        // Smooth scrubbed parallax depth drift (GPU transform only)
        const parallaxItems = root.querySelectorAll<HTMLElement>('[data-gsap="parallax"]');
        parallaxItems.forEach((el) => {
          gsap.fromTo(
            el,
            { yPercent: -5 },
            {
              yPercent: 6,
              ease: 'none',
              scrollTrigger: {
                trigger: el.parentElement || el,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.6,
                invalidateOnRefresh: true,
              },
            }
          );
        });

        const scrollGroups = root.querySelectorAll<HTMLElement>('[data-gsap="scroll-group"]');
        scrollGroups.forEach((group) => {
          const cards = group.querySelectorAll<HTMLElement>('[data-gsap="scroll-item"]');
          if (cards.length === 0) return;
          gsap.from(cards, {
            y: 26,
            scale: 0.96,
            opacity: 0,
            duration: 0.55,
            stagger: 0.065,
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

        requestAnimationFrame(() => ScrollTrigger.refresh());
      });

      return () => mm.revert();
    },
    { scope: containerRef, dependencies: deps, revertOnUpdate: true }
  );
}

/**
 * Triggers a crisp GSAP celebration timeline on a real live ball event (4, 6, wicket).
 * Never fires during historical replay when `kind === 'none'` or `triggerKey === null`.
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
        const tl = gsap.timeline({ defaults: { clearProps: 'transform,boxShadow' } });
        if (kind === 'six') {
          tl.fromTo(
            el,
            { scale: 1.032, boxShadow: '0 0 0 2px rgba(52,211,153,0.75), 0 0 46px -4px rgba(16,185,129,0.58)' },
            { scale: 1, boxShadow: '0 20px 44px -22px rgba(0,0,0,0.8)', duration: 0.78, ease: 'elastic.out(1, 0.5)' }
          );
        } else if (kind === 'four') {
          tl.fromTo(
            el,
            { scale: 1.02, boxShadow: '0 0 0 2px rgba(34,211,238,0.7), 0 0 38px -6px rgba(34,211,238,0.48)' },
            { scale: 1, boxShadow: '0 20px 44px -22px rgba(0,0,0,0.8)', duration: 0.62, ease: 'power3.out' }
          );
        } else if (kind === 'wicket') {
          tl.to(el, { x: -8, duration: 0.06, ease: 'power1.out' })
            .to(el, { x: 8, duration: 0.07, ease: 'power1.inOut' })
            .to(el, { x: -5, duration: 0.06, ease: 'power1.inOut' })
            .to(el, { x: 5, duration: 0.06, ease: 'power1.inOut' })
            .to(el, { x: 0, duration: 0.14, ease: 'power2.out' })
            .fromTo(
              el,
              { boxShadow: '0 0 0 2px rgba(244,63,94,0.8), 0 0 46px -4px rgba(244,63,94,0.55)' },
              { boxShadow: '0 20px 44px -22px rgba(0,0,0,0.8)', duration: 0.65, ease: 'power2.out' },
              0
            );
        }
      });

      return () => mm.revert();
    },
    { dependencies: [triggerKey, kind] }
  );
}

/**
 * Smooth ref-driven GSAP number tween (updates DOM textContent directly at 60fps
 * without triggering React re-renders per frame). Falls back instantly under reduced-motion.
 */
export function useGsapCounter(
  ref: RefObject<HTMLElement | null>,
  targetValue: number,
  decimals = 0
) {
  const prevRef = useRef<number>(targetValue);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el || !Number.isFinite(targetValue)) return;

      const format = (v: number) => (decimals > 0 ? v.toFixed(decimals) : Math.round(v).toString());
      const start = prevRef.current;

      if (start === targetValue) {
        el.textContent = format(targetValue);
        return;
      }

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const proxy = { val: start };
        gsap.to(proxy, {
          val: targetValue,
          duration: Math.min(0.65, Math.max(0.28, Math.abs(targetValue - start) * 0.06)),
          ease: 'power2.out',
          onUpdate: () => {
            if (ref.current) ref.current.textContent = format(proxy.val);
          },
          onComplete: () => {
            prevRef.current = targetValue;
            if (ref.current) ref.current.textContent = format(targetValue);
          },
        });
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        prevRef.current = targetValue;
        el.textContent = format(targetValue);
      });

      return () => mm.revert();
    },
    { dependencies: [targetValue, decimals] }
  );
}

/**
 * Gentle GPU-composited ambient breathing motion for hero floodlight orbs.
 */
export function useGsapAmbientGlow(targetRef: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const el = targetRef.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.to(el, {
          xPercent: 10,
          yPercent: 8,
          opacity: 0.9,
          duration: 6.5,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      });
      return () => mm.revert();
    },
    { scope: targetRef }
  );
}
