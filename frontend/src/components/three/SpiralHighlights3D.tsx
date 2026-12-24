import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Info, Sparkles, X } from 'lucide-react';
import type { BallRecord } from '../../types';
import { detectGpuTier } from '../../lib/gpuTier';

function paintHighlightCard(ball: BallRecord): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 400; // strict 16:10 aspect ratio
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const isWicket = ball.eventType === 'wicket';
  const isSix = ball.eventType === 'six';
  const accent = isWicket ? '#fb7185' : isSix ? '#34d399' : '#22d3ee';

  const grad = ctx.createLinearGradient(0, 0, 640, 400);
  grad.addColorStop(0, '#071326');
  grad.addColorStop(1, isWicket ? '#2b0f1b' : isSix ? '#062a20' : '#08273a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 400);

  // Subtle decorative stadium rings in background
  ctx.strokeStyle = isWicket ? 'rgba(251,113,133,0.12)' : 'rgba(52,211,153,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(540, 310, 190, 95, -0.18, 0, Math.PI * 2);
  ctx.stroke();

  // Top neon accent bar & card border
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 640, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 14, 620, 376);

  // Title & sequence pill
  ctx.fillStyle = accent;
  ctx.font = 'bold 30px system-ui, sans-serif';
  const badge = isWicket ? 'WICKET • OUT' : isSix ? 'MAXIMUM • SIX' : 'BOUNDARY • FOUR';
  ctx.fillText(badge, 36, 68);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px monospace';
  ctx.fillText(`SEQ #${ball.seq}  •  INN ${ball.innings}  •  OV ${ball.overDisplay}`, 36, 106);

  // Score snapshot readout
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 74px monospace';
  ctx.fillText(`${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`, 36, 206);

  ctx.fillStyle = accent;
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(ball.striker, 36, 262);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 24px system-ui, sans-serif';
  ctx.fillText(`b. ${ball.bowler}${ball.isWicket && ball.wicketKind ? `  (${ball.wicketKind})` : ''}`, 36, 298);

  // Commentary excerpt
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 18px system-ui, sans-serif';
  const note = (ball.commentary || ball.summaryText || '').slice(0, 64);
  ctx.fillText(note, 36, 352);

  return c;
}

