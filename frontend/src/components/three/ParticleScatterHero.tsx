import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { detectGpuTier } from '../../lib/gpuTier';

const HERO_IMAGE_SRC = '/stadium-hero.png';

const VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aDepth;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vDepth;

  void main() {
    vColor = color;
    vDepth = aDepth;

    // Subtle idle breathing wave purely on GPU (zero CPU loop cost)
    vec3 p = position;
    p.z += sin(p.x * 0.65 + uTime * 1.15) * 0.045 * aDepth;
    p.y += cos(p.x * 0.45 + p.y * 0.75 + uTime * 0.85) * 0.018;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aSize * uPixelRatio * (10.5 / max(1.0, -mvPosition.z));
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vDepth;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Soft circular particle dot with crisp core
    float alpha = smoothstep(0.5, 0.08, d) * uOpacity;

    // Subtle emerald / cyan stadium atmosphere tint on brighter highlights
    vec3 rim = mix(vec3(0.06, 0.72, 0.51), vec3(0.13, 0.83, 0.93), clamp(vDepth, 0.0, 1.0));
    vec3 finalCol = mix(vColor, vColor * 1.08 + rim * 0.14, 0.35);

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

/**
 * Samples the actual Krikbuzz Live hero stadium image (/stadium-hero.png)
 * into an interactive Three.js BufferGeometry + custom GLSL ShaderMaterial particle field:
 * - High-tier desktop: ~90,000 particles (460 x 196 pixel grid)
 * - Medium tier: ~36,000 particles (290 x 124 pixel grid)
 * - Mobile / low-powered / reduced-motion / no-WebGL: shows original stadium-hero.png <img>
 */
export function ParticleScatterHero({ hostRef }: { hostRef: React.RefObject<HTMLElement | null> }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [useStaticFallback, setUseStaticFallback] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    const host = hostRef.current;
    if (!container || !host) return;

    const tier = detectGpuTier();
    if (tier === 'off' || tier === 'low') {
      setUseStaticFallback(true);
      return;
    }

    // Balanced density for buttery 60fps spring physics without saturating main thread
    const cols = tier === 'high' ? 240 : 150;
    const rows = tier === 'high' ? 88 : 56;

    let cancelled = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let geometry: THREE.BufferGeometry | null = null;
    let material: THREE.ShaderMaterial | null = null;
    let io: IntersectionObserver | null = null;
    let onPointerMove: ((e: PointerEvent) => void) | null = null;
    let onPointerLeave: (() => void) | null = null;
    let onVisibility: (() => void) | null = null;
    let onResize: (() => void) | null = null;
    let onReduceMotion: ((e: MediaQueryListEvent) => void) | null = null;
    const reduceMq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (reduceMq) {
      onReduceMotion = (e: MediaQueryListEvent) => {
        if (e.matches) {
          cancelled = true;
          if (rafId) window.cancelAnimationFrame(rafId);
          setUseStaticFallback(true);
        }
      };
      reduceMq.addEventListener?.('change', onReduceMotion);
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onerror = () => {
      if (!cancelled) setUseStaticFallback(true);
    };

    img.onload = () => {
      if (cancelled || !container || !host) return;

      // Sample actual RGB pixels from /stadium-hero.png
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = cols;
      sampleCanvas.height = rows;
      const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        setUseStaticFallback(true);
        return;
      }
      ctx.drawImage(img, 0, 0, cols, rows);
      const imgData = ctx.getImageData(0, 0, cols, rows).data;

      const count = cols * rows;
      const basePos = new Float32Array(count * 3);
      const livePos = new Float32Array(count * 3);
      const vel = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const depths = new Float32Array(count);

      const width = container.clientWidth || 1200;
      const height = container.clientHeight || 280;
      const aspect = width / height;

      // Place stadium image particle plane slightly right so left hero copy stays ultra readable
      const planeW = Math.min(18.5, Math.max(13.5, aspect * 3.8));
      const planeH = planeW * (rows / cols);
      const offsetX = planeW * 0.14;

      let seed = 42019;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      let ptr = 0;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const pIdx = (r * cols + c) * 4;
          const cr = imgData[pIdx] / 255;
          const cg = imgData[pIdx + 1] / 255;
          const cb = imgData[pIdx + 2] / 255;
          const lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;

          const u = c / (cols - 1) - 0.5;
          const v = 0.5 - r / (rows - 1);

          const x = u * planeW + offsetX + (rand() - 0.5) * 0.015;
          const y = v * planeH + (rand() - 0.5) * 0.015;
          // Depth relief derived directly from pixel luminance (bright turf, cyan halo, crowd pop forward!)
          const z = (lum - 0.12) * 1.45;

          const i3 = ptr * 3;
          basePos[i3] = x;
          basePos[i3 + 1] = y;
          basePos[i3 + 2] = z;
          livePos[i3] = x;
          livePos[i3 + 1] = y;
          livePos[i3 + 2] = z;

          colors[i3] = cr;
          colors[i3 + 1] = cg;
          colors[i3 + 2] = cb;

          // Brighter highlights slightly larger to keep stadium oval rich & crisp at 21k/8.4k density
          sizes[ptr] = lum < 0.04 ? 0.75 : (tier === 'high' ? 2.85 : 3.4) * (0.75 + lum * 0.85);
          depths[ptr] = lum;
          ptr += 1;
        }
      }

      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 0);
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
      camera.position.set(0, 0.15, 7.6);

      geometry = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(livePos, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('position', posAttr);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      geometry.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

      material = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        vertexColors: true,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: pixelRatio },
          uOpacity: { value: 0.72 },
        },
      });

      const points = new THREE.Points(geometry, material);
      scene.add(points);

      // Efficient ray-plane pointer projection (zero allocations per mouse move)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2(999, 999);
      const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const hitPoint = new THREE.Vector3();
      let cursorX = 9999;
      let cursorY = 9999;
      let cursorActive = false;

      onPointerMove = (e: PointerEvent) => {
        const rect = host.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.ray.intersectPlane(planeZ, hitPoint)) {
          cursorX = hitPoint.x;
          cursorY = hitPoint.y;
          cursorActive = true;
        }
      };
      onPointerLeave = () => {
        cursorActive = false;
        cursorX = 9999;
        cursorY = 9999;
      };

      host.addEventListener('pointermove', onPointerMove, { passive: true });
      host.addEventListener('pointerleave', onPointerLeave, { passive: true });

      let visible = true;
      let tabActive = !document.hidden;
      let physicsAwake = false;
      const repulseRadius = 1.65;
      const repulseRadiusSq = repulseRadius * repulseRadius;
      const springK = 0.085;
      const damping = 0.82;
      let lastTime = performance.now();

      const wakePhysics = () => {
        physicsAwake = true;
      };

      const prevMove = onPointerMove;
      onPointerMove = (e: PointerEvent) => {
        prevMove?.(e);
        wakePhysics();
      };
      host.removeEventListener('pointermove', prevMove);
      host.addEventListener('pointermove', onPointerMove, { passive: true });

      const loop = (now: number) => {
        if (cancelled || !visible || !tabActive || !renderer || !material) {
          rafId = 0;
          return;
        }
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        material.uniforms.uTime.value += dt;

        // Skip CPU loop entirely when idle & settled — GPU vertex shader handles breathing drift!
        if (physicsAwake || cursorActive) {
          let anyMoved = false;
          for (let i = 0; i < count; i += 1) {
            const i3 = i * 3;
            let px = livePos[i3];
            let py = livePos[i3 + 1];
            let pz = livePos[i3 + 2];
            let vx = vel[i3];
            let vy = vel[i3 + 1];
            let vz = vel[i3 + 2];

            if (cursorActive) {
              const dx = px - cursorX;
              const dy = py - cursorY;
              const dSq = dx * dx + dy * dy;
              if (dSq < repulseRadiusSq && dSq > 0.0001) {
                const d = Math.sqrt(dSq);
                const force = (1 - d / repulseRadius) * 0.19;
                vx += (dx / d) * force;
                vy += (dy / d) * force;
                vz += force * 0.72;
              }
            }

            vx = (vx + (basePos[i3] - px) * springK) * damping;
            vy = (vy + (basePos[i3 + 1] - py) * springK) * damping;
            vz = (vz + (basePos[i3 + 2] - pz) * springK) * damping;

            if (Math.abs(vx) > 0.0005 || Math.abs(vy) > 0.0005 || Math.abs(vz) > 0.0005) {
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
          } else if (!cursorActive) {
            physicsAwake = false;
          }
        }

        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(loop);
      };

      const startLoop = () => {
        if (!rafId && visible && tabActive && !cancelled) {
          lastTime = performance.now();
          rafId = window.requestAnimationFrame(loop);
        }
      };

      io = new IntersectionObserver(
        (entries) => {
          visible = entries[0]?.isIntersecting ?? true;
          if (visible) startLoop();
        },
        { threshold: 0.05 }
      );
      io.observe(host);

      onVisibility = () => {
        tabActive = !document.hidden;
        if (tabActive) startLoop();
      };
      document.addEventListener('visibilitychange', onVisibility);

      onResize = () => {
        if (!renderer || !material) return;
        const nw = container.clientWidth || 1200;
        const nh = container.clientHeight || 280;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        const pr = Math.min(window.devicePixelRatio || 1, 1.25);
        renderer.setPixelRatio(pr);
        material.uniforms.uPixelRatio.value = pr;
        renderer.setSize(nw, nh);
      };
      window.addEventListener('resize', onResize, { passive: true });

      startLoop();
    };

    img.src = HERO_IMAGE_SRC;

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      io?.disconnect();
      if (onVisibility) document.removeEventListener('visibilitychange', onVisibility);
      if (onResize) window.removeEventListener('resize', onResize);
      if (reduceMq && onReduceMotion) reduceMq.removeEventListener?.('change', onReduceMotion);
      if (onPointerMove) host.removeEventListener('pointermove', onPointerMove);
      if (onPointerLeave) host.removeEventListener('pointerleave', onPointerLeave);
      geometry?.dispose();
      material?.dispose();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, [hostRef]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {/* Original hero image fallback for mobile, low-powered devices, no-WebGL, or reduced motion */}
      {useStaticFallback && (
        <img
          src={HERO_IMAGE_SRC}
          alt=""
          loading="eager"
          decoding="async"
          className="h-full w-full object-cover object-right opacity-30 sm:opacity-40"
        />
      )}
      {/* Left readability scrim keeping hero typography & buttons razor-sharp */}
      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#040a17]/95 via-[#040a17]/65 to-transparent" />
    </div>
  );
}

export default ParticleScatterHero;
