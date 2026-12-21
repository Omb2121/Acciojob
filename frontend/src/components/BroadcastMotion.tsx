import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { BallRecord } from '../types';

export type BurstEvent = {
  seq: number;
  eventType: 'four' | 'six' | 'wicket';
};

/**
 * Tracks newly arrived real match deliveries strictly by monotonically increasing seq.
 * Never fires on random timers and suppresses stale bursts on initial mount hydration.
 */
export function useBallImpactBurst(latestBall: BallRecord | null): BurstEvent | null {
  const prevSeqRef = useRef<number | null>(null);
  const [burst, setBurst] = useState<BurstEvent | null>(null);

  useEffect(() => {
    if (!latestBall) return;
    if (prevSeqRef.current === null) {
      // Seed baseline cursor on first render without firing a stale celebration
      prevSeqRef.current = latestBall.seq;
      return;
    }
    if (latestBall.seq <= prevSeqRef.current) return;

    prevSeqRef.current = latestBall.seq;
    if (
      latestBall.eventType === 'four' ||
      latestBall.eventType === 'six' ||
      latestBall.eventType === 'wicket'
    ) {
      setBurst({ seq: latestBall.seq, eventType: latestBall.eventType });
    } else {
      setBurst(null);
    }
  }, [latestBall]);

  return burst;
}

/**
 * Event-driven numeric counter that smoothly eases whenever a real metric updates.
 * Immediately snaps when prefers-reduced-motion is enabled.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  className = '',
}: {
  value: number;
  decimals?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(value)) return;
    if (prefersReduced || fromRef.current === value) {
      fromRef.current = value;
      setDisplay(value);
      return;
    }

    const startVal = fromRef.current;
    const delta = value - startVal;
    const durationMs = Math.min(520, Math.max(220, Math.abs(delta) * 55));
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out for crisp broadcast scoreboard settle
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + delta * eased;
      setDisplay(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        fromRef.current = value;
        setDisplay(value);
        rafRef.current = null;
      }
    };

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [value, prefersReduced]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();
  return <span className={className}>{formatted}</span>;
}

/**
 * Lightweight glowing live broadcast beacon driven by real connection status.
 */
