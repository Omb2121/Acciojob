import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Radio, Target } from 'lucide-react';
import type { BallRecord, MatchSummary } from '../types';

// Deterministic wagon-wheel target angle from ball sequence number & outcome
// (visualizes real delivery type without inventing fake Hawkeye coordinates)
function getShotVector(ball: BallRecord) {
  const angle = ((ball.seq * 137.508) % 320) + 20; // golden-angle spread around the ground
  const rad = (angle * Math.PI) / 180;
  const cx = 210;
  const cy = 152; // batter end of pitch

  let radius = 48;
  let color = '#94a3b8';
  let label = 'DOT';
  let ringColor = 'rgba(148,163,184,0.25)';

  switch (ball.eventType) {
    case 'six':
      radius = 152;
      color = '#34d399';
      ringColor = 'rgba(52,211,153,0.45)';
      label = 'SIX • OVER THE ROPE';
      break;
    case 'four':
      radius = 136;
      color = '#22d3ee';
      ringColor = 'rgba(34,211,238,0.4)';
      label = 'FOUR • BOUNDARY';
      break;
    case 'wicket':
      radius = 18;
      color = '#fb7185';
      ringColor = 'rgba(251,113,133,0.5)';
      label = `WICKET • ${(ball.wicketKind || 'OUT').toUpperCase()}`;
      break;
    case 'wide':
      return {
        x1: 210,
        y1: 222,
        x2: 242,
        y2: 146,
        color: '#fbbf24',
        ringColor: 'rgba(251,191,36,0.4)',
        label: `WIDE +${ball.totalRuns}`,
        isBoundary: false,
      };
    case 'noball':
      return {
        x1: 210,
        y1: 222,
        x2: 210 + Math.cos(rad) * 65,
        y2: 152 + Math.sin(rad) * 65,
        color: '#fbbf24',
        ringColor: 'rgba(251,191,36,0.4)',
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
        color: '#cbd5e1',
        ringColor: 'rgba(203,213,225,0.3)',
        label: `${ball.eventType.toUpperCase()} +${ball.extraRuns}`,
        isBoundary: false,
      };
    case 'run':
      radius = ball.batRuns >= 2 ? 96 : 64;
      color = '#e2e8f0';
      ringColor = 'rgba(226,232,240,0.28)';
      label = `${ball.batRuns} RUN${ball.batRuns > 1 ? 'S' : ''}`;
      break;
    default:
      radius = 30;
      color = '#64748b';
      ringColor = 'rgba(100,116,139,0.25)';
      label = 'DOT BALL';
  }

  const x2 = cx + Math.cos(rad) * radius;
  const y2 = cy + Math.sin(rad) * (radius * 0.86);

  return {
    x1: cx,
    y1: cy,
    x2: Math.max(24, Math.min(396, x2)),
    y2: Math.max(24, Math.min(316, y2)),
    color,
    ringColor,
    label,
    isBoundary: ball.eventType === 'four' || ball.eventType === 'six',
  };
}

const FIELDER_SPOTS = [
  { x: 118, y: 110 },
  { x: 300, y: 112 },
  { x: 95, y: 192 },
  { x: 325, y: 190 },
  { x: 145, y: 262 },
  { x: 278, y: 262 },
  { x: 210, y: 66 },
  { x: 64, y: 152 },
];