function SpiralDeck({
  highlights,
  activeIndex,
  dragOffsetRad,
  onSelect,
}: {
  highlights: BallRecord[];
  activeIndex: number;
  dragOffsetRad: React.MutableRefObject<number>;
  onSelect: (idx: number, openDetail: boolean) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const currentAngleRef = useRef(0);
  const { camera } = useThree();

  const cards = useMemo(() => {
    return highlights.map((b) => {
      const canvas = paintHighlightCard(b);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return { ball: b, texture };
    });
  }, [highlights]);

  // Helical spine line connecting cards chronologically
  const stepAngle = Math.max(0.55, (Math.PI * 2) / Math.max(1, cards.length));
  const radius = 6.5;

  const helixGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const total = Math.max(2, cards.length);
    for (let i = 0; i < total; i += 1) {
      const a = i * stepAngle;
      const y = (i - (total - 1) / 2) * 0.42;
      pts.push(new THREE.Vector3(Math.sin(a) * (radius - 0.15), y, Math.cos(a) * (radius - 0.15)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 64, 0.045, 6, false);
  }, [cards.length, stepAngle]);

  useEffect(() => {
    return () => {
      cards.forEach((c) => c.texture.dispose());
    };
  }, [cards]);

  useEffect(() => {
    return () => {
      helixGeo.dispose();
    };
  }, [helixGeo]);

  useFrame((_, delta) => {
    const targetAngle = -activeIndex * stepAngle + dragOffsetRad.current;
    currentAngleRef.current = THREE.MathUtils.lerp(
      currentAngleRef.current,
      targetAngle,
      Math.min(1, delta * 5.8)
    );
    if (groupRef.current) {
      groupRef.current.rotation.y = currentAngleRef.current;
    }

    // Smooth camera glide toward the active card's height along the spiral
    const targetCamY = (activeIndex - (cards.length - 1) / 2) * 0.42 + 0.55;
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, Math.min(1, delta * 4.5));
    camera.lookAt(0, targetCamY - 0.35, 0);
  });

  return (
    <group ref={groupRef}>
      {/* Subtle emerald/cyan glowing helical spine */}
      <mesh geometry={helixGeo}>
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.35} />
      </mesh>

      {cards.map((card, idx) => {
        const ang = idx * stepAngle;
        const x = Math.sin(ang) * radius;
        const z = Math.cos(ang) * radius;
        const y = (idx - (cards.length - 1) / 2) * 0.42;
        const isActive = idx === activeIndex;
        const accent =
          card.ball.eventType === 'wicket'
            ? '#fb7185'
            : card.ball.eventType === 'six'
            ? '#34d399'
            : '#22d3ee';

        return (
          <group key={card.ball.seq} position={[x, y, z]} rotation={[0, ang, 0]} scale={isActive ? 1.14 : 0.88}>
            {/* Subtle neon backing halo on focused highlight */}
            {isActive && (
              <mesh position={[0, 0, -0.05]}>
                <planeGeometry args={[3.72, 2.38]} />
                <meshBasicMaterial color={accent} transparent opacity={0.28} />
              </mesh>
            )}
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelect(idx, isActive);
              }}
              onPointerOver={() => {
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = 'auto';
              }}
            >
              {/* Strict 16:10 plane matching CanvasTexture */}
              <planeGeometry args={[3.52, 2.2]} />
              <meshBasicMaterial map={card.texture} transparent opacity={isActive ? 1 : 0.7} side={2} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function HighlightDetailPanel({
  ball,
  onClose,
}: {
  ball: BallRecord;
  onClose: () => void;
}) {
  const isWicket = ball.eventType === 'wicket';
  const isSix = ball.eventType === 'six';
  const accent = isWicket ? 'text-rose-300 border-rose-400/40 bg-rose-950/30' : isSix ? 'text-emerald-300 border-emerald-400/40 bg-emerald-950/30' : 'text-cyan-300 border-cyan-400/40 bg-cyan-950/30';

  return (
    <div
      role="dialog"
      aria-label={`Highlight detail for ball ${ball.seq}`}
      className={`border-t border-white/10 p-4 sm:p-5 space-y-3 ${accent}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="stat-mono text-[10px] font-bold uppercase tracking-wider opacity-85">
            Highlight Detail • Seq #{ball.seq} • Innings {ball.innings} • Over {ball.overDisplay}
          </span>
          <h3 className="font-display text-lg font-bold text-white mt-0.5">
            {isWicket ? `WICKET! ${ball.striker} dismissed` : isSix ? `MAXIMUM! Six by ${ball.striker}` : `FOUR! Boundary by ${ball.striker}`}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close highlight detail"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-stadium-950/60 text-slate-200 hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="text-sm text-slate-100 leading-relaxed">
        {ball.commentary || ball.summaryText}
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg border border-white/10 bg-stadium-950/60 p-2.5">
          <span className="block text-[10px] text-slate-400">Score After Ball</span>
          <span className="stat-mono font-bold text-white">
            {ball.scoreSnapshot.runs}/{ball.scoreSnapshot.wickets} ({ball.scoreSnapshot.overs} ov)
          </span>
        </div>
        <div className="rounded-lg border border-white/10 bg-stadium-950/60 p-2.5">
          <span className="block text-[10px] text-slate-400">Matchup</span>
          <span className="font-semibold text-white truncate block">
            {ball.bowler} → {ball.striker}
          </span>
        </div>
        <div className="rounded-lg border border-white/10 bg-stadium-950/60 p-2.5">
          <span className="block text-[10px] text-slate-400">Outcome Breakdown</span>
          <span className="stat-mono font-semibold text-white">
            {ball.isWicket ? ball.wicketKind || 'out' : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`}
          </span>
        </div>
        <div className="rounded-lg border border-white/10 bg-stadium-950/60 p-2.5">
          <span className="block text-[10px] text-slate-400">Commentary Source</span>
          <span className="stat-mono uppercase font-semibold text-cyan-300">
            {ball.commentarySource}
          </span>
        </div>
      </div>
    </div>
  );
}

export function SpiralHighlights3D({ balls }: { balls: BallRecord[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerDownX = useRef<number | null>(null);
  const dragOffsetRad = useRef(0);
  const wheelCooldownRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabActive, setTabActive] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true));
  const [tier] = useState(() => detectGpuTier());

  const highlights = useMemo(
    () =>
      balls
        .filter((b) => b.eventType === 'six' || b.eventType === 'four' || b.eventType === 'wicket')
        .slice(0, 12),
    [balls]
  );

  const safeIdx = highlights.length ? Math.min(activeIndex, highlights.length - 1) : 0;
  const activeBall = highlights[safeIdx] || null;

  const step = useCallback(
    (delta: number) => {
      if (!highlights.length) return;
      setActiveIndex((prev) => (prev + delta + highlights.length) % highlights.length);
    },
    [highlights.length]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver((e) => setInView(e[0]?.isIntersecting ?? true), { threshold: 0.05 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const onVis = () => setTabActive(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  if (highlights.length === 0) {
    return (
      <div className="broadcast-panel p-10 text-center text-xs text-slate-300 space-y-1">
        <Sparkles className="mx-auto h-6 w-6 text-emerald-400/70" />
        <p className="font-semibold text-white">No boundary or wicket highlights yet</p>
        <p className="text-slate-400">As soon as a 4, 6, or wicket is persisted, the 3D Spiral Gallery populates automatically.</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="region"
      aria-label="3D Spiral Match Highlights Gallery"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          step(1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          step(-1);
        } else if (e.key === 'Enter' && activeBall) {
          setDetailOpen(true);
        } else if (e.key === 'Escape') {
          setDetailOpen(false);
        }
      }}
      className="broadcast-panel overflow-hidden border border-teal-400/25 bg-[#020916] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-300" />
          <div>
            <h2 className="font-display text-sm font-bold text-white">3D Spiral Highlights Gallery</h2>
            <p className="text-[10px] text-slate-400">
              Real persisted 4s, 6s & wickets — drag, swipe, scroll, or press ← / → (click focused card for details)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {activeBall && (
            <button
              type="button"
              onClick={() => setDetailOpen((v) => !v)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              <Info className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{detailOpen ? 'Hide Info' : 'Details'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous highlight"
            className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-emerald-400/50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="stat-mono text-[11px] text-slate-300 px-1.5">
            {safeIdx + 1} / {highlights.length}
          </span>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next highlight"
            className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-emerald-400/50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 3D Helical Spiral Canvas OR Responsive 2D Grid Fallback */}
      {tier !== 'off' && tier !== 'low' ? (
        <div
          className="relative h-[380px] sm:h-[450px] w-full cursor-grab active:cursor-grabbing select-none"
          onPointerDown={(e) => {
            pointerDownX.current = e.clientX;
            dragOffsetRad.current = 0;
          }}
          onPointerMove={(e) => {
            if (pointerDownX.current === null) return;
            dragOffsetRad.current = (e.clientX - pointerDownX.current) * 0.0045;
          }}
          onPointerUp={() => {
            if (pointerDownX.current === null) return;
            const offset = dragOffsetRad.current;
            dragOffsetRad.current = 0;
            pointerDownX.current = null;
            if (Math.abs(offset) > 0.14) {
              step(offset < 0 ? 1 : -1);
            }
          }}
          onPointerLeave={() => {
            dragOffsetRad.current = 0;
            pointerDownX.current = null;
          }}
          onWheel={(e) => {
            // Only rotate on deliberate horizontal wheel or strong shift-wheel so vertical page scroll stays silky-smooth
            const horiz = Math.abs(e.deltaX);
            if (horiz < 20 && !e.shiftKey) return;
            const now = Date.now();
            if (now - wheelCooldownRef.current < 260) return;
            wheelCooldownRef.current = now;
            step((horiz >= 20 ? e.deltaX : e.deltaY) > 0 ? 1 : -1);
          }}
        >
          <Canvas
            dpr={[1, 1.25]}
            frameloop={inView && tabActive ? 'always' : 'demand'}
            camera={{ position: [0, 0.6, 12.2], fov: 44, near: 0.5, far: 80 }}
          >
            <color attach="background" args={['#020916']} />
            <fog attach="fog" args={['#020916', 11, 25]} />
            <ambientLight intensity={0.75} />
            <pointLight position={[6, 5, 10]} intensity={1.1} color="#34d399" />
            <pointLight position={[-6, -4, 9]} intensity={0.95} color="#22d3ee" />
            <SpiralDeck
              highlights={highlights}
              activeIndex={safeIdx}
              dragOffsetRad={dragOffsetRad}
              onSelect={(idx, wasActive) => {
                setActiveIndex(idx);
                if (wasActive) setDetailOpen(true);
              }}
            />
          </Canvas>
        </div>
      ) : (
        <div className="p-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {highlights.slice(0, 9).map((b, i) => {
            const isActive = i === safeIdx;
            const badgeColor =
              b.eventType === 'wicket' ? 'text-rose-300' : b.eventType === 'six' ? 'text-emerald-300' : 'text-cyan-300';
            return (
              <button
                key={b.seq}
                type="button"
                onClick={() => {
                  setActiveIndex(i);
                  setDetailOpen(true);
                }}
                className={`rounded-xl border p-3.5 text-left text-xs transition ${
                  isActive ? 'border-emerald-400 bg-emerald-500/15' : 'border-white/10 bg-stadium-950/60 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`stat-mono font-bold ${badgeColor}`}>{b.eventType.toUpperCase()}</span>
                  <span className="stat-mono text-[10px] text-slate-400">Ov {b.overDisplay}</span>
                </div>
                <div className="mt-1 font-display font-bold text-white">{b.striker}</div>
                <div className="text-[11px] text-slate-300 truncate">b. {b.bowler} · {b.scoreSnapshot.runs}/{b.scoreSnapshot.wickets}</div>
              </button>
            );
          })}
        </div>
      )}

      {/* Detail Panel (opens on click / Details button / Enter) */}
      {detailOpen && activeBall ? (
        <HighlightDetailPanel ball={activeBall} onClose={() => setDetailOpen(false)} />
      ) : activeBall ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-stadium-950/75 px-4 py-3 text-xs">
          <div>
            <span className="stat-mono font-bold text-emerald-300 mr-2">
              #{activeBall.seq} · Ov {activeBall.overDisplay} · {activeBall.eventType.toUpperCase()}
            </span>
            <span className="text-slate-200">{activeBall.commentary || activeBall.summaryText}</span>
          </div>
          <button
            type="button"
            onClick={() => setDetailOpen(true)}
            className="stat-mono text-[11px] font-semibold text-cyan-300 hover:underline"
          >
            Open highlight details →
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default SpiralHighlights3D;
