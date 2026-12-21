import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { getEnv } from './config/env.js';
import { ensureDemoMatchExists } from './services/ballService.js';
import { syncGlobalSequence } from './services/sequenceService.js';

export async function seedInitialState() {
  const env = getEnv();

  // 1. Sync global ball sequence counter with persisted max(seq) so it NEVER resets
  const currentSeq = await syncGlobalSequence();

  // 2. Ensure the always-running demo match exists
  await ensureDemoMatchExists(env.demoMatchId);

  // 3. Seed server-side admin account if not already present (never via public signup!)
  // Security: in production, refuse to seed using the placeholder default password.
  const hasRealAdminPassword = Boolean(
    process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD !== 'ChangeMeAdmin!2026'
  );
  let admin = await User.findOne({ email: env.adminEmail });
  if (!admin) {
    if (env.isProd && !hasRealAdminPassword) {
      console.warn('[seed] Skipped auto-seeding admin in production: set a strong ADMIN_PASSWORD and run npm run seed:admin.');
    } else {
      const passwordHash = await bcrypt.hash(env.adminPassword, 10);
      admin = await User.create({
        username: env.adminUsername,
        email: env.adminEmail,
        passwordHash,
        role: 'admin',
        favoriteTeam: 'IND',
      });
    }
  }

  return { currentSeq, adminEmail: admin?.email || null, demoMatchId: env.demoMatchId };
}
