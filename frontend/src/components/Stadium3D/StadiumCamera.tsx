import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { gsap } from '../../lib/gsap';
import type { CameraPreset } from './constants';

export function StadiumCamera({
  preset,
  presetTrigger,
  autoRotate,
  onUserInteract,
}: {
  preset: CameraPreset;
  presetTrigger: number;
  autoRotate: boolean;
  onUserInteract: () => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const tweenRef = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    // Skip initial no-op tween on mount so OrbitControls autoRotate glides from frame 1
    if (presetTrigger === 0) {
      controls.target.set(...preset.target);
      controls.update();
      return;
    }

    // Kill any in-flight preset transition cleanly
    if (tweenRef.current) {
      tweenRef.current.kill();
      tweenRef.current = null;
    }

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const tl = gsap.timeline();
      tl.to(camera.position, {
        x: preset.position[0],
        y: preset.position[1],
        z: preset.position[2],
        duration: 1.05,
        ease: 'power3.inOut',
      }).to(
        controls.target,
        {
          x: preset.target[0],
          y: preset.target[1],
          z: preset.target[2],
          duration: 1.05,
          ease: 'power3.inOut',
          onUpdate: () => controls.update(),
        },
        0
      );
      tweenRef.current = tl;
    });

    mm.add('(prefers-reduced-motion: reduce)', () => {
      camera.position.set(...preset.position);
      controls.target.set(...preset.target);
      controls.update();
    });

    return () => {
      mm.revert();
      if (tweenRef.current) {
        tweenRef.current.kill();
        tweenRef.current = null;
      }
    };
  }, [preset, presetTrigger, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      enablePan
      enableZoom
      enableRotate
      rotateSpeed={0.7}
      zoomSpeed={0.95}
      panSpeed={0.8}
      minDistance={12}
      maxDistance={215}
      // Keep camera safely above the ground plane while permitting aerial & ground-level angles
      minPolarAngle={0.08}
      maxPolarAngle={Math.PI / 2 - 0.045}
      autoRotate={autoRotate}
      autoRotateSpeed={0.65}
      onStart={() => {
        if (tweenRef.current) {
          tweenRef.current.kill();
          tweenRef.current = null;
        }
        onUserInteract();
      }}
    />
  );
}
