import { useState } from 'react';
import { motion } from 'framer-motion';

interface Row {
  over: number;
  historyRuns: number | null;
  actualP10: number;
  actualP50: number;
  actualP90: number;
  hypoP10: number;
  hypoP50: number;
  hypoP90: number;
}

export function ProjectionComparisonChart({
  rows,
  target,
}: {
  rows: Row[];
  target: number | null;
}) {
  const [hoverOver, setHoverOver] = useState<number | null>(null);
  if (!rows.length) return null;

  const w = 660;
  const h = 230;
  const pad = { top: 20, right: 20, bottom: 32, left: 44 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const maxY = Math.max(
    target || 0,
    ...rows.map((r) => Math.max(r.actualP90, r.hypoP90)),
    40
  );

  const xAt = (idx: number) =>
    rows.length === 1 ? pad.left + innerW / 2 : pad.left + (idx / (rows.length - 1)) * innerW;
  const yAt = (val: number) => pad.top + innerH - (val / maxY) * innerH;

  const actualPath = rows.map((r, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(r.actualP50)}`).join(' ');
  const hypoPath = rows.map((r, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(r.hypoP50)}`).join(' ');
  const chartKey = `${rows.length}-${rows[rows.length - 1]?.hypoP50}-${rows[rows.length - 1]?.actualP50}`;

  const hypoBand = [
    ...rows.map((r, i) => `${xAt(i)},${yAt(r.hypoP90)}`),
    ...rows.slice().reverse().map((r, ri) => `${xAt(rows.length - 1 - ri)},${yAt(r.hypoP10)}`),
  ].join(' ');

  const hovered = hoverOver !== null ? rows.find((r) => r.over === hoverOver) : null;

  return (
    <div className="broadcast-panel p-5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-white">
          Over-by-Over Trajectory (Median + Hypothetical P10–P90 Band)
        </h3>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1 text-sky-300">
            <span className="h-0.5 w-4 bg-sky-400" />
            Actual Branch P50
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <span className="h-0.5 w-4 bg-emerald-400" />
            Hypothetical P50
          </span>
        </div>
      </div>

      <div className="min-h-[20px] text-[11px] text-slate-400 stat-mono">
        {hovered ? (
          <>
            Over {hovered.over}: Actual P50 <strong className="text-sky-300">{hovered.actualP50}</strong> ({hovered.actualP10}–{hovered.actualP90}) •
            Hypothetical P50 <strong className="text-emerald-300">{hovered.hypoP50}</strong> ({hovered.hypoP10}–{hovered.hypoP90})
          </>
        ) : (
          <span>Hover over an over marker to inspect projected P10–P90 ranges.</span>
        )}
      </div>

      <svg key={chartKey} viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Over-by-over actual vs hypothetical projection chart">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = pad.top + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={pad.left} y1={y} x2={w - pad.right} y2={y} stroke="rgba(255,255,255,0.06)" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                {Math.round(maxY * t)}
              </text>
            </g>
          );
        })}

        {target && (
          <line
            x1={pad.left}
            y1={yAt(target)}
            x2={w - pad.right}
            y2={yAt(target)}
            stroke="#fbbf24"
            strokeDasharray="4 4"
            strokeWidth="1.5"
          />
        )}

        <motion.polygon
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45 }}
          points={hypoBand}
          fill="rgba(16, 185, 129, 0.14)"
        />
        <motion.path
          d={actualPath}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.2"
          strokeDasharray="5 3"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.path
          d={hypoPath}
          fill="none"
          stroke="#34d399"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        />

        {rows.map((r, i) => (
          <g
            key={r.over}
            tabIndex={0}
            role="button"
            aria-label={`Over ${r.over}: Actual median ${r.actualP50}, Hypothetical median ${r.hypoP50}`}
            onMouseEnter={() => setHoverOver(r.over)}
            onMouseLeave={() => setHoverOver(null)}
            onClick={() => setHoverOver((prev) => (prev === r.over ? null : r.over))}
            onFocus={() => setHoverOver(r.over)}
            onBlur={() => setHoverOver(null)}
            className="cursor-pointer focus:outline-none"
          >
            <rect x={xAt(i) - 12} y={pad.top} width={24} height={innerH} fill="transparent" />
            <circle
              cx={xAt(i)}
              cy={yAt(r.hypoP50)}
              r={hoverOver === r.over ? 5 : 2.8}
              fill="#34d399"
              stroke="#040812"
              strokeWidth="1.2"
            />
            {(rows.length <= 12 || r.over === 1 || r.over % 2 === 0 || r.over === rows.length) && (
              <text x={xAt(i)} y={h - 10} textAnchor="middle" fontSize="9" fill="#64748b">
                {r.over}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
