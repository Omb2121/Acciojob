import { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Radio, Target, User, X } from 'lucide-react';
import { gsap, useGSAP } from '../lib/gsap';
import type { BallRecord, MatchSummary, ScorecardData } from '../types';

// Deterministic illustrative wagon-wheel direction vector seeded from seq & event type
// (explicitly NOT real Hawkeye ball-tracking coordinates)
function getShotVector(ball: BallRecord) {
  const angleDeg = ((ball.seq * 137.508) % 320) + 20;
  const rad = (angleDeg * Math.PI) / 180;
  const cx = 210;
  const cy = 152;

  let radius = 48;
  let color = '#94a3b8';
  let label = 'DOT';

  switch (ball.eventType) {
    case 'six':
      radius = 152;
      color = '#34d399';
      label = 'SIX • OVER THE ROPE';
      break;
    case 'four':
      radius = 138;
      color = '#22d3ee';
      label = 'FOUR • BOUNDARY';
      break;
    case 'wicket':
      radius = 18;
      color = '#fb7185';
      label = `WICKET • ${(ball.wicketKind || 'OUT').toUpperCase()}`;
      break;
    case 'wide':
      return {
        x1: 210,
        y1: 222,
        x2: 242,
        y2: 146,
        angleDeg: 35,
        color: '#fbbf24',
        label: `WIDE +${ball.totalRuns}`,
        isBoundary: false,
      };
    case 'noball':
      return {
        x1: 210,
        y1: 222,
        x2: 210 + Math.cos(rad) * 65,
        y2: 152 + Math.sin(rad) * 65,
        angleDeg,
        color: '#fbbf24',
        label: `NO BALL +${ball.totalRuns}`,
        isBoundary: false,
      };
    case 'bye':
    case 'legbye':
      return {
        x1: 210,
        y1: 152,
        x2: 210 + Math.cos(rad) * 32,
        y2: 122,
        angleDeg,
        color: '#cbd5e1',
        label: `${ball.eventType.toUpperCase()} +${ball.extraRuns}`,
        isBoundary: false,
      };
    case 'run':
      radius = ball.batRuns >= 2 ? 96 : 64;
      color = '#e2e8f0';
      label = `${ball.batRuns} RUN${ball.batRuns > 1 ? 'S' : ''}`;
      break;
    default:
      radius = 30;
      color = '#64748b';
      label = 'DOT BALL';
  }

  const x2 = cx + Math.cos(rad) * radius;
  const y2 = cy + Math.sin(rad) * (radius * 0.86);

  return {
    x1: cx,
    y1: cy,
    x2: Math.max(24, Math.min(396, x2)),
    y2: Math.max(24, Math.min(316, y2)),
    angleDeg,
    color,
    label,
    isBoundary: ball.eventType === 'four' || ball.eventType === 'six',
  };
}

// Phase-aware fielding presets (smoothly transitioned when over crosses powerplay/middle/death)
const FIELD_PRESETS = {
  powerplay: [
    { x: 146, y: 122 },
    { x: 274, y: 122 },
    { x: 132, y: 184 },
    { x: 288, y: 184 },
    { x: 162, y: 230 },
    { x: 258, y: 230 },
    { x: 210, y: 88 },
    { x: 108, y: 152 },
  ],
  middle: [
    { x: 118, y: 110 },
    { x: 300, y: 112 },
    { x: 95, y: 192 },
    { x: 325, y: 190 },
    { x: 145, y: 262 },
    { x: 278, y: 262 },
    { x: 210, y: 66 },
    { x: 64, y: 152 },
  ],
  death: [
    { x: 92, y: 92 },
    { x: 328, y: 92 },
    { x: 64, y: 198 },
    { x: 356, y: 198 },
    { x: 128, y: 282 },
    { x: 294, y: 282 },
    { x: 210, y: 42 },
    { x: 46, y: 148 },
  ],
};

