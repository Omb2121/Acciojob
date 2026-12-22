import * as THREE from 'three';
import type { BallRecord, MatchSummary } from '../../types';

/**
 * Generates high-contrast mowed grass outfield texture with concentric & linear stripe bands.
 */
export function createOutfieldTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep emerald base turf
  ctx.fillStyle = '#0e4c2e';
  ctx.fillRect(0, 0, size, size);

  // Subtle linear mowed stripes
  const stripeCount = 22;
  const stripeW = size / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 139, 82, 0.24)' : 'rgba(6, 40, 22, 0.2)';
    ctx.fillRect(i * stripeW, 0, stripeW, size);
  }

  // Concentric mowed rings centered on pitch
  const cx = size / 2;
  const cy = size / 2;
  for (let r = 460; r > 60; r -= 56) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 112 === 0 ? 'rgba(52, 168, 102, 0.14)' : 'rgba(4, 30, 18, 0.12)';
    ctx.lineWidth = 28;
    ctx.stroke();
  }

  // Subtle turf grain noise
  for (let i = 0; i < 6500; i += 1) {
    const x = ((i * 97) % size);
    const y = ((i * 53 + Math.floor(i / 20) * 19) % size);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 230, 165, 0.05)' : 'rgba(0, 0, 0, 0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Bright infield highlight halo
  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 290);
  grad.addColorStop(0, 'rgba(60, 175, 105, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates realistic clay 22-yard cricket pitch strip texture with creases and footmarks.
 */
export function createPitchTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Sun-baked clay base
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#9c8660');
  grad.addColorStop(0.18, '#c9b086');
  grad.addColorStop(0.5, '#d4bc92');
  grad.addColorStop(0.82, '#c8af84');
  grad.addColorStop(1, '#9b855f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle footmark scuffs near good length & popping creases
  const drawScuff = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(92, 72, 46, ${alpha})`;
    ctx.fill();
  };
  drawScuff(128, 128, 38, 16, 0.22);
  drawScuff(128, 896, 38, 16, 0.22);
  drawScuff(112, 270, 26, 48, 0.12);
  drawScuff(146, 750, 26, 48, 0.12);

  // Crisp white chalk crease markings (both ends)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 6;

  // Top end (bowler / stumps at y = 55)
  ctx.beginPath();
  ctx.moveTo(28, 56);
  ctx.lineTo(w - 28, 56); // bowling crease
  ctx.moveTo(14, 118);
  ctx.lineTo(w - 14, 118); // popping crease
  ctx.moveTo(28, 56);
  ctx.lineTo(28, 165); // return left
  ctx.moveTo(w - 28, 56);
  ctx.lineTo(w - 28, 165); // return right
  ctx.stroke();

  // Bottom end (batting end)
  ctx.beginPath();
  ctx.moveTo(28, h - 56);
  ctx.lineTo(w - 28, h - 56);
  ctx.moveTo(14, h - 118);
  ctx.lineTo(w - 14, h - 118);
  ctx.moveTo(28, h - 56);
  ctx.lineTo(28, h - 165);
  ctx.moveTo(w - 28, h - 56);
  ctx.lineTo(w - 28, h - 165);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates glowing electronic LED perimeter advertising ribbon texture.
 */
export function createLedRibbonTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#031320';
  ctx.fillRect(0, 0, w, h);

  const labels = ['KRIKBUZZ LIVE', 'REALTIME WEBSOCKET', 'WHAT-IF 1,000 SIMS', 'GEMINI CRICKET AI'];
  const segW = w / labels.length;
  labels.forEach((txt, i) => {
    const x = i * segW;
    const g = ctx.createLinearGradient(x, 0, x + segW, 0);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(16, 185, 129, 0.25)' : 'rgba(6, 182, 212, 0.24)');
    g.addColorStop(0.5, 'rgba(4, 16, 30, 0.92)');
    g.addColorStop(1, i % 2 === 0 ? 'rgba(34, 211, 238, 0.22)' : 'rgba(52, 211, 153, 0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, segW, h);

    ctx.fillStyle = i % 2 === 0 ? '#6ee7b7' : '#67e8f9';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + segW / 2, h / 2 + 2);
  });

  // Top & bottom neon lines
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, w, 4);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(0, h - 4, w, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

/**
 * Paints real live match state onto the giant electronic stadium scoreboard canvas.
 */
export function paintScoreboardCanvas(
  canvas: HTMLCanvasElement,
  match: MatchSummary,
  latestBall: BallRecord | null,
  isReplay = false
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const inn = match.activeInnings;

  // Deep midnight stadium LED background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#041224');
  bg.addColorStop(1, '#020813');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle top neon border bar
  const barColor =
    latestBall?.eventType === 'wicket' && !isReplay
      ? '#fb7185'
      : latestBall?.eventType === 'four' && !isReplay
      ? '#22d3ee'
      : '#34d399';
  ctx.fillStyle = barColor;
  ctx.fillRect(0, 0, w, 10);

  // Left brand header
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isReplay ? 'KRIKBUZZ • REPLAY' : 'KRIKBUZZ LIVE • HD', 34, 52);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`SEQ #${match.lastSeq}  |  ${match.format}`, w - 34, 52);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(34, 72, w - 68, 2);

  if (!inn) return;

  // Team & Main Score
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(inn.battingTeam, 38, 162);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px ui-monospace, monospace';
  ctx.fillText(`${inn.runs}/${inn.wickets}`, 200, 174);

  ctx.fillStyle = '#67e8f9';
  ctx.font = 'bold 38px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${inn.overs} OV`, w - 38, 136);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = '600 26px ui-monospace, monospace';
  ctx.fillText(`CRR ${inn.runRate.toFixed(2)}`, w - 38, 174);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(34, 206, w - 68, 2);

  // Crease info & latest event
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(`BAT: ${inn.striker || '—'}*  &  ${inn.nonStriker || '—'}`, 38, 248);

  ctx.fillStyle = '#fbbf24';
  ctx.textAlign = 'right';
  ctx.fillText(`BOWL: ${inn.currentBowler || '—'}`, w - 38, 248);

  // Event ticker bar
  if (latestBall) {
    ctx.fillStyle =
      latestBall.eventType === 'wicket'
        ? 'rgba(244,63,94,0.28)'
        : latestBall.eventType === 'six'
        ? 'rgba(16,185,129,0.28)'
        : latestBall.eventType === 'four'
        ? 'rgba(34,211,238,0.25)'
        : 'rgba(255,255,255,0.06)';
    ctx.fillRect(34, 268, w - 68, 40);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = `${latestBall.overDisplay}: ${latestBall.summaryText}`.slice(0, 56);
    ctx.fillText(label, w / 2, 296);
  }
}
