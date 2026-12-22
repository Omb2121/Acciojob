import { useState } from 'react';
import { motion } from 'framer-motion';

export function OverWormChart({
  overRuns,
  target,
  title = 'Run Progression (Over by Over)',
}: {
  overRuns: number[];
  target?: number | null;
  title?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (!overRuns || overRuns.length === 0) {
    return (
      <div className="broadcast-panel p-5 text-center text-xs text-slate-400">
        Run progression chart will appear after the first over ticks.
      </div>
    );
  }

  const cumulative: number[] = [];
  let sum = 0;
  for (const r of overRuns) {
    sum += r;
    cumulative.push(sum);
  }

  const maxVal = Math.max(target || 0, ...cumulative, 20);
  const w = 520;
  const h = 190;
  const pad = { top: 18, right: 16, bottom: 26, left: 38 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;

  const xAt = (idx: number) =>
    cumulative.length === 1
      ? pad.left + innerW / 2
      : pad.left + (idx / (cumulative.length - 1)) * innerW;
  const yAt = (val: number) => pad.top + innerH - (val / maxVal) * innerH;

  const pathD = cumulative
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i)} ${yAt(v)}`)
    .join(' ');
  const points = cumulative.map((v, i) => `${xAt(i)},${yAt(v)}`).join(' ');
  const areaPoints = `${xAt(0)},${pad.top + innerH} ${points} ${xAt(cumulative.length - 1)},${pad.top + innerH}`;
  const gradId = `wormGrad-${title.replace(/[^a-z0-9]/gi, '').slice(0, 12)}`;

  return (
    <div className="broadcast-panel p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
        <span className="stat-mono text-xs text-emerald-300">
          {hovered !== null
            ? `After Ov ${hovered + 1}: ${cumulative[hovered]} runs (+${overRuns[hovered]})`
            : `${sum} runs / ${overRuns.length} ov`}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label={title}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = pad.top + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={pad.left} y1={y} x2={w - pad.right} y2={y} stroke="rgba(255,255,255,0.06)" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                {Math.round(maxVal * t)}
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
            stroke="#38bdf8"
            strokeDasharray="4 4"
            strokeWidth="1.5"
          />
        )}

        <motion.polygon
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45 }}
          points={areaPoints}
          fill={`url(#${gradId})`}
        />
        <motion.path
          d={pathD}
          fill="none"
          stroke="#34d399"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          initial={{ pathLength: 0.15, opacity: 0.6 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        />
        {cumulative.map((v, i) => (
          <g
            key={i}
            tabIndex={0}
            role="button"
            aria-label={`After Over ${i + 1}: ${v} runs (+${overRuns[i]})`}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => setHovered((prev) => (prev === i ? null : i))}
            onFocus={() => setHovered(i)}
            onBlur={() => setHovered(null)}
            className="cursor-pointer focus:outline-none"
          >
            <circle cx={xAt(i)} cy={yAt(v)} r="10" fill="transparent" />
            <motion.circle
              cx={xAt(i)}
              cy={yAt(v)}
              initial={{ scale: 0 }}
              animate={{ scale: 1, r: hovered === i ? 5.2 : 3.5 }}
              transition={{ type: 'spring', stiffness: 360, damping: 20 }}
              fill={hovered === i ? '#6ee7b7' : '#10b981'}
              stroke="#040812"
              strokeWidth="1.5"
            />
          </g>
        ))}
        {cumulative.map((_, i) => (
          <text
            key={i}
            x={xAt(i)}
            y={h - 6}
            textAnchor="middle"
            fontSize="10"
            fill={hovered === i ? '#e2e8f0' : '#94a3b8'}
          >
            {i + 1}
          </text>
        ))}
      </svg>
    </div>
  );
}