function boundaryArcPath(angleDeg: number) {
  const start = ((angleDeg - 18) * Math.PI) / 180;
  const end = ((angleDeg + 18) * Math.PI) / 180;
  const cx = 210;
  const cy = 170;
  const rx = 178;
  const ry = 142;
  const x1 = cx + Math.cos(start) * rx;
  const y1 = cy + Math.sin(start) * ry;
  const x2 = cx + Math.cos(end) * rx;
  const y2 = cy + Math.sin(end) * ry;
  return `M ${x1} ${y1} A ${rx} ${ry} 0 0 1 ${x2} ${y2}`;
}

export function CricketField2D({
  match,
  balls,
  scorecard = null,
  selectedBallOverride = null,
}: {
  match: MatchSummary;
  balls: BallRecord[];
  scorecard?: ScorecardData | null;
  selectedBallOverride?: BallRecord | null;
}) {
  const inn = match.activeInnings;
  const recentBalls = useMemo(
    () => balls.filter((b) => (b.seasonRound ?? match.seasonRound) === match.seasonRound).slice(0, 8),
    [balls, match.seasonRound]
  );

  const [pinnedSeq, setPinnedSeq] = useState<number | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<'striker' | 'nonStriker' | 'bowler' | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const shotGroupRef = useRef<SVGGElement | null>(null);

  const activeBall = selectedBallOverride || recentBalls.find((b) => b.seq === pinnedSeq) || recentBalls[0] || null;
  const shot = activeBall ? getShotVector(activeBall) : null;

  // GSAP SVG delivery replay timeline (bowling path -> shot trail -> boundary ring / wicket burst)
  useGSAP(
    () => {
      const grp = shotGroupRef.current;
      if (!grp || !activeBall || !shot) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const bowlLine = grp.querySelector<SVGLineElement>('[data-gsap="bowl-line"]');
        const shotLine = grp.querySelector<SVGLineElement>('[data-gsap="shot-line"]');
        const ballDot = grp.querySelector<SVGCircleElement>('[data-gsap="ball-dot"]');
        const ring = grp.querySelector<SVGCircleElement>('[data-gsap="ring"]');

        const tl = gsap.timeline();
        if (bowlLine) {
          const len = bowlLine.getTotalLength?.() || 70;
          tl.fromTo(bowlLine, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.24, ease: 'power1.out' });
        }
        if (shotLine) {
          const len = shotLine.getTotalLength?.() || 120;
          tl.fromTo(shotLine, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.42, ease: 'power3.out' }, '-=0.04');
        }
        if (ballDot) {
          tl.fromTo(ballDot, { attr: { cx: shot.x1, cy: shot.y1 }, opacity: 1 }, { attr: { cx: shot.x2, cy: shot.y2 }, opacity: 0.15, duration: 0.42, ease: 'power3.out' }, '<');
        }
        if (ring) {
          tl.fromTo(
            ring,
            { attr: { r: 6 }, opacity: 0.95 },
            { attr: { r: activeBall.eventType === 'six' ? 46 : 30 }, opacity: 0, duration: 0.72, ease: 'power2.out' },
            '-=0.14'
          );
        }
      });
      return () => mm.revert();
    },
    { scope: svgRef, dependencies: [activeBall?.seq] }
  );

  const overNum = activeBall?.overNumber ?? inn?.currentOverNumber ?? 1;
  const maxOvers = match.maxOvers || 20;
  const phase: keyof typeof FIELD_PRESETS =
    overNum <= Math.min(6, Math.ceil(maxOvers * 0.3))
      ? 'powerplay'
      : overNum >= maxOvers - Math.min(4, Math.ceil(maxOvers * 0.2))
      ? 'death'
      : 'middle';

  const fielders = FIELD_PRESETS[phase];
  const strikerName = activeBall?.striker || inn?.striker || 'Striker';
  const nonStrikerName = activeBall?.nonStriker || inn?.nonStriker || 'Non-Striker';
  const bowlerName = activeBall?.bowler || inn?.currentBowler || 'Bowler';

  const innCard = scorecard?.innings?.find((i) => i.number === (activeBall?.innings ?? inn?.number ?? 1));
  const strikerStat = innCard?.batters?.find((b) => b.name === strikerName);
  const nonStrikerStat = innCard?.batters?.find((b) => b.name === nonStrikerName);
  const bowlerStat = innCard?.bowlers?.find((b) => b.name === bowlerName);

  return (
    <div className="broadcast-panel overflow-hidden">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-stadium-950/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-sm font-bold tracking-tight text-white">
            Interactive 2D Stadium
          </h3>
          <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-cyan-300">
            {phase}
          </span>
        </div>
        {activeBall ? (
          <span
            className="stat-mono inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold tracking-wider"
            style={{ color: shot?.color }}
          >
            <Radio className="h-3 w-3" />
            #{activeBall.seq} · {shot?.label}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">Awaiting delivery...</span>
        )}
      </div>

      {/* SVG Stadium */}
      <div className="relative bg-gradient-to-b from-[#04111a] via-[#051a1c] to-[#040c16] p-3 sm:p-4">
        <svg
          ref={svgRef}
          viewBox="0 0 420 340"
          className="mx-auto block w-full max-w-[440px] h-auto"
          role="img"
          aria-label="Interactive 2D cricket stadium showing fielding ring, pitch, players, and illustrative shot direction"
        >
          <defs>
            <radialGradient id="turfGrad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#0f3d2e" />
              <stop offset="65%" stopColor="#08241d" />
              <stop offset="100%" stopColor="#041313" />
            </radialGradient>
            <radialGradient id="floodGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </radialGradient>
          </defs>

          <ellipse cx="210" cy="170" rx="194" ry="156" fill="#030a12" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
          <ellipse cx="210" cy="170" rx="178" ry="142" fill="url(#turfGrad)" stroke="rgba(52,211,153,0.45)" strokeWidth="2" />
          <ellipse cx="210" cy="170" rx="146" ry="116" fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth="20" />
          <ellipse cx="210" cy="170" rx="108" ry="86" fill="none" stroke="rgba(52,211,153,0.3)" strokeWidth="1.2" strokeDasharray="5 5" />
          <ellipse cx="210" cy="170" rx="178" ry="142" fill="url(#floodGlow)" />

          {/* Boundary zone highlight arc for real four / six deliveries */}
          <AnimatePresence>
            {activeBall && shot && shot.isBoundary && (
              <motion.path
                key={`arc-${activeBall.seq}`}
                d={boundaryArcPath(shot.angleDeg)}
                fill="none"
                stroke={shot.color}
                strokeWidth="6"
                strokeLinecap="round"
                initial={{ opacity: 0, pathLength: 0 }}
                animate={{ opacity: [0.95, 0.45, 0.85], pathLength: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.65, ease: 'easeOut' }}
              />
            )}
          </AnimatePresence>

          {/* 22-yard pitch strip */}
          <rect x="193" y="132" width="34" height="76" rx="4" fill="#c7b08b" fillOpacity="0.24" stroke="rgba(245,222,179,0.4)" strokeWidth="1" />
          <line x1="189" y1="145" x2="231" y2="145" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          <line x1="189" y1="195" x2="231" y2="195" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          <g fill="#f8fafc">
            <rect x="206" y="139" width="2" height="5" />
            <rect x="209" y="139" width="2" height="5" />
            <rect x="212" y="139" width="2" height="5" />
            <rect x="206" y="196" width="2" height="5" />
            <rect x="209" y="196" width="2" height="5" />
            <rect x="212" y="196" width="2" height="5" />
          </g>

          {/* Smooth phase-based fielding position transitions */}
          {fielders.map((p, i) => (
            <motion.circle
              key={`fielder-${i}`}
              initial={false}
              animate={{ cx: p.x, cy: p.y }}
              transition={{ type: 'spring', stiffness: 110, damping: 20 }}
              r="3.8"
              fill="rgba(34,211,238,0.65)"
              stroke="#040812"
              strokeWidth="1.1"
            />
          ))}

          {/* GSAP-animated delivery trajectory (no competing Framer Motion on same SVG nodes) */}
          {activeBall && shot && (
            <g ref={shotGroupRef} key={activeBall.seq}>
              {(shot.isBoundary || activeBall.eventType === 'wicket') && (
                <circle
                  data-gsap="ring"
                  cx={activeBall.eventType === 'wicket' ? 210 : shot.x2}
                  cy={activeBall.eventType === 'wicket' ? 142 : shot.y2}
                  r="6"
                  fill="none"
                  stroke={shot.color}
                  strokeWidth="2.5"
                />
              )}

              {activeBall.eventType === 'wicket' && (
                <g>
                  <motion.rect
                    x="205" y="136" width="5" height="1.8" rx="0.8" fill="#fef08a"
                    initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                    animate={{ x: -16, y: -18, rotate: -140, opacity: 0 }}
                    transition={{ duration: 0.68, delay: 0.16, ease: 'easeOut' }}
                    style={{ transformOrigin: '207.5px 136.9px' }}
                  />
                  <motion.rect
                    x="210" y="136" width="5" height="1.8" rx="0.8" fill="#fef08a"
                    initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                    animate={{ x: 18, y: -20, rotate: 145, opacity: 0 }}
                    transition={{ duration: 0.72, delay: 0.16, ease: 'easeOut' }}
                    style={{ transformOrigin: '212.5px 136.9px' }}
                  />
                </g>
              )}

              <line
                data-gsap="bowl-line"
                x1="210" y1="214" x2="210" y2="147"
                stroke="rgba(255,255,255,0.45)" strokeWidth="1.5"
              />

              {activeBall.eventType !== 'wicket' && (
                <>
                  <line
                    data-gsap="shot-line"
                    x1={shot.x1} y1={shot.y1} x2={shot.x2} y2={shot.y2}
                    stroke={shot.color} strokeWidth={shot.isBoundary ? 3.2 : 2.2} strokeLinecap="round"
                  />
                  <circle
                    data-gsap="ball-dot"
                    cx={shot.x1} cy={shot.y1}
                    r="3.5" fill="#fef08a" stroke="#040812" strokeWidth="1"
                  />
                </>
              )}

              <circle
                cx={activeBall.eventType === 'wicket' ? 210 : shot.x2}
                cy={activeBall.eventType === 'wicket' ? 142 : shot.y2}
                r={shot.isBoundary ? 7 : 5}
                fill={shot.color}
                stroke="#040812"
                strokeWidth="1.8"
              />
            </g>
          )}

          {/* Interactive Clickable Player Markers */}
          <g>
            <circle cx="210" cy="116" r="4" fill="#38bdf8" stroke="#040812" strokeWidth="1" />
            <text x="210" y="106" textAnchor="middle" fontSize="8" fill="#7dd3fc" fontWeight="600">WK</text>

            {/* Striker */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Inspect striker ${strikerName}`}
              onClick={() => setSelectedPlayer((p) => (p === 'striker' ? null : 'striker'))}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedPlayer('striker'); }}
              className="cursor-pointer"
            >
              <circle cx="210" cy="150" r="8" fill="transparent" />
              <circle cx="210" cy="150" r="6" fill="#34d399" stroke={selectedPlayer === 'striker' ? '#ffffff' : '#040812'} strokeWidth="1.8" />
              <text x="210" y="166" textAnchor="middle" fontSize="9" fill="#ecfdf5" fontWeight="700">
                {strikerName} *
              </text>
            </g>

            {/* Non-striker */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Inspect non-striker ${nonStrikerName}`}
              onClick={() => setSelectedPlayer((p) => (p === 'nonStriker' ? null : 'nonStriker'))}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedPlayer('nonStriker'); }}
              className="cursor-pointer"
            >
              <circle cx="198" cy="193" r="8" fill="transparent" />
              <circle cx="198" cy="193" r="4.8" fill="#cbd5e1" stroke={selectedPlayer === 'nonStriker' ? '#34d399' : '#040812'} strokeWidth="1.4" />
            </g>

            {/* Bowler */}
            <g
              role="button"
              tabIndex={0}
              aria-label={`Inspect bowler ${bowlerName}`}
              onClick={() => setSelectedPlayer((p) => (p === 'bowler' ? null : 'bowler'))}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedPlayer('bowler'); }}
              className="cursor-pointer"
            >
              <circle cx="210" cy="222" r="8" fill="transparent" />
              <circle cx="210" cy="222" r="5.5" fill="#fbbf24" stroke={selectedPlayer === 'bowler' ? '#ffffff' : '#040812'} strokeWidth="1.6" />
              <text x="210" y="238" textAnchor="middle" fontSize="9" fill="#fde68a" fontWeight="700">
                {bowlerName}
              </text>
            </g>
          </g>
        </svg>

        {/* Interactive Player Info Card (real scorecard stats) */}
        <AnimatePresence>
          {selectedPlayer && (
            <motion.div
              key={selectedPlayer}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-stadium-950/90 px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <User className="h-4 w-4 shrink-0 text-emerald-400" />
                {selectedPlayer === 'bowler' ? (
                  <div className="min-w-0">
                    <div className="font-bold text-amber-200 truncate">{bowlerName} (Bowler)</div>
                    <div className="stat-mono text-[11px] text-slate-300">
                      {bowlerStat
                        ? `${bowlerStat.wickets}/${bowlerStat.runsConceded} (${bowlerStat.overs} ov) · Econ ${bowlerStat.economy.toFixed(2)}`
                        : 'Stats syncing from scorecard...'}
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <div className="font-bold text-emerald-200 truncate">
                      {selectedPlayer === 'striker' ? `${strikerName} *` : nonStrikerName}
                    </div>
                    <div className="stat-mono text-[11px] text-slate-300">
                      {(selectedPlayer === 'striker' ? strikerStat : nonStrikerStat)
                        ? (() => {
                            const st = selectedPlayer === 'striker' ? strikerStat! : nonStrikerStat!;
                            return `${st.runs} (${st.balls}) · ${st.fours}×4 ${st.sixes}×6 · SR ${st.strikeRate.toFixed(1)}`;
                          })()
                        : 'Stats syncing from scorecard...'}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Close player info card"
                onClick={() => setSelectedPlayer(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Honest illustrative tracking disclaimer */}
        <p className="mt-2 text-center text-[10px] text-slate-400">
          Illustrative shot-direction replay from real delivery events (tap players for live stats; not Hawkeye tracking coordinates).
        </p>
      </div>

      {/* Clickable recent deliveries replay strip */}
      <div className="border-t border-white/10 bg-stadium-950/70 px-4 py-3 space-y-2">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-slate-400">
          <span>Replay Delivery Vector</span>
          {pinnedSeq !== null && !selectedBallOverride && (
            <button
              type="button"
              onClick={() => setPinnedSeq(null)}
              className="font-semibold text-emerald-400 hover:underline"
            >
              Follow latest
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {recentBalls.length === 0 ? (
            <span className="text-xs text-slate-400">No deliveries yet.</span>
          ) : (
            recentBalls.map((b) => {
              const selected = activeBall?.seq === b.seq;
              const chip =
                b.eventType === 'wicket'
                  ? 'W'
                  : b.eventType === 'wide'
                  ? 'WD'
                  : b.eventType === 'noball'
                  ? 'NB'
                  : String(b.totalRuns);
              return (
                <button
                  key={b.seq}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPinnedSeq(b.seq)}
                  className={`stat-mono min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                    selected
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-glow-sm'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                  }`}
                >
                  #{b.seq} · {chip}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
