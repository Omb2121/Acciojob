import { useState } from 'react';
import { motion } from 'framer-motion';

export function MomentumBarsChart({
  overRuns,
  title = 'Over-by-Over Scoring Momentum',
}: {
  overRuns: number[];
  title?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (!overRuns || overRuns.length === 0) {
    return (
      <div className="broadcast-panel p-5 text-center text-xs text-slate-400">
        Momentum bars will populate once overs are recorded.
      </div>
    );
  }

  const maxRuns = Math.max(...overRuns, 12);
  const avg = overRuns.reduce((s, r) => s + r, 0) / overRuns.length;
  const w = 520;
  const h = 190;
  const pad = { top: 20, right: 16, bottom: 28, left: 34 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;
  const slotW = innerW / overRuns.length;
  const avgY = pad.top + innerH - (avg / maxRuns) * innerH;

  return (
    <div className="broadcast-panel p-5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-white">{title}</h3>
        <span className="stat-mono text-[11px] text-cyan-300">
          {hovered !== null
            ? `Over ${hovered + 1}: ${overRuns[hovered]} runs`
            : `Avg: ${avg.toFixed(1)} rpo`}
        </span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label={title}>
        {[0, 0.5, 1].map((t) => {
          const y = pad.top + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={pad.left} y1={y} x2={w - pad.right} y2={y} stroke="rgba(255,255,255,0.06)" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                {Math.round(maxRuns * t)}
              </text>
            </g>
          );
        })}

        {/* Average line */}
        <motion.line
          x1={pad.left}
          x2={w - pad.right}
          initial={false}
          animate={{ y1: avgY, y2: avgY }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          stroke="#22d3ee"
          strokeDasharray="4 4"
          strokeWidth="1.2"
          opacity="0.7"
        />

        {overRuns.map((r, i) => {
          const barW = Math.max(8, Math.min(34, slotW - 6));
          const x = pad.left + i * slotW + (slotW - barW) / 2;
          const barH = Math.max(2, (r / maxRuns) * innerH);
          const y = pad.top + innerH - barH;
          const fill = r >= 11 ? '#34d399' : r >= 6 ? '#22d3ee' : '#475569';
          const baseY = pad.top + innerH;

          return (
            <g
              key={i}
              tabIndex={0}
              role="button"
              aria-label={`Over ${i + 1}: ${r} runs`}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => setHovered((prev) => (prev === i ? null : i))}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              className="cursor-pointer focus:outline-none"
            >
              <motion.rect
                x={x}
                width={barW}
                rx={4}
                fill={fill}
                initial={{ y: baseY, height: 0 }}
                animate={{
                  y,
                  height: barH,
                  opacity: hovered === null || hovered === i ? 0.94 : 0.42,
                }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.text
                x={x + barW / 2}
                initial={false}
                animate={{ y: Math.max(11, y - 4) }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                textAnchor="middle"
                fontSize="9"
                fill="#cbd5e1"
              >
                {r}
              </motion.text>
              <text x={x + barW / 2} y={h - 10} textAnchor="middle" fontSize="9" fill="#94a3b8">
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
