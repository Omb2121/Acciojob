import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { detectGpuTier, getHeroParticleCount } from '../../lib/gpuTier';

/**
 * Interactive Three.js stadium particle field behind the homepage hero.
 * - Samples a stylized stadium oval + floodlight ring + cricket pitch crest
 *   (no external hero image required; respects Krikbuzz navy/emerald/cyan palette).
 * - Scales up to 90,000 particles on capable desktops, 36,000 on medium tier,
 *   and gracefully renders nothing (CSS grid fallback) on mobile / reduced motion.
 * - Cursor repulsion + spring return runs purely on typed arrays (zero React re-renders).
 * - Pauses automatically when off-screen or when tab is hidden; disposes all GPU resources.
 */
export function ParticleScatterHero({ hostRef }: { hostRef: React.RefObject<HTMLElement | null> }) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    const host = hostRef.current;
    if (!container || !host) return;

    const tier = detectGpuTier();
    const count = getHeroParticleCount(tier);
    if (count === 0) return;

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 280;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === 'high' ? 1.5 : 1.25));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 9.5);

    // Typed buffers for base positions, live positions, velocities, and colors
    const basePos = new Float32Array(count * 3);
    const livePos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const cEmerald = new THREE.Color('#34d399');
    const cCyan = new THREE.Color('#22d3ee');
    const cTeal = new THREE.Color('#0f766e');
    const cNavy = new THREE.Color('#1e3a8a');
    const tmp = new THREE.Color();

    // Deterministic LCG PRNG for crisp reproducible stadium distribution
    let seed = 133791;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const bucket = i / count;
      let x = 0;
      let y = 0;
      let z = 0;

      if (bucket < 0.56) {
        // Stadium oval bowl rings (weighted toward right side behind CTA / stadium crest)
        const ang = rand() * Math.PI * 2;
        const r = 1.6 + Math.pow(rand(), 0.72) * 5.8;
        // Shift focal stadium crest slightly right so left hero copy stays crystal clear
        x = Math.cos(ang) * r * 1.48 + 5.2;
        y = Math.sin(ang) * r * 0.46 - 0.15;
        z = (rand() - 0.5) * 1.6 - Math.abs(r - 4.2) * 0.18;
        const mix = (r - 1.6) / 5.8;
        tmp.copy(mix < 0.45 ? cEmerald : mix < 0.78 ? cCyan : cNavy);
        tmp.lerp(cTeal, rand() * 0.28);
      } else if (bucket < 0.76) {
        // Sweeping outer floodlight canopy arcs
        const ang = rand() * Math.PI * 2;
        const r = 5.4 + (rand() - 0.5) * 0.45;
        x = Math.cos(ang) * r * 1.5 + 5.2;
        y = Math.sin(ang) * r * 0.52 - 0.15;
        z = 0.2 + (rand() - 0.5) * 0.8;
        tmp.copy(rand() > 0.45 ? cCyan : cEmerald);
      } else if (bucket < 0.86) {
        // Central 22-yard pitch crest rectangle
        x = (rand() - 0.5) * 1.5 + 5.2;
        y = (rand() - 0.5) * 0.62 - 0.15;
        z = (rand() - 0.5) * 0.35 + 0.1;
        tmp.copy(rand() > 0.35 ? cEmerald : cCyan);
      } else {
        // Ambient drifting stadium atmosphere sparkles
        x = (rand() - 0.5) * 20;
        y = (rand() - 0.5) * 6.5;
        z = (rand() - 0.5) * 5.0 - 1.0;
        tmp.copy(rand() > 0.5 ? cTeal : cNavy);
      }

      basePos[i3] = x;
      basePos[i3 + 1] = y;
      basePos[i3 + 2] = z;
      livePos[i3] = x;
      livePos[i3 + 1] = y;
      livePos[i3 + 2] = z;

      colors[i3] = tmp.r;
      colors[i3 + 1] = tmp.g;
      colors[i3 + 2] = tmp.b;
    }

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(livePos, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: tier === 'high' ? 0.032 : 0.044,
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // Cursor state in world space (projected gently onto z = 0)
    let mouseX = 9999;
    let mouseY = 9999;
    let cursorActive = false;

    const onPointerMove = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      mouseX = nx * 8.2;
      mouseY = ny * 2.8;
      cursorActive = true;
    };
    const onPointerLeave = () => {
      cursorActive = false;
      mouseX = 9999;
      mouseY = 9999;
    };

    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let visible = true;
    let tabActive = !document.hidden;
    let rafId = 0;
    let time = 0;
    // Track subset stepping only during idle; full repulsion when cursor interacts
    const repulseRadiusSq = 2.6 * 2.6;
    const springK = 0.065;
    const damping = 0.84;
    let anyMoved = false;

    const loop = () => {
      if (!visible || !tabActive) {
        rafId = 0;
        return;
      }
      time += 0.014;
      anyMoved = false;

      // Update positions in place with zero allocations
      for (let i = 0; i < count; i += 1) {
        const i3 = i * 3;
        const bx = basePos[i3];
        const by = basePos[i3 + 1];
        const bz = basePos[i3 + 2];

        let px = livePos[i3];
        let py = livePos[i3 + 1];
        let pz = livePos[i3 + 2];
        let vx = vel[i3];
        let vy = vel[i3 + 1];
        let vz = vel[i3 + 2];

        if (cursorActive) {
          const dx = px - mouseX;
          const dy = py - mouseY;
          const distSq = dx * dx + dy * dy;
          if (distSq < repulseRadiusSq && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / 2.6) * 0.22;
            vx += (dx / dist) * force;
            vy += (dy / dist) * force;
            vz += force * 0.35;
            anyMoved = true;
          }
        }

        // Spring return to base formation
        const fx = (bx - px) * springK;
        const fy = (by - py) * springK;
        const fz = (bz - pz) * springK;
        vx = (vx + fx) * damping;
        vy = (vy + fy) * damping;
        vz = (vz + fz) * damping;

        if (Math.abs(vx) > 0.0004 || Math.abs(vy) > 0.0004 || Math.abs(vz) > 0.0004) {
          px += vx;
          py += vy;
          pz += vz;
          livePos[i3] = px;
          livePos[i3 + 1] = py;
          livePos[i3 + 2] = pz;
          vel[i3] = vx;
          vel[i3 + 1] = vy;
          vel[i3 + 2] = vz;
          anyMoved = true;
        }
      }

      if (anyMoved) {
        posAttr.needsUpdate = true;
      }

      // Subtle living rotation
      points.rotation.y = Math.sin(time * 0.32) * 0.06;
      points.rotation.x = Math.cos(time * 0.24) * 0.035;

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (!rafId && visible && tabActive) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) startLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(host);

    const onVisibility = () => {
      tabActive = !document.hidden;
      if (tabActive) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onResize = () => {
      const nw = container.clientWidth || 1000;
      const nh = container.clientHeight || 280;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize, { passive: true });

    startLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [hostRef]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none hidden md:block absolute inset-0 z-0 overflow-hidden"
    >
      {/* Left readability scrim sitting above canvas so headline & buttons stay crisp */}
      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#040a17]/95 via-[#040a17]/60 to-transparent" />
    </div>
  );
}

export default ParticleScatterHero;
