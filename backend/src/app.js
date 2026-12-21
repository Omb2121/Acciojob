import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { getEnv } from './config/env.js';
import { getDbMode } from './config/db.js';
import { isAiConfigured } from './services/aiService.js';
import { demoSimulator } from './services/simulatorService.js';
import { wsHub } from './services/wsHub.js';
import { getCurrentGlobalSeq } from './services/sequenceService.js';
import authRoutes from './routes/authRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import predictionRoutes from './routes/predictionRoutes.js';
import leaderboardRoutes from './routes/leaderboardRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import whatIfRoutes from './routes/whatIfRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  const env = getEnv();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        // Allow localhost dev previews on any port in non-production
        if (!env.isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        const corsErr = new Error(`CORS blocked for origin: ${origin}`);
        corsErr.statusCode = 403;
        return callback(corsErr);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    let globalSeq = 0;
    if (dbConnected) {
      try {
        globalSeq = await getCurrentGlobalSeq();
      } catch {
        globalSeq = 0;
      }
    }
    res.json({
      status: 'ok',
      service: 'krikbuzz-live-backend',
      timestamp: new Date().toISOString(),
      dbMode: getDbMode(),
      dbConnected,
      aiConfigured: isAiConfigured(),
      globalSeq,
      simulator: demoSimulator.getStatus(),
      websocket: wsHub.getStats(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/matches', matchRoutes);
  app.use('/api/matches', chatRoutes);
  app.use('/api/matches', aiRoutes);
  app.use('/api/matches', whatIfRoutes);
  app.use('/api', predictionRoutes);
  app.use('/api/leaderboard', leaderboardRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