export function LiveBeacon({
  tone = 'emerald',
  active = true,
  size = 'sm',
}: {
  tone?: 'emerald' | 'sky' | 'amber' | 'rose';
  active?: boolean;
  size?: 'xs' | 'sm';
}) {
  const prefersReduced = useReducedMotion();
  const palette = {
    emerald: { core: 'bg-emerald-400', ring: 'bg-emerald-400/55', glow: 'shadow-[0_0_10px_rgba(52,211,153,0.85)]' },
    sky: { core: 'bg-sky-400', ring: 'bg-sky-400/50', glow: 'shadow-[0_0_10px_rgba(56,189,248,0.8)]' },
    amber: { core: 'bg-amber-400', ring: 'bg-amber-400/50', glow: 'shadow-[0_0_10px_rgba(251,191,36,0.75)]' },
    rose: { core: 'bg-rose-400', ring: 'bg-rose-400/45', glow: '' },
  }[tone];

  const dim = size === 'xs' ? 'h-1.5 w-1.5' : 'h-2 w-2';

  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${dim}`} aria-hidden="true">
      {active && !prefersReduced && (
        <span className={`absolute inline-flex h-full w-full rounded-full ${palette.ring} live-radar-ring`} />
      )}
      <span className={`relative inline-flex ${dim} rounded-full ${palette.core} ${active ? palette.glow : ''}`} />
    </span>
  );
}

/**
 * Lightweight SVG boundary celebration ray burst (rendered strictly on real 4 or 6 events).
 */
export function BoundaryBurstOverlay({
  eventType,
  seq,
  onDone,
}: {
  eventType: 'four' | 'six';
  seq: number;
  onDone?: () => void;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  const isSix = eventType === 'six';
  const color = isSix ? '#34d399' : '#22d3ee';
  const accent = isSix ? '#6ee7b7' : '#67e8f9';
  const rays = isSix ? 10 : 6;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden="true">
      {/* Diagonal floodlight sheen */}
      <motion.div
        key={`sweep-${seq}`}
        initial={{ x: '-110%', opacity: 0 }}
        animate={{ x: '130%', opacity: [0, 0.55, 0] }}
        transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
        onAnimationComplete={onDone}
        className={`absolute inset-y-0 w-2/3 -skew-x-12 ${
          isSix
            ? 'bg-gradient-to-r from-transparent via-emerald-400/25 to-transparent'
            : 'bg-gradient-to-r from-transparent via-cyan-400/22 to-transparent'
        }`}
      />

      {/* Top-right radial SVG spark burst */}
      <svg
        key={`rays-${seq}`}
        viewBox="0 0 180 180"
        className="absolute -right-6 -top-6 h-44 w-44 opacity-90"
      >
        <motion.circle
          cx="120"
          cy="60"
          r="8"
          fill="none"
          stroke={color}
          strokeWidth={isSix ? 2.5 : 2}
          initial={{ scale: 0.3, opacity: 0.95 }}
          animate={{ scale: isSix ? 4.4 : 3.4, opacity: 0 }}
          transition={{ duration: 0.85, ease: 'easeOut' }}
          style={{ transformOrigin: '120px 60px' }}
        />
        {Array.from({ length: rays }).map((_, i) => {
          const deg = (i * 360) / rays;
          const rad = (deg * Math.PI) / 180;
          const x1 = 120 + Math.cos(rad) * 14;
          const y1 = 60 + Math.sin(rad) * 14;
          const x2 = 120 + Math.cos(rad) * (isSix ? 52 : 38);
          const y2 = 60 + Math.sin(rad) * (isSix ? 52 : 38);
          return (
            <motion.line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={i % 2 === 0 ? color : accent}
              strokeWidth={isSix ? 2.4 : 1.8}
              strokeLinecap="round"
              initial={{ pathLength: 0, opacity: 0.95 }}
              animate={{ pathLength: [0, 1, 0], opacity: [0.95, 1, 0] }}
              transition={{ duration: 0.72, delay: i * 0.015, ease: 'easeOut' }}
            />
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Crisp SVG flying-bails impact badge for real wicket deliveries.
 */
export function WicketImpactOverlay({ seq }: { seq: number }) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" aria-hidden="true">
      <motion.div
        key={`wk-flash-${seq}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.38, 0.14, 0] }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
        className="absolute inset-0 bg-[radial-gradient(circle_at_85%_20%,rgba(244,63,94,0.45),transparent_58%)]"
      />
      <svg
        key={`wk-stumps-${seq}`}
        viewBox="0 0 120 90"
        className="absolute right-8 top-10 h-20 w-24 opacity-80 hidden sm:block"
      >
        {/* Three stumps slightly rattled */}
        <motion.rect
          x="44"
          y="36"
          width="5"
          height="42"
          rx="1.5"
          fill="#fda4af"
          initial={{ rotate: 0 }}
          animate={{ rotate: -8 }}
          transition={{ type: 'spring', stiffness: 420, damping: 14 }}
          style={{ transformOrigin: '46.5px 78px' }}
        />
        <motion.rect
          x="57"
          y="36"
          width="5"
          height="42"
          rx="1.5"
          fill="#fb7185"
          initial={{ rotate: 0 }}
          animate={{ rotate: 5 }}
          transition={{ type: 'spring', stiffness: 420, damping: 14 }}
          style={{ transformOrigin: '59.5px 78px' }}
        />
        <motion.rect
          x="70"
          y="36"
          width="5"
          height="42"
          rx="1.5"
          fill="#fda4af"
          initial={{ rotate: 0 }}
          animate={{ rotate: 11 }}
          transition={{ type: 'spring', stiffness: 420, damping: 14 }}
          style={{ transformOrigin: '72.5px 78px' }}
        />
        {/* Flying bails */}
        <motion.rect
          x="42"
          y="31"
          width="17"
          height="4"
          rx="1.5"
          fill="#fef08a"
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: -24, y: -22, rotate: -135, opacity: 0 }}
          transition={{ duration: 0.72, ease: 'easeOut' }}
          style={{ transformOrigin: '50.5px 33px' }}
        />
        <motion.rect
          x="61"
          y="31"
          width="17"
          height="4"
          rx="1.5"
          fill="#fef08a"
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: 26, y: -25, rotate: 145, opacity: 0 }}
          transition={{ duration: 0.76, ease: 'easeOut' }}
          style={{ transformOrigin: '69.5px 33px' }}
        />
      </svg>
    </div>
  );
}
