import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import type { BallRecord } from '../../types';
import { hasWebGL } from '../../lib/gpuTier';

function paintHighlightCard(ball: BallRecord): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const isWicket = ball.eventType === 'wicket';
  const isSix = ball.eventType === 'six';
  const accent = isWicket ? '#fb7185' : isSix ? '#34d399' : '#22d3ee';

  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#071326');
  grad.addColorStop(1, isWicket ? '#2b0f1b' : isSix ? '#06281f' : '#082538');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Subtle top neon border bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 8);

  // Frame
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 14, 492, 294);

  // Event pill label
  ctx.fillStyle = accent;
  ctx.font = 'bold 26px system-ui, sans-serif';
  const badge = isWicket ? 'WICKET • OUT' : isSix ? 'MAXIMUM • SIX' : 'BOUNDARY • FOUR';
  ctx.fillText(badge, 30, 58);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 20px monospace';
  ctx.fillText(`SEQ #${ball.seq}  •  OV ${ball.overDisplay}`, 30, 92);

  // Big score readout
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px monospace';
  ctx.fillText(`${ball.scoreSnapshot.runs}/${ball.scoreSnapshot.wickets}`, 30, 168);

  ctx.fillStyle = accent;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${ball.striker}`, 30, 214);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText(`b. ${ball.bowler}`, 30, 244);

  // Grounded summary line (trimmed)
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 16px system-ui, sans-serif';
  const note = (ball.commentary || ball.summaryText || '').slice(0, 56);
  ctx.fillText(note, 30, 286);

  return c;
}

function SpiralDeck({
  highlights,
  activeIndex,
  onSelect,
}: {
  highlights: BallRecord[];
  activeIndex: number;
  onSelect: (idx: number) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const currentAngleRef = useRef(0);

  const cards = useMemo(() => {
    return highlights.map((b) => {
      const canvas = paintHighlightCard(b);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      return { ball: b, texture };
    });
  }, [highlights]);

  useEffect(() => {
    return () => {
      cards.forEach((c) => c.texture.dispose());
    };
  }, [cards]);

  const stepAngle = Math.max(0.55, (Math.PI * 2) / Math.max(1, cards.length));

  useFrame((_, delta) => {
    const targetAngle = -activeIndex * stepAngle;
    currentAngleRef.current = THREE.MathUtils.lerp(
      currentAngleRef.current,
      targetAngle,
      Math.min(1, delta * 5.2)
    );
    if (groupRef.current) {
      groupRef.current.rotation.y = currentAngleRef.current;
    }
  });

  const radius = 6.2;

  return (
    <group ref={groupRef}>
      {cards.map((card, idx) => {
        const ang = idx * stepAngle;
        const x = Math.sin(ang) * radius;
        const z = Math.cos(ang) * radius;
        const y = (idx - activeIndex) * 0.36;
        const isActive = idx === activeIndex;
        return (
          <mesh
            key={card.ball.seq}
            position={[x, y, z]}
            rotation={[0, ang, 0]}
            scale={isActive ? 1.12 : 0.9}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(idx);
            }}
            onPointerOver={() => {
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            <planeGeometry args={[3.4, 2.15]} />
            <meshBasicMaterial map={card.texture} transparent opacity={isActive ? 1 : 0.72} side={2} />
          </mesh>
        );
      })}
    </group>
  );
}

export function SpiralHighlights3D({ balls }: { balls: BallRecord[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [inView, setInView] = useState(true);
  const [webglOk] = useState(() => hasWebGL());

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
        }
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        if (Math.abs(dx) > 35) step(dx < 0 ? 1 : -1);
        touchStartX.current = null;
      }}
      className="broadcast-panel overflow-hidden border border-teal-400/25 bg-[#020916] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-300" />
          <div>
            <h2 className="font-display text-sm font-bold text-white">3D Spiral Highlights Gallery</h2>
            <p className="text-[10px] text-slate-400">
              Real persisted 4s, 6s & wickets — click cards, swipe, or use ← / → arrow keys
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous highlight"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-emerald-400/50"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:border-emerald-400/50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {webglOk ? (
        <div
          className="relative h-[360px] sm:h-[430px] w-full"
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > 12 || Math.abs(e.deltaX) > 12) {
              step(e.deltaY > 0 || e.deltaX > 0 ? 1 : -1);
            }
          }}
        >
          <Canvas
            dpr={[1, 1.5]}
            frameloop={inView ? 'always' : 'demand'}
            camera={{ position: [0, 0.8, 12.2], fov: 44, near: 0.5, far: 80 }}
          >
            <color attach="background" args={['#020916']} />
            <fog attach="fog" args={['#020916', 11, 24]} />
            <SpiralDeck highlights={highlights} activeIndex={safeIdx} onSelect={setActiveIndex} />
          </Canvas>
        </div>
      ) : (
        <div className="p-5 grid gap-3 sm:grid-cols-3">
          {highlights.slice(0, 6).map((b, i) => (
            <button
              key={b.seq}
              type="button"
              onClick={() => setActiveIndex(i)}
              className={`rounded-xl border p-3 text-left text-xs ${
                i === safeIdx ? 'border-emerald-400 bg-emerald-500/15' : 'border-white/10 bg-stadium-950/60'
              }`}
            >
              <div className="stat-mono font-bold text-white">Ov {b.overDisplay} · {b.eventType.toUpperCase()}</div>
              <div className="text-[11px] text-slate-300">{b.striker} vs {b.bowler}</div>
            </button>
          ))}
        </div>
      )}

      {activeBall && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-stadium-950/75 px-4 py-3 text-xs">
          <div>
            <span className="stat-mono font-bold text-emerald-300 mr-2">
              #{activeBall.seq} · Ov {activeBall.overDisplay} · {activeBall.eventType.toUpperCase()}
            </span>
            <span className="text-slate-200">{activeBall.commentary || activeBall.summaryText}</span>
          </div>
          <span className="stat-mono text-slate-400">
            Score {activeBall.scoreSnapshot.runs}/{activeBall.scoreSnapshot.wickets}
          </span>
        </div>
      )}
    </div>
  );
}

export default SpiralHighlights3D;
