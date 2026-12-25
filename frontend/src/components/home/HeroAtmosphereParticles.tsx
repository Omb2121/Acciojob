import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { detectGpuTier } from '../../lib/gpuTier';

/**
 * Lightweight Three.js atmospheric particle & depth layer for the cinematic hero.
 * - Uses soft circular shader points in emerald, electric cyan, and crisp white.
 * - Adapts density by device tier (skipped completely on low-power, mobile < 768px, no-WebGL, or reduced motion).
 * - Pauses automatically when scrolled out of view or when browser tab is hidden.
 * - Disposes all GPU geometries, materials, and renderer cleanly on unmount.
 */
export function HeroAtmosphereParticles() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const tier = detectGpuTier();
    if (tier === 'off' || tier === 'low') return;

    const count = tier === 'high' ? 220 : 110;
    let cancelled = false;
    let rafId = 0;
    let inView = true;
    let tabActive = !document.hidden;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 720;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
    } catch {
      return;
    }
    const pr = Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 60);
    camera.position.set(0, 0, 14);

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const speeds = new Float32Array(count);

    const emerald = new THREE.Color('#34d399');
    const cyan = new THREE.Color('#22d3ee');
    const mist = new THREE.Color('#cbd5e1');

    let seed = 91731;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      positions[i3] = (rand() - 0.5) * 26;
      positions[i3 + 1] = (rand() - 0.5) * 14;
      positions[i3 + 2] = (rand() - 0.5) * 10;

      const pick = rand();
      const c = pick < 0.5 ? emerald : pick < 0.82 ? cyan : mist;
      colors[i3] = c.r;
      colors[i3 + 1] = c.g;
      colors[i3 + 2] = c.b;

      sizes[i] = 1.6 + rand() * 3.8;
      speeds[i] = 0.25 + rand() * 0.55;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pr },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aSpeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = color;
          vec3 p = position;
          p.y = mod(p.y + uTime * aSpeed * 0.32 + 7.0, 14.0) - 7.0;
          p.x += sin(uTime * 0.45 * aSpeed + p.z) * 0.28;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPixelRatio * (14.0 / max(2.0, -mv.z));
          vAlpha = smoothstep(-5.0, 4.0, p.z) * 0.52 + 0.16;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(vColor, glow * vAlpha);
        }
      `,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    let targetRotX = 0;
    let targetRotY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      targetRotY = nx * 0.12;
      targetRotX = ny * 0.08;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let last = performance.now();
    const tick = (now: number) => {
      if (cancelled || !inView || !tabActive) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      material.uniforms.uTime.value += dt;
      points.rotation.y += (targetRotY - points.rotation.y) * 0.04;
      points.rotation.x += (targetRotX - points.rotation.x) * 0.04;
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (!rafId && inView && tabActive && !cancelled) {
        last = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries[0]?.isIntersecting ?? true;
              if (inView) start();
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(container);

    const onVis = () => {
      tabActive = !document.hidden;
      if (tabActive) start();
    };
    document.addEventListener('visibilitychange', onVis);

    const onResize = () => {
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || 720;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      const nextPr = Math.min(window.devicePixelRatio || 1, 1.25);
      renderer.setPixelRatio(nextPr);
      material.uniforms.uPixelRatio.value = nextPr;
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize, { passive: true });

    const reduceMq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const onReduce = (e: MediaQueryListEvent) => {
      if (e.matches) {
        cancelled = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        container.style.display = 'none';
      }
    };
    reduceMq?.addEventListener?.('change', onReduce);

    start();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      reduceMq?.removeEventListener?.('change', onReduce);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    />
  );
}

export default HeroAtmosphereParticles;
