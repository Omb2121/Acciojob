import { recordSimulatedBall } from './ballService.js';

export class DemoSimulator {
  constructor() {
    this.timer = null;
    this.bootTimer = null;
    this.running = false;
    this.matchId = 'demo';
    this.intervalMs = 2800;
    this.ticksCount = 0;
    this.lastBallAt = null;
    this.lastError = null;
    this.inFlight = false;
  }

  start({ matchId = 'demo', intervalMs = 2800, tickFn = null } = {}) {
    if (this.running) return this.getStatus();

    this.matchId = matchId;
    // Guarantee at least one ball every 3 seconds
    this.intervalMs = Math.min(3000, Math.max(500, intervalMs));
    this.running = true;
    this.lastError = null;
    const execute = tickFn || (() => recordSimulatedBall(this.matchId, { autoRollover: true }));

    const tick = async () => {
      if (!this.running || this.inFlight) return;
      this.inFlight = true;
      try {
        await execute();
        this.ticksCount += 1;
        this.lastBallAt = new Date().toISOString();
        this.lastError = null;
      } catch (err) {
        this.lastError = err.message;
      } finally {
        this.inFlight = false;
      }
    };

    // Kick off promptly on start, then every intervalMs
    this.bootTimer = setTimeout(() => {
      this.bootTimer = null;
      if (this.running) tick();
    }, 800);

    this.timer = setInterval(tick, this.intervalMs);
    return this.getStatus();
  }

  stop() {
    this.running = false;
    if (this.bootTimer) {
      clearTimeout(this.bootTimer);
      this.bootTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return this.getStatus();
  }

  getStatus() {
    return {
      running: this.running,
      matchId: this.matchId,
      intervalMs: this.intervalMs,
      ticksCount: this.ticksCount,
      lastBallAt: this.lastBallAt,
      lastError: this.lastError,
      hasActiveTimer: Boolean(this.timer),
    };
  }
}

export const demoSimulator = new DemoSimulator();
