import { describe, it, expect } from 'vitest';
import {
  CAMERA_PRESETS,
  LIGHTING_THEMES,
  getIllustrativeShotSpec,
  seededHash,
} from '../components/Stadium3D/constants';
import { playBroadcastEventCue } from '../lib/stadiumAudio';
import { getHeroParticleCount } from '../lib/gpuTier';
import {
  getWicketAlertsPref,
  isNotificationsSupported,
  requestWicketAlertPermission,
} from '../lib/wicketAlerts';

describe('Stadium 3D constants & deterministic shot helpers', () => {
  it('defines 5 distinct camera presets above the ground plane', () => {
    expect(CAMERA_PRESETS).toHaveLength(5);
    const ids = new Set(CAMERA_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(5);
    for (const preset of CAMERA_PRESETS) {
      expect(preset.position[1]).toBeGreaterThan(0);
    }
  });

  it('defines night, twilight, and day lighting themes cleanly', () => {
    expect(LIGHTING_THEMES.night.towerGlow).toBeGreaterThan(0);
    expect(LIGHTING_THEMES.twilight.towerGlow).toBeGreaterThan(0);
    expect(LIGHTING_THEMES.day.towerGlow).toBe(0);
    expect(LIGHTING_THEMES.day.coneOpacity).toBe(0);
  });

  it('produces deterministic illustrative shot arcs without random drift', () => {
    const a = getIllustrativeShotSpec(42, 'six', 6);
    const b = getIllustrativeShotSpec(42, 'six', 6);
    expect(a).toEqual(b);

    const four = getIllustrativeShotSpec(42, 'four', 4);
    const dot = getIllustrativeShotSpec(42, 'dot', 0);
    const wicket = getIllustrativeShotSpec(42, 'wicket', 0);

    expect(a.dist).toBeGreaterThan(four.dist);
    expect(a.apex).toBeGreaterThan(four.apex);
    expect(four.dist).toBeGreaterThan(dot.dist);
    expect(wicket.dist).toBeLessThan(3);
  });

  it('keeps seededHash deterministic within [0, 1)', () => {
    const v1 = seededHash(99);
    const v2 = seededHash(99);
    expect(v1).toBe(v2);
    expect(v1).toBeGreaterThanOrEqual(0);
    expect(v1).toBeLessThan(1);
  });

  it('never plays stadium audio cues when muted', () => {
    expect(playBroadcastEventCue('six', false)).toBe(false);
    expect(playBroadcastEventCue('wicket', false)).toBe(false);
    expect(playBroadcastEventCue('four', false)).toBe(false);
  });

  it('scales particle scatter count by GPU tier and disables on low/off', () => {
    expect(getHeroParticleCount('high')).toBe(90000);
    expect(getHeroParticleCount('medium')).toBe(36000);
    expect(getHeroParticleCount('low')).toBe(0);
    expect(getHeroParticleCount('off')).toBe(0);
  });

  it('guards wicket alert notification helpers safely outside browsers', async () => {
    expect(isNotificationsSupported()).toBe(false);
    expect(getWicketAlertsPref()).toBe(false);
    await expect(requestWicketAlertPermission()).resolves.toBe('unsupported');
  });
});
