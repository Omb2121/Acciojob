import { useState } from 'react';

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
        <line
          x1={pad.left}
          y1={avgY}
          x2={w - pad.right}
          y2={avgY}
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

          return (
            <g
              key={i}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={4}
                fill={fill}
                opacity={hovered === null || hovered === i ? 0.92 : 0.45}
              />
              <text x={x + barW / 2} y={Math.max(11, y - 4)} textAnchor="middle" fontSize="9" fill="#cbd5e1">
                {r}
              </text>
              <text x={x + barW / 2} y={h - 10} textAnchor="middle" fontSize="9" fill="#64748b">
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
