import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load backend/.env first, then root .env without overriding existing vars
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function toInt(val, fallback) {
  const n = Number.parseInt(String(val ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function toBool(val, fallback = false) {
  if (val === undefined || val === null || val === '') return fallback;
  const normalized = String(val).trim().replace(/^["']|["']$/g, '').toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
}

export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    nodeEnv,
    isProd: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port: toInt(process.env.PORT, 4000),
    mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz_live',
    useInMemoryDb: toBool(process.env.USE_IN_MEMORY_DB, false),
    jwtSecret: process.env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'krikbuzz-dev-secret-change-in-production-2026'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    corsOrigins,
    adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
    adminPassword: process.env.ADMIN_PASSWORD || 'ChangeMeAdmin!2026',
    adminUsername: process.env.ADMIN_USERNAME || 'StadiumAdmin',
    demoMatchId: process.env.DEMO_MATCH_ID || 'demo',
    demoBallIntervalMs: Math.min(3000, Math.max(500, toInt(process.env.DEMO_BALL_INTERVAL_MS, 2800))),
    demoSimulatorEnabled: toBool(process.env.DEMO_SIMULATOR_ENABLED, true),
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModelFast: process.env.GEMINI_MODEL_FAST || 'gemini-3.1-flash-lite',
    geminiModelReasoning: process.env.GEMINI_MODEL_REASONING || 'gemini-3.1-flash-lite',
  };
}