export function CricketField2D({
  match,
  balls,
  selectedBallOverride = null,
}: {
  match: MatchSummary;
  balls: BallRecord[];
  selectedBallOverride?: BallRecord | null;
}) {
  const inn = match.activeInnings;
  const recentBalls = useMemo(
    () => balls.filter((b) => (b.seasonRound ?? match.seasonRound) === match.seasonRound).slice(0, 8),
    [balls, match.seasonRound]
  );

  const [pinnedSeq, setPinnedSeq] = useState<number | null>(null);
  const activeBall = selectedBallOverride || recentBalls.find((b) => b.seq === pinnedSeq) || recentBalls[0] || null;
  const shot = activeBall ? getShotVector(activeBall) : null;

  return (
    <div className="broadcast-panel overflow-hidden">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-stadium-950/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-emerald-400" />
          <h3 className="font-display text-sm font-bold tracking-tight text-white">
            Interactive 2D Stadium View
          </h3>
        </div>
        {activeBall ? (
          <span
            className="stat-mono inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold tracking-wider"
            style={{ color: shot?.color }}
          >
            <Radio className="h-3 w-3" />
            SEQ #{activeBall.seq} · {shot?.label}
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">Awaiting delivery...</span>
        )}
      </div>

      {/* SVG Stadium */}
      <div className="relative bg-gradient-to-b from-[#04111a] via-[#051a1c] to-[#040c16] p-3 sm:p-4">
        <svg
          viewBox="0 0 420 340"
          className="mx-auto block w-full max-w-[440px] h-auto"
          role="img"
          aria-label="Interactive 2D cricket stadium showing pitch, players, and latest delivery visualization"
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

          {/* Outer stadium bowl glow */}
          <ellipse cx="210" cy="170" rx="194" ry="156" fill="#030a12" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />
          {/* Boundary turf */}
          <ellipse cx="210" cy="170" rx="178" ry="142" fill="url(#turfGrad)" stroke="rgba(52,211,153,0.45)" strokeWidth="2" />
          {/* Alternating mowed grass bands */}
          <ellipse cx="210" cy="170" rx="146" ry="116" fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth="20" />
          <ellipse cx="210" cy="170" rx="108" ry="86" fill="none" stroke="rgba(52,211,153,0.3)" strokeWidth="1.2" strokeDasharray="5 5" />
          <ellipse cx="210" cy="170" rx="178" ry="142" fill="url(#floodGlow)" />

          {/* 22-yard pitch strip */}
          <rect x="193" y="132" width="34" height="76" rx="4" fill="#c7b08b" fillOpacity="0.24" stroke="rgba(245,222,179,0.4)" strokeWidth="1" />
          {/* Creases */}
          <line x1="189" y1="145" x2="231" y2="145" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          <line x1="189" y1="195" x2="231" y2="195" stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
          {/* Stumps */}
          <g fill="#f8fafc">
            <rect x="206" y="139" width="2" height="5" />
            <rect x="209" y="139" width="2" height="5" />
            <rect x="212" y="139" width="2" height="5" />
            <rect x="206" y="196" width="2" height="5" />
            <rect x="209" y="196" width="2" height="5" />
            <rect x="212" y="196" width="2" height="5" />
          </g>

          {/* Subtle fielding ring markers */}
          {FIELDER_SPOTS.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r="3.5" fill="rgba(34,211,238,0.55)" stroke="#040812" strokeWidth="1" />
          ))}

          {/* Animated delivery trajectory */}
          <AnimatePresence mode="wait">
            {activeBall && shot && (
              <motion.g
                key={activeBall.seq}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {/* Boundary/Wicket shockwave pulse */}
                {(shot.isBoundary || activeBall.eventType === 'wicket') && (
                  <>
                    <motion.circle
                      cx={activeBall.eventType === 'wicket' ? 210 : shot.x2}
                      cy={activeBall.eventType === 'wicket' ? 142 : shot.y2}
                      r="6"
                      fill="none"
                      stroke={shot.color}
                      strokeWidth="2.5"
                      initial={{ r: 4, opacity: 0.95 }}
                      animate={{ r: activeBall.eventType === 'six' ? 38 : 26, opacity: 0 }}
                      transition={{ duration: 0.85, ease: 'easeOut' }}
                    />
                    {activeBall.eventType === 'six' && (
                      <motion.circle
                        cx={shot.x2}
                        cy={shot.y2}
                        r="6"
                        fill="none"
                        stroke="#6ee7b7"
                        strokeWidth="1.6"
                        initial={{ r: 6, opacity: 0.75 }}
                        animate={{ r: 50, opacity: 0 }}
                        transition={{ duration: 1.05, delay: 0.14, ease: 'easeOut' }}
                      />
                    )}
                  </>
                )}

                {/* Flying bails on wicket impact */}
                {activeBall.eventType === 'wicket' && (
                  <g>
                    <motion.rect
                      x="205"
                      y="136"
                      width="5"
                      height="1.8"
                      rx="0.8"
                      fill="#fef08a"
                      initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                      animate={{ x: -16, y: -18, rotate: -140, opacity: 0 }}
                      transition={{ duration: 0.68, delay: 0.16, ease: 'easeOut' }}
                      style={{ transformOrigin: '207.5px 136.9px' }}
                    />
                    <motion.rect
                      x="210"
                      y="136"
                      width="5"
                      height="1.8"
                      rx="0.8"
                      fill="#fef08a"
                      initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                      animate={{ x: 18, y: -20, rotate: 145, opacity: 0 }}
                      transition={{ duration: 0.72, delay: 0.16, ease: 'easeOut' }}
                      style={{ transformOrigin: '212.5px 136.9px' }}
                    />
                  </g>
                )}

                {/* Bowling line */}
                <motion.line
                  x1="210"
                  y1="214"
                  x2="210"
                  y2="147"
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="1.4"
                  strokeDasharray="3 3"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.28 }}
                />

                {/* Shot vector line */}
                {activeBall.eventType !== 'wicket' && (
                  <motion.line
                    x1={shot.x1}
                    y1={shot.y1}
                    x2={shot.x2}
                    y2={shot.y2}
                    stroke={shot.color}
                    strokeWidth={shot.isBoundary ? 3.2 : 2.2}
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0.3 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}

                {/* Travelling cricket ball along the real shot trajectory */}
                {activeBall.eventType !== 'wicket' && (
                  <motion.circle
                    r="3.2"
                    fill="#fef08a"
                    stroke="#040812"
                    strokeWidth="0.9"
                    initial={{ cx: shot.x1, cy: shot.y1, opacity: 0.95 }}
                    animate={{ cx: shot.x2, cy: shot.y2, opacity: 0 }}
                    transition={{ duration: 0.46, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}

                {/* Impact marker */}
                <motion.circle
                  cx={activeBall.eventType === 'wicket' ? 210 : shot.x2}
                  cy={activeBall.eventType === 'wicket' ? 142 : shot.y2}
                  r={shot.isBoundary ? 7 : 5}
                  fill={shot.color}
                  stroke="#040812"
                  strokeWidth="1.8"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.18, type: 'spring', stiffness: 320, damping: 18 }}
                />
              </motion.g>
            )}
          </AnimatePresence>

          {/* Batter (Striker), Keeper, Non-striker, Bowler */}
          <g>
            <circle cx="210" cy="116" r="4" fill="#38bdf8" stroke="#040812" strokeWidth="1" />
            <text x="210" y="106" textAnchor="middle" fontSize="8" fill="#7dd3fc" fontWeight="600">WK</text>

            <circle cx="210" cy="150" r="6" fill="#34d399" stroke="#040812" strokeWidth="1.5" />
            <text x="210" y="166" textAnchor="middle" fontSize="9" fill="#ecfdf5" fontWeight="700">
              {activeBall?.striker || inn?.striker || 'Striker'} *
            </text>

            <circle cx="198" cy="193" r="4.5" fill="#cbd5e1" stroke="#040812" strokeWidth="1" />
            <circle cx="210" cy="222" r="5.5" fill="#fbbf24" stroke="#040812" strokeWidth="1.5" />
            <text x="210" y="238" textAnchor="middle" fontSize="9" fill="#fde68a" fontWeight="700">
              {activeBall?.bowler || inn?.currentBowler || 'Bowler'}
            </text>
          </g>
        </svg>

        {/* Subtle legend note */}
        <p className="mt-1 text-center text-[10px] text-slate-400">
          Stylized directional replay from real delivery events (angle seeded by seq; not Hawkeye tracking).
        </p>
      </div>

      {/* Clickable recent deliveries replay strip */}
      <div className="border-t border-white/10 bg-stadium-950/70 px-4 py-3 space-y-2">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-slate-400">
          <span>Replay Delivery Vector</span>
          {pinnedSeq !== null && (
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
            <span className="text-xs text-slate-500">No deliveries yet.</span>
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
                  className={`stat-mono rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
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
