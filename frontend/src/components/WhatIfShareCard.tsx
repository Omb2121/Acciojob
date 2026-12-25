import { forwardRef } from 'react';
import type { WhatIfResponse } from '../types';

/**
 * Broadcast-grade 1200x630 share card captured to crisp 2x PNG via html-to-image.
 * Uses explicit inline styles + pure inline SVG for rock-solid alignment, zero clipping,
 * and guaranteed cross-browser rasterization matching every real simulation figure.
 */
export const WhatIfShareCard = forwardRef<HTMLDivElement, { result: WhatIfResponse }>(
  function WhatIfShareCard({ result }, ref) {
    const f = result.forkedBall;
    const p = result.parameters;
    const snap = result.actualSnapshot;
    const actualHist = result.actualHistogram || [];
    const hypoHist = result.hypotheticalHistogram || result.histogram || [];
    const maxCount = Math.max(
      1,
      ...actualHist.map((b) => b.count),
      ...hypoHist.map((b) => b.count)
    );
    const barCount = Math.max(actualHist.length, hypoHist.length, 1);

    const delta = result.deltaVsBaseline.medianRuns;
    const deltaStr = `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} runs`;
    const isPositive = delta >= 0;
    const version = result.simulationVersion || result.reproducibility?.simulationVersion || 'v2.0.0';
    const seed = result.reproducibility?.seed ?? 'N/A';

    const userSituationChips: string[] = f
      ? [
          `Changed Ball #${f.seq} (Ov ${f.overDisplay})`,
          `${f.actualEventType.toUpperCase()} (+${f.actualTotalRuns}) → ${f.hypotheticalEventType.toUpperCase()} (+${f.hypotheticalTotalRuns})`,
          `${f.batter} vs ${f.bowler}`,
        ]
      : [
          `Scenario: ${result.scenarioLabel}`,
          p.aggressiveness !== undefined ? `Aggression ${p.aggressiveness}×` : '',
          p.wicketRisk !== undefined ? `Wkt Risk ${p.wicketRisk}×` : '',
          p.boundaryBoost !== undefined ? `Boundaries ${p.boundaryBoost}×` : '',
          p.pitchCondition ? `Pitch: ${p.pitchCondition}` : '',
          p.bowlingPlan ? `Bowling: ${p.bowlingPlan}` : '',
          p.extraWickets ? `+${p.extraWickets} Wkts` : '',
          p.runsDelta ? `${p.runsDelta > 0 ? '+' : ''}${p.runsDelta} Runs` : '',
          p.remainingOvers ? `${p.remainingOvers} Ov Left` : '',
        ].filter(Boolean);

    const insightExcerpt = String(result.aiExplanation || '')
      .replace(/^\[Hypothetical[^\]]*\]\s*/i, '')
      .trim()
      .slice(0, 175);

    return (
      <div
        ref={ref}
        style={{
          width: '1200px',
          height: '630px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '34px 40px 28px',
          position: 'relative',
          overflow: 'hidden',
          color: '#f1f5f9',
          backgroundColor: '#040812',
          backgroundImage:
            'radial-gradient(ellipse 60% 55% at 88% 8%, rgba(16,185,129,0.24), transparent 62%), radial-gradient(ellipse 52% 48% at 8% 92%, rgba(34,211,238,0.18), transparent 62%), linear-gradient(135deg, #040812 0%, #071326 54%, #051d1e 100%)',
          fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Top gradient bar */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '5px',
            background: 'linear-gradient(90deg, #34d399 0%, #22d3ee 58%, #fbbf24 100%)',
          }}
        />

        {/* ROW 1 — BRANDING & DISCLAIMER */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #34d399 0%, #14b8a6 55%, #22d3ee 100%)',
                boxShadow: '0 0 26px rgba(16,185,129,0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="26" height="26" viewBox="0 0 24 24" fill="#040812">
                <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, color: '#ffffff' }}>
                KRIK<span style={{ color: '#34d399' }}>BUZZ</span>{' '}
                <span style={{ color: '#67e8f9', fontSize: '18px', fontWeight: 700, letterSpacing: '0.12em' }}>LIVE</span>
              </div>
              <div style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#94a3b8', marginTop: '3px' }}>
                What-If Lab • {snap.battingTeam} vs {snap.bowlingTeam} • Match {result.matchId}
              </div>
            </div>
          </div>

          <div
            style={{
              border: '1.5px solid rgba(251,191,36,0.7)',
              backgroundColor: 'rgba(120,53,15,0.4)',
              borderRadius: '999px',
              padding: '8px 18px',
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: '#fde68a',
              whiteSpace: 'nowrap',
            }}
          >
            HYPOTHETICAL SIMULATION — NOT A REAL PREDICTION
          </div>
        </div>

        {/* ROW 2 — USER-ENTERED HYPOTHETICAL SITUATION BANNER */}
        <div
          style={{
            border: '1px solid rgba(52,211,153,0.38)',
            backgroundColor: 'rgba(4,12,24,0.72)',
            borderRadius: '16px',
            padding: '14px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#6ee7b7', marginBottom: '6px' }}>
              Hypothetical Situation Tested
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
              {userSituationChips.map((chip, idx) => (
                <span
                  key={idx}
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    color: idx === 1 && f ? '#a7f3d0' : '#f8fafc',
                    backgroundColor: idx === 1 && f ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.08)',
                    border: idx === 1 && f ? '1px solid rgba(52,211,153,0.55)' : '1px solid rgba(255,255,255,0.14)',
                    borderRadius: '8px',
                    padding: '4px 10px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>

          <div
            style={{
              textAlign: 'right',
              borderLeft: '1px solid rgba(255,255,255,0.12)',
              paddingLeft: '18px',
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#94a3b8' }}>
              Median Shift
            </div>
            <div
              style={{
                fontSize: '26px',
                fontWeight: 800,
                fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                color: isPositive ? '#34d399' : '#fb7185',
                lineHeight: 1.15,
              }}
            >
              {deltaStr}
            </div>
          </div>
        </div>

        {/* ROW 3 — TWO-COLUMN METRICS + SVG DISTRIBUTION CHART */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.08fr', gap: '20px', flex: 1, minHeight: 0, padding: '16px 0' }}>
          {/* Left: Actual vs Hypothetical + Stats + AI Insight */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              {/* Actual Branch Card */}
              <div
                style={{
                  border: '1px solid rgba(34,211,238,0.48)',
                  backgroundColor: 'rgba(8,47,73,0.36)',
                  borderRadius: '16px',
                  padding: '16px 18px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#67e8f9' }}>
                  Actual Branch
                </div>
                <div style={{ fontSize: '46px', fontWeight: 800, fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: '#ffffff', lineHeight: 1.1, marginTop: '4px' }}>
                  {result.baselineSummary.median}
                </div>
                <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '4px' }}>
                  median projected total
                </div>
                <div style={{ fontSize: '11px', fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: '#a5f3fc', marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '8px' }}>
                  Range: {result.baselineSummary.p10}–{result.baselineSummary.p90} · Mean {result.baselineSummary.mean}
                </div>
              </div>

              {/* Hypothetical Branch Card */}
              <div
                style={{
                  border: '1.5px solid rgba(52,211,153,0.62)',
                  backgroundColor: 'rgba(6,78,59,0.4)',
                  borderRadius: '16px',
                  padding: '16px 18px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#6ee7b7' }}>
                  Hypothetical Branch
                </div>
                <div style={{ fontSize: '46px', fontWeight: 800, fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: '#34d399', lineHeight: 1.1, marginTop: '4px' }}>
                  {result.hypotheticalSummary.median}
                </div>
                <div style={{ fontSize: '11px', color: '#d1fae5', marginTop: '4px' }}>
                  median projected total
                </div>
                <div style={{ fontSize: '11px', fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: '#a7f3d0', marginTop: '8px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '8px' }}>
                  Range: {result.hypotheticalSummary.p10}–{result.hypotheticalSummary.p90} · Mean {result.hypotheticalSummary.mean}
                </div>
              </div>
            </div>

            {/* Compact Probability Row */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '10px',
              }}
            >
              <div style={{ border: '1px solid rgba(255,255,255,0.1)', backgroundColor: 'rgba(4,8,18,0.6)', borderRadius: '12px', padding: '10px 14px' }}>
                <div style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: '#94a3b8' }}>Simulations</div>
                <div style={{ fontSize: '16px', fontWeight: 800, fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: '#ffffff', marginTop: '2px' }}>
                  {p.iterations.toLocaleString()} × 2
                </div>
              </div>
              <div style={{ border: '1px solid rgba(255,255,255,0.1)', backgroundColor: 'rgba(4,8,18,0.6)', borderRadius: '12px', padding: '10px 14px' }}>
                <div style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: '#94a3b8' }}>All-Out Prob</div>
                <div style={{ fontSize: '16px', fontWeight: 800, fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: '#fde68a', marginTop: '2px' }}>
                  {result.baselineSummary.allOutProbability}% → {result.hypotheticalSummary.allOutProbability}%
                </div>
              </div>
              <div style={{ border: '1px solid rgba(255,255,255,0.1)', backgroundColor: 'rgba(4,8,18,0.6)', borderRadius: '12px', padding: '10px 14px' }}>
                <div style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.14em', color: '#94a3b8' }}>
                  {snap.target !== null ? 'Chase Prob' : 'Beat Actual'}
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: '#67e8f9', marginTop: '2px' }}>
                  {snap.target !== null
                    ? `${result.baselineSummary.targetReachProbability ?? 0}% → ${result.hypotheticalSummary.targetReachProbability ?? 0}%`
                    : `${result.hypotheticalSummary.beatBaselineProbability ?? 0}%`}
                </div>
              </div>
            </div>

            {/* Concise AI Insight Excerpt */}
            <div
              style={{
                border: '1px solid rgba(255,255,255,0.09)',
                backgroundColor: 'rgba(4,8,18,0.58)',
                borderRadius: '12px',
                padding: '10px 14px',
              }}
            >
              <div style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#67e8f9', marginBottom: '3px' }}>
                Key Takeaway ({result.explanationSource === 'gemini' ? 'Gemini AI' : 'Calculated Summary'})
              </div>
              <div style={{ fontSize: '11.5px', lineHeight: 1.4, color: '#cbd5e1', overflow: 'hidden' }}>
                {insightExcerpt}{result.aiExplanation && result.aiExplanation.length > 175 ? '…' : ''}
              </div>
            </div>
          </div>

          {/* Right: Aligned Dual-Series SVG Histogram */}
          <div
            style={{
              border: '1px solid rgba(255,255,255,0.12)',
              backgroundColor: 'rgba(4,8,18,0.72)',
              borderRadius: '16px',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#34d399' }}>
                  Final Score Distribution
                </div>
                <div style={{ fontSize: '17px', fontWeight: 700, color: '#ffffff', marginTop: '2px' }}>
                  Actual vs Hypothetical ({p.iterations.toLocaleString()} Trials)
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '11px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                <span style={{ color: '#22d3ee' }}>■ Actual</span>
                <span style={{ color: '#34d399' }}>■ What-If</span>
              </div>
            </div>

            <svg viewBox="0 0 540 245" style={{ width: '100%', height: '245px', display: 'block' }}>
              {[0, 0.25, 0.5, 0.75, 1].map((g) => (
                <line
                  key={g}
                  x1="14"
                  x2="526"
                  y1={20 + g * 185}
                  y2={20 + g * 185}
                  stroke="rgba(148,163,184,0.16)"
                  strokeWidth="1"
                />
              ))}

              {Array.from({ length: barCount }).map((_, idx) => {
                const aCount = actualHist[idx]?.count || 0;
                const hCount = hypoHist[idx]?.count || 0;
                const aH = Math.max(2, (aCount / maxCount) * 180);
                const hH = Math.max(2, (hCount / maxCount) * 180);
                const slot = 504 / barCount;
                const xBase = 18 + idx * slot;
                const barW = Math.max(7, slot * 0.36);
                const label = hypoHist[idx]?.range || actualHist[idx]?.range || '';
                const showLabel = barCount <= 8 || idx % 2 === 0 || idx === barCount - 1;

                return (
                  <g key={idx}>
                    <rect
                      x={xBase}
                      y={205 - aH}
                      width={barW}
                      height={aH}
                      rx="3"
                      fill="rgba(34,211,238,0.68)"
                    />
                    <rect
                      x={xBase + barW + 2}
                      y={205 - hH}
                      width={barW}
                      height={hH}
                      rx="3"
                      fill="rgba(52,211,153,0.92)"
                    />
                    {showLabel && (
                      <text
                        x={xBase + barW}
                        y="228"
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

        {/* ROW 4 — FOOTER METADATA */}
        <div
          style={{
            borderTop: '1px solid rgba(255,255,255,0.1)',
            paddingTop: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: "'JetBrains Mono', ui-monospace, monospace",
            fontSize: '11px',
            color: '#94a3b8',
          }}
        >
          <div>
            SEED: <strong style={{ color: '#67e8f9' }}>#{seed}</strong>
            {'  •  '}
            ENGINE: <strong style={{ color: '#34d399' }}>{version}</strong>
            {'  •  '}
            SOURCE SEQ: <strong style={{ color: '#e2e8f0' }}>#{snap.sourceMatchSeq}</strong>
          </div>
          <div>
            krikbuzz-live • Real match history untouched (persisted: false)
          </div>
        </div>
      </div>
    );
  }
);
