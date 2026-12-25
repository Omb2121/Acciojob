import { forwardRef } from 'react';
import { Zap } from 'lucide-react';
import type { WhatIfResponse } from '../types';

/**
 * Deterministic 1200x630 broadcast share card rendered off-screen and exported via html-to-image.
 * Uses pure HTML + inline SVG bars so fonts, layout, and chart labels rasterize crisply with zero canvas taint.
 */
export const WhatIfShareCard = forwardRef<HTMLDivElement, { result: WhatIfResponse }>(
  function WhatIfShareCard({ result }, ref) {
    const f = result.forkedBall;
    const actualHist = result.actualHistogram || [];
    const hypoHist = result.hypotheticalHistogram || result.histogram || [];
    const maxCount = Math.max(
      1,
      ...actualHist.map((b) => b.count),
      ...hypoHist.map((b) => b.count)
    );
    const barCount = Math.max(actualHist.length, hypoHist.length, 1);
    const delta = result.deltaVsBaseline.medianRuns;
    const deltaStr = `${delta >= 0 ? '+' : ''}${delta} runs`;
    const version = result.simulationVersion || result.reproducibility?.simulationVersion || 'v2.0.0';
    const seed = result.reproducibility?.seed ?? 'N/A';

    return (
      <div
        ref={ref}
        style={{
          width: '1200px',
          height: '630px',
          background:
            'radial-gradient(ellipse 65% 55% at 88% 12%, rgba(16,185,129,0.22), transparent 60%), radial-gradient(ellipse 55% 45% at 10% 90%, rgba(34,211,238,0.16), transparent 60%), linear-gradient(135deg, #040812 0%, #071326 55%, #051c1d 100%)',
          fontFamily: "'Inter', 'Space Grotesk', system-ui, sans-serif",
        }}
        className="relative flex flex-col justify-between overflow-hidden p-10 text-slate-100"
      >
        {/* Top Accent Edge */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '5px',
            background: 'linear-gradient(90deg, #34d399 0%, #22d3ee 60%, #fbbf24 100%)',
          }}
        />

        {/* Header: Brand + Hypothetical Disclaimer Pill */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div
              style={{
                background: 'linear-gradient(135deg, #34d399, #22d3ee)',
                boxShadow: '0 0 28px rgba(16,185,129,0.55)',
              }}
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-[#040812]"
            >
              <Zap className="h-7 w-7 fill-current" />
            </div>
            <div>
              <div className="text-2xl font-extrabold tracking-tight text-white">
                KRIK<span className="text-emerald-400">BUZZ</span>{' '}
                <span className="text-cyan-300">LIVE</span>
              </div>
              <div className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">
                What-If Monte Carlo Lab • Reproducible Share Card
              </div>
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid rgba(251,191,36,0.65)',
              backgroundColor: 'rgba(120,53,15,0.38)',
            }}
            className="rounded-full px-5 py-2 text-xs font-extrabold uppercase tracking-[0.16em] text-amber-200"
          >
            HYPOTHETICAL SIMULATION — NOT A REAL PREDICTION
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-12 items-stretch gap-7 my-auto pt-4">
          {/* Left: Delivery & Median Projections */}
          <div className="col-span-6 flex flex-col justify-between gap-4">
            <div
              style={{ border: '1px solid rgba(255,255,255,0.12)', backgroundColor: 'rgba(4,8,18,0.62)' }}
              className="rounded-2xl p-5"
            >
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                {f ? `Forked Delivery • Match ${result.matchId} • Seq #${f.seq}` : `Scenario • Match ${result.matchId}`}
              </div>
              {f ? (
                <>
                  <div className="mt-2 text-2xl font-bold text-white">
                    Ov {f.overDisplay} — {f.batter}{' '}
                    <span className="text-base font-medium text-slate-400">vs {f.bowler}</span>
                  </div>
                  <div className="mt-4 flex items-center gap-3 text-sm font-bold uppercase">
                    <span className="rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-3.5 py-1.5 text-cyan-200">
                      Actual: {f.actualEventType} (+{f.actualTotalRuns})
                    </span>
                    <span className="text-slate-400">→</span>
                    <span className="rounded-xl border border-emerald-400/60 bg-emerald-500/20 px-3.5 py-1.5 text-emerald-200">
                      What-If: {f.hypotheticalEventType} (+{f.hypotheticalTotalRuns})
                    </span>
                  </div>
                </>
              ) : (
                <div className="mt-2 text-2xl font-bold text-white">{result.scenarioLabel}</div>
              )}
            </div>

            {/* Median Comparison Boxes */}
            <div className="grid grid-cols-2 gap-4">
              <div
                style={{ border: '1px solid rgba(34,211,238,0.45)', backgroundColor: 'rgba(8,51,68,0.38)' }}
                className="rounded-2xl p-5"
              >
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-300">
                  Actual Median
                </div>
                <div className="mt-1 font-mono text-5xl font-extrabold text-white">
                  {Math.round(result.baselineSummary.median)}
                </div>
                <div className="mt-1 font-mono text-xs text-cyan-200/80">
                  P10–P90: {Math.round(result.baselineSummary.p10)}–{Math.round(result.baselineSummary.p90)}
                </div>
              </div>

              <div
                style={{ border: '1px solid rgba(52,211,153,0.55)', backgroundColor: 'rgba(6,78,59,0.38)' }}
                className="rounded-2xl p-5"
              >
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-300">
                  Hypothetical Median
                </div>
                <div className="mt-1 font-mono text-5xl font-extrabold text-emerald-300">
                  {Math.round(result.hypotheticalSummary.median)}
                </div>
                <div className="mt-1 font-mono text-xs text-emerald-200/90">
                  Shift: <strong>{deltaStr}</strong> • P10–P90: {Math.round(result.hypotheticalSummary.p10)}–{Math.round(result.hypotheticalSummary.p90)}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Crisp Inline SVG Dual Distribution Chart */}
          <div
            style={{ border: '1px solid rgba(255,255,255,0.12)', backgroundColor: 'rgba(4,8,18,0.68)' }}
            className="col-span-6 flex flex-col justify-between rounded-2xl p-6"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                  Score Distribution ({result.parameters.iterations.toLocaleString()} × 2 Trials)
                </div>
                <div className="text-lg font-bold text-white">Actual vs Hypothetical Projections</div>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-semibold">
                <span className="text-cyan-300">■ Actual</span>
                <span className="text-emerald-300">■ What-If</span>
              </div>
            </div>

            <svg viewBox="0 0 500 225" className="w-full h-[225px] mt-2">
              {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                <line
                  key={g}
                  x1="12"
                  x2="488"
                  y1={20 + g * 165}
                  y2={20 + g * 165}
                  stroke="rgba(148,163,184,0.16)"
                  strokeWidth="1"
                />
              ))}

              {Array.from({ length: barCount }).map((_, idx) => {
                const aCount = actualHist[idx]?.count || 0;
                const hCount = hypoHist[idx]?.count || 0;
                const aH = Math.max(2, (aCount / maxCount) * 160);
                const hH = Math.max(2, (hCount / maxCount) * 160);
                const slot = 468 / barCount;
                const xBase = 16 + idx * slot;
                const barW = Math.max(6, slot * 0.36);
                const label = hypoHist[idx]?.range || actualHist[idx]?.range || '';
                const showLabel = barCount <= 8 || idx % 2 === 0 || idx === barCount - 1;

                return (
                  <g key={idx}>
                    <rect
                      x={xBase}
                      y={185 - aH}
                      width={barW}
                      height={aH}
                      rx="3"
                      fill="rgba(34,211,238,0.65)"
                    />
                    <rect
                      x={xBase + barW + 2}
                      y={185 - hH}
                      width={barW}
                      height={hH}
                      rx="3"
                      fill="rgba(52,211,153,0.9)"
                    />
                    {showLabel && (
                      <text
                        x={xBase + barW}
                        y="208"
                        textAnchor="middle"
                        fill="#94a3b8"
                        fontSize="11"
                        fontFamily="monospace"
                      >
                        {label.split('-')[0]}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Footer Metadata Bar */}
        <div
          style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}
          className="flex items-center justify-between pt-4 font-mono text-xs text-slate-300"
        >
          <div>
            SEED: <strong className="text-cyan-300">#{seed}</strong> &nbsp;•&nbsp; ENGINE:{' '}
            <strong className="text-emerald-300">{version}</strong> &nbsp;•&nbsp; SIMULATIONS:{' '}
            <strong className="text-white">{result.parameters.iterations.toLocaleString()} × 2</strong>
          </div>
          <div className="text-slate-400">
            Real match data immutable (persisted: false)
          </div>
        </div>
      </div>
    );
  }
);
