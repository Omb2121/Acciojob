import http from 'node:http';
import { getEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { wsHub } from './services/wsHub.js';
import { seedInitialState } from './seed.js';
import { demoSimulator } from './services/simulatorService.js';
import { releaseStaleStageDirectorLocks } from './services/stageDirectorService.js';

async function bootstrap() {
  const env = getEnv();

  if (env.isProd && !env.jwtSecret) {
    throw new Error('JWT_SECRET must be set in production.');
  }

  const db = await connectDB({
    uri: env.mongodbUri,
    useInMemory: env.useInMemoryDb,
  });

  const seed = await seedInitialState();
  const releasedLocks = await releaseStaleStageDirectorLocks({ maxAgeMs: 0 });
  if (releasedLocks > 0) {
    console.log(`[Krikbuzz Live] Released ${releasedLocks} stale Stage Director processing lock(s).`);
  }

  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server, { path: '/ws' });

  server.listen(env.port, () => {
    console.log(`[Krikbuzz Live] API listening on http://localhost:${env.port}`);
    console.log(`[Krikbuzz Live] WebSocket ready at ws://localhost:${env.port}/ws?matchId=${env.demoMatchId}&since=0`);
    console.log(`[Krikbuzz Live] DB mode: ${db.mode} | Global seq synced at #${seed.currentSeq}`);
    console.log(`[Krikbuzz Live] Seeded admin email: ${seed.adminEmail}`);
    if (!env.geminiApiKey) {
      console.log('[Krikbuzz Live] GEMINI_API_KEY not set — AI commentary/moderation/Q&A/What-If use deterministic labeled fallbacks.');
    }

    if (env.demoSimulatorEnabled) {
      demoSimulator.start({
        matchId: env.demoMatchId,
        intervalMs: env.demoBallIntervalMs,
      });
      console.log(`[Krikbuzz Live] Continuous demo simulator started (${env.demoBallIntervalMs}ms interval).`);
    }
  });

  const shutdown = async (signal) => {
    console.log(`[Krikbuzz Live] Received ${signal}, shutting down gracefully...`);
    demoSimulator.stop();
    await wsHub.close();
    server.close();
    await disconnectDB();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Krikbuzz Live] Fatal startup error:', err);
  process.exit(1);
});
