/**
 * Lightweight zero-asset Web Audio broadcast cue synthesizer.
 * Muted by default; only plays when a user explicitly enables Stadium Audio
 * AND a confirmed live FOUR, SIX, or WICKET event arrives (never during replay).
 */
let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playBroadcastEventCue(eventType: 'four' | 'six' | 'wicket', enabled: boolean): boolean {
  if (!enabled) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  const now = ctx.currentTime;

  const playTone = (freq: number, start: number, dur: number, type: OscillatorType, gainVal: number) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  };

  if (eventType === 'four') {
    playTone(523.25, now, 0.16, 'triangle', 0.08);
    playTone(659.25, now + 0.1, 0.22, 'triangle', 0.09);
  } else if (eventType === 'six') {
    playTone(523.25, now, 0.14, 'triangle', 0.08);
    playTone(659.25, now + 0.09, 0.16, 'triangle', 0.09);
    playTone(783.99, now + 0.18, 0.28, 'sine', 0.1);
  } else {
    playTone(330, now, 0.22, 'sawtooth', 0.05);
    playTone(220, now + 0.14, 0.34, 'triangle', 0.07);
  }

  return true;
}
