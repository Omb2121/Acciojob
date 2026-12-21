import bcrypt from 'bcryptjs';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';

/**
 * Standalone, idempotent secure admin seed script.
 *
 * Usage:
 *   npm --prefix backend run seed:admin
 *
 * Security rules:
 * - Reads ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_USERNAME strictly from environment variables.
 * - Never prints passwords or hashes to stdout/stderr.
 * - In production, refuses to run with the default placeholder password.
 */
async function seedAdmin() {
  const env = getEnv();
  const email = (process.env.ADMIN_EMAIL || env.adminEmail || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const username = (process.env.ADMIN_USERNAME || env.adminUsername || 'StadiumAdmin').trim();

  if (!email) {
    throw new Error('ADMIN_EMAIL environment variable is required.');
  }

  if (!password) {
    if (env.isProd) {
      throw new Error('ADMIN_PASSWORD environment variable is required in production.');
    }
    throw new Error('Set ADMIN_PASSWORD in backend/.env or environment before running seed:admin.');
  }

  if (env.isProd && (password === 'ChangeMeAdmin!2026' || password.length < 10)) {
    throw new Error('ADMIN_PASSWORD must be at least 10 characters and not a placeholder in production.');
  }

  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  await connectDB({
    uri: env.mongodbUri,
    useInMemory: env.useInMemoryDb,
  });

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await User.findOne({ email });

  if (existing) {
    existing.role = 'admin';
    existing.passwordHash = passwordHash;
    if (username) existing.username = username;
    await existing.save();
    console.log(`[seed:admin] Updated existing admin account (${email}) with rotated hash.`);
  } else {
    await User.create({
      username,
      email,
      passwordHash,
      role: 'admin',
      favoriteTeam: 'IND',
    });
    console.log(`[seed:admin] Created admin account (${email}).`);
  }
}

seedAdmin()
  .catch((err) => {
    console.error(`[seed:admin] Failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
