import { useState } from 'react';
import { motion } from 'framer-motion';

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
  hypotheticalP10,
  hypotheticalP90,
  target,
  animKey,
}: {
  histogram: Bin[];
  actualHistogram?: Bin[];
  baselineMedian: number;
  hypotheticalMedian: number;
  hypotheticalP10?: number;
  hypotheticalP90?: number;
  target: number | null;
  animKey?: string | number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  if (!histogram.length) return null;

  const hasDual = Boolean(actualHistogram && actualHistogram.length === histogram.length);
  const totalHypo = histogram.reduce((s, b) => s + b.count, 0) || 1;
  const totalActual = hasDual && actualHistogram ? actualHistogram.reduce((s, b) => s + b.count, 0) || 1 : totalHypo;
  const maxCount = Math.max(
    ...histogram.map((b) => b.count),
    ...(hasDual && actualHistogram ? actualHistogram.map((b) => b.count) : [0]),
    1
  );

  const w = 660;
  const h = 250;
  const pad = { top: 28, right: 16, bottom: 42, left: 42 };
  const innerW = w - pad.left - pad.right;
  const innerH = h - pad.top - pad.bottom;
  const slotW = innerW / histogram.length;
  const activeBin = hoveredIdx !== null ? histogram[hoveredIdx] : null;
  const activeActual = hoveredIdx !== null && hasDual && actualHistogram ? actualHistogram[hoveredIdx] : null;

  const minVal = histogram[0].start;
  const maxVal = histogram[histogram.length - 1].end;
  const span = Math.max(1, maxVal - minVal);
  const xForScore = (score: number) => pad.left + Math.min(1, Math.max(0, (score - minVal) / span)) * innerW;

  return (
    <div className="broadcast-panel p-5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-white">
            Animated Monte Carlo Probability Distribution
          </h3>
          <span className="text-[11px] text-amber-300/90">
            Hypothetical comparison (1,000 trials per branch) — hover bars for exact probabilities
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
            Actual Median: <strong className="stat-mono text-cyan-300">{baselineMedian}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
            Hypothetical Median: <strong className="stat-mono text-emerald-300">{hypotheticalMedian}</strong>
          </span>
          {typeof hypotheticalP10 === 'number' && typeof hypotheticalP90 === 'number' && (
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <span className="h-2.5 w-2.5 rounded-sm border border-emerald-400/70 bg-emerald-400/15" />
              P10–P90: <strong className="stat-mono text-emerald-200">{hypotheticalP10}–{hypotheticalP90}</strong>
            </span>
          )}
          {target !== null && (
            <span className="text-amber-300">Target: <strong className="stat-mono">{target}</strong></span>
          )}
        </div>
      </div>

      {/* Hover readout */}
      <div className="min-h-[22px] text-[11px] text-slate-300 stat-mono">
        {activeBin ? (
          <span>
            <strong className="text-white">{activeBin.range} runs</strong> —{' '}
            {hasDual && activeActual && (
              <>
                Actual <strong className="text-cyan-300">{activeActual.count}</strong> ({((activeActual.count / totalActual) * 100).toFixed(1)}%) ·{' '}
              </>
            )}
            Hypothetical <strong className="text-emerald-300">{activeBin.count}</strong> ({((activeBin.count / totalHypo) * 100).toFixed(1)}%)
          </span>
        ) : (
          <span className="text-slate-400">Move pointer over any bin to inspect exact simulation counts and probabilities.</span>
        )}
      </div>

      <svg
        key={animKey ?? `${baselineMedian}-${hypotheticalMedian}`}
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto"
        role="img"
        aria-label="Animated dual-series Monte Carlo probability distribution comparing actual and hypothetical branches"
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
            const baseY = pad.top + innerH;

            return (
              <g
                key={bin.range}
                tabIndex={0}
                role="button"
                aria-label={`${bin.range} runs: ${bin.count} hypothetical simulations`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  x={xBase - 1}
                  y={pad.top}
                  width={usableW + 2}
                  height={innerH}
                  fill={isHovered ? 'rgba(255,255,255,0.05)' : 'transparent'}
                  rx={4}
                />
                <motion.rect
                  x={xBase}
                  width={barW}
                  rx={3}
                  fill={isHovered ? '#67e8f9' : 'rgba(34, 211, 238, 0.65)'}
                  initial={{ y: baseY, height: 0 }}
                  animate={{ y: baseY - aH, height: aH }}
                  transition={{ duration: 0.42, delay: idx * 0.025, ease: [0.16, 1, 0.3, 1] }}
                />
                <motion.rect
                  x={xBase + barW + 2}
                  width={barW}
                  rx={3}
                  fill={isHovered ? '#6ee7b7' : 'rgba(16, 185, 129, 0.88)'}
                  initial={{ y: baseY, height: 0 }}
                  animate={{ y: baseY - hH, height: hH }}
                  transition={{ duration: 0.45, delay: idx * 0.025 + 0.05, ease: [0.16, 1, 0.3, 1] }}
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
          const baseY = pad.top + innerH;
          const containsMedian = hypotheticalMedian >= bin.start && hypotheticalMedian <= bin.end;
          return (
            <g
              key={bin.range}
              tabIndex={0}
              role="button"
              aria-label={`${bin.range} runs: ${bin.count} simulations`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              className="cursor-pointer focus:outline-none"
            >
              <motion.rect
                x={xBase}
                width={usableW}
                rx={4}
                fill={containsMedian ? '#34d399' : isHovered ? '#6ee7b7' : 'rgba(16, 185, 129, 0.42)'}
                initial={{ y: baseY, height: 0 }}
                animate={{ y: baseY - barH, height: barH }}
                transition={{ duration: 0.42, delay: idx * 0.025 }}
              />
              <text x={xBase + usableW / 2} y={h - 14} textAnchor="middle" fontSize="9" fill="#64748b">
                {bin.start}
              </text>
            </g>
          );
        })}

        {/* Shaded P10-P90 confidence range band for hypothetical branch */}
        {typeof hypotheticalP10 === 'number' && typeof hypotheticalP90 === 'number' && (
          <g aria-hidden="true">
            <rect
              x={xForScore(hypotheticalP10)}
              y={pad.top}
              width={Math.max(2, xForScore(hypotheticalP90) - xForScore(hypotheticalP10))}
              height={innerH}
              fill="rgba(16, 185, 129, 0.08)"
            />
            <line
              x1={xForScore(hypotheticalP10)}
              y1={pad.top}
              x2={xForScore(hypotheticalP10)}
              y2={pad.top + innerH}
              stroke="rgba(52, 211, 153, 0.55)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <text x={xForScore(hypotheticalP10)} y={pad.top - 8} textAnchor="middle" fontSize="9" fill="#6ee7b7">
              P10
            </text>
            <line
              x1={xForScore(hypotheticalP90)}
              y1={pad.top}
              x2={xForScore(hypotheticalP90)}
              y2={pad.top + innerH}
              stroke="rgba(52, 211, 153, 0.55)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <text x={xForScore(hypotheticalP90)} y={pad.top - 8} textAnchor="middle" fontSize="9" fill="#6ee7b7">
              P90
            </text>
          </g>
        )}

        {/* Median marker lines */}
        <line
          x1={xForScore(baselineMedian)}
          y1={pad.top}
          x2={xForScore(baselineMedian)}
          y2={pad.top + innerH}
          stroke="#22d3ee"
          strokeWidth="1.8"
          strokeDasharray="4 3"
        />
        <line
          x1={xForScore(hypotheticalMedian)}
          y1={pad.top}
          x2={xForScore(hypotheticalMedian)}
          y2={pad.top + innerH}
          stroke="#34d399"
          strokeWidth="1.8"
          strokeDasharray="4 3"
        />
        {target !== null && target >= minVal && target <= maxVal && (
          <line
            x1={xForScore(target)}
            y1={pad.top}
            x2={xForScore(target)}
            y2={pad.top + innerH}
            stroke="#fbbf24"
            strokeWidth="1.6"
          />
        )}
      </svg>
    </div>
  );
}
