import { useState } from 'react';

interface Bin {
  range: string;
  start: number;
  end: number;
  count: number;
}

export function DistributionChart({
  histogram,
  actualHistogram,
  baselineMedian,
  hypotheticalMedian,
  target,
}: {
  histogram: Bin[];
  actualHistogram?: Bin[];
  baselineMedian: number;
  hypotheticalMedian: number;
  target: number | null;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  if (!histogram.length) return null;

  const hasDual = Boolean(actualHistogram && actualHistogram.length === histogram.length);
  const maxCount = Math.max(
    ...histogram.map((b) => b.count),
    ...(hasDual && actualHistogram ? actualHistogram.map((b) => b.count) : [0]),
    1
  );

  const w = 660;
  const h = 245;
  const pad = { top: 28, right: 16, bottom: 42, left: 42 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;
  const slotW = innerW / histogram.length;
  const activeBin = hoveredIdx !== null ? histogram[hoveredIdx] : null;
  const activeActual = hoveredIdx !== null && hasDual && actualHistogram ? actualHistogram[hoveredIdx] : null;

  return (
    <div className="glass-panel p-5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">
            Projected Final Totals — Actual vs Hypothetical (1,000 Sims Each)
          </h3>
          <span className="text-[11px] text-amber-300/90">
            Hypothetical distribution — hover bars to inspect exact counts
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
            Actual Median: <strong className="stat-mono text-sky-300">{baselineMedian}</strong>
          </span>
          <span className="inline-flex items-center gap-1 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
            Hypothetical Median: <strong className="stat-mono text-emerald-300">{hypotheticalMedian}</strong>
          </span>
          {target !== null && (
            <span className="text-amber-300">Target: <strong className="stat-mono">{target}</strong></span>
          )}
        </div>
      </div>

      {/* Hover readout */}
      <div className="min-h-[22px] text-[11px] text-slate-400">
        {activeBin ? (
          <span className="stat-mono">
            Range <strong className="text-white">{activeBin.range}</strong> runs:{' '}
            {hasDual && activeActual && (
              <>
                Actual <strong className="text-sky-300">{activeActual.count}</strong> sims •{' '}
              </>
            )}
            Hypothetical <strong className="text-emerald-300">{activeBin.count}</strong> sims
          </span>
        ) : (
          <span>Move pointer across bins to compare actual vs hypothetical frequencies.</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label="Dual-series Monte Carlo distribution histogram comparing actual and hypothetical branches"
      >
        {[0, 0.5, 1].map((t) => {
          const y = pad.top + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={pad.left} y1={y} x2={w - pad.right} y2={y} stroke="rgba(255,255,255,0.06)" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                {Math.round(maxCount * t)}
              </text>
            </g>
          );
        })}

        {histogram.map((bin, idx) => {
          const xBase = pad.left + idx * slotW + 2;
          const usableW = Math.max(6, slotW - 4);
          const isHovered = hoveredIdx === idx;

          if (hasDual && actualHistogram) {
            const aBin = actualHistogram[idx];
            const barW = Math.max(3, usableW / 2 - 1);
            const aH = (aBin.count / maxCount) * innerH;
            const hH = (bin.count / maxCount) * innerH;

            return (
              <g
                key={bin.range}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={xBase - 1}
                  y={pad.top}
                  width={usableW + 2}
                  height={innerH}
                  fill={isHovered ? 'rgba(255,255,255,0.05)' : 'transparent'}
                  rx={4}
                />
                <rect
                  x={xBase}
                  y={pad.top + innerH - aH}
                  width={barW}
                  height={aH}
                  rx={3}
                  fill={isHovered ? '#7dd3fc' : 'rgba(56, 189, 248, 0.65)'}
                />
                <rect
                  x={xBase + barW + 2}
                  y={pad.top + innerH - hH}
                  width={barW}
                  height={hH}
                  rx={3}
                  fill={isHovered ? '#6ee7b7' : 'rgba(16, 185, 129, 0.85)'}
                />
                <text
                  x={xBase + usableW / 2}
                  y={h - 14}
                  textAnchor="middle"
                  fontSize="9"
                  fill={isHovered ? '#e2e8f0' : '#64748b'}
                >
                  {bin.start}
                </text>
              </g>
            );
          }

          const barH = (bin.count / maxCount) * innerH;
          const y = pad.top + innerH - barH;
          const containsMedian = hypotheticalMedian >= bin.start && hypotheticalMedian <= bin.end;
          return (
            <g
              key={bin.range}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={xBase}
                y={y}
                width={usableW}
                height={barH}
                rx={4}
                fill={containsMedian ? '#34d399' : isHovered ? '#6ee7b7' : 'rgba(16, 185, 129, 0.4)'}
              />
              <text
                x={xBase + usableW / 2}
                y={h - 14}
                textAnchor="middle"
                fontSize="9"
                fill="#64748b"
              >
                {bin.start}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
