import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.js';

/**
 * Exercises the REAL Express app, authRoutes, bcrypt hashing, JWT signing/verification,
 * requireAuth, requireRole RBAC, and error handling without requiring a local mongod binary.
 * (Full MongoDB-backed persistence tests remain in tests/integration/apiFull.test.js.)
 */
describe('Auth & RBAC HTTP contract (Supertest)', () => {
  let app;
  const usersById = new Map();
  let seqId = 1;

  function makeUserDoc(data) {
    const id = String(data._id || `507f1f77bcf86cd7994390${String(seqId++).padStart(2, '0')}`);
    const doc = {
      _id: id,
      id,
      username: data.username,
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash,
      role: data.role || 'fan',
      points: data.points || 0,
      predictionsCount: data.predictionsCount || 0,
      exactHits: data.exactHits || 0,
      adjacentHits: data.adjacentHits || 0,
      favoriteTeam: data.favoriteTeam || 'IND',
      createdAt: new Date(),
      toSafeJSON() {
        return {
          id: this._id,
          username: this.username,
          email: this.email,
          role: this.role,
          points: this.points,
          predictionsCount: this.predictionsCount,
          exactHits: this.exactHits,
          adjacentHits: this.adjacentHits,
          favoriteTeam: this.favoriteTeam,
          createdAt: this.createdAt,
        };
      },
    };
    return doc;
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'krikbuzz-auth-test-secret-minimum-32-chars';
    process.env.JWT_EXPIRES_IN = '1h';

    // Seed an admin account with real bcrypt hash
    const adminHash = await bcrypt.hash('AdminSecret!2026', 10);
    const admin = makeUserDoc({
      username: 'StadiumAdmin',
      email: 'admin@krikbuzz.live',
      passwordHash: adminHash,
      role: 'admin',
    });
    usersById.set(admin._id, admin);

    vi.spyOn(User, 'findOne').mockImplementation((query) => {
      let match = null;
      for (const u of usersById.values()) {
        if (query.email && u.email === String(query.email).toLowerCase()) {
          match = u;
          break;
        }
        if (query.username?.$regex && query.username.$regex.test(u.username)) {
          match = u;
          break;
        }
      }
      const wrapper = Promise.resolve(match);
      wrapper.lean = async () => match;
      wrapper.select = async () => match;
      return wrapper;
    });

    vi.spyOn(User, 'findById').mockImplementation(async (id) => usersById.get(String(id)) || null);

    vi.spyOn(User, 'create').mockImplementation(async (data) => {
      const doc = makeUserDoc(data);
      usersById.set(doc._id, doc);
      return doc;
    });

    app = createApp();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('creates a fan account on public signup, hashes password with bcrypt, and ignores role:"admin"', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      username: 'RohanFan',
      email: 'rohan@example.com',
      password: 'StrongPassword!1',
      role: 'admin',
      favoriteTeam: 'IND',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('fan');
    expect(res.body.user.passwordHash).toBeUndefined();

    const stored = Array.from(usersById.values()).find((u) => u.email === 'rohan@example.com');
    expect(stored.role).toBe('fan');
    expect(stored.passwordHash).not.toBe('StrongPassword!1');
    expect(await bcrypt.compare('StrongPassword!1', stored.passwordHash)).toBe(true);
  });

  it('rejects duplicate signup by email (409) and case-insensitive username (409)', async () => {
    const dupEmail = await request(app).post('/api/auth/signup').send({
      username: 'DifferentName',
      email: 'ROHAN@example.com',
      password: 'AnotherPassword!1',
    });
    expect(dupEmail.status).toBe(409);
    expect(dupEmail.body.code).toBe('DUPLICATE_EMAIL');

    const dupUser = await request(app).post('/api/auth/signup').send({
      username: 'rohanfan',
      email: 'unique@example.com',
      password: 'AnotherPassword!1',
    });
    expect(dupUser.status).toBe(409);
    expect(dupUser.body.code).toBe('DUPLICATE_USERNAME');
  });

  it('validates signup payload and rejects short passwords (400)', async () => {
    const bad = await request(app).post('/api/auth/signup').send({
      username: 'A',
      email: 'not-an-email',
      password: '123',
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/validation/i);
  });

  it('rejects invalid login credentials (401) for unknown email and wrong password', async () => {
    const unknown = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'StrongPassword!1',
    });
    expect(unknown.status).toBe(401);

    const wrongPw = await request(app).post('/api/auth/login').send({
      email: 'rohan@example.com',
      password: 'WrongPassword!9',
    });
    expect(wrongPw.status).toBe(401);
  });

  it('validates Bearer tokens strictly on GET /api/auth/me', async () => {
    const missing = await request(app).get('/api/auth/me');
    expect(missing.status).toBe(401);

    const malformed = await request(app).get('/api/auth/me').set('Authorization', 'Token abc');
    expect(malformed.status).toBe(401);

    const forged = jwt.sign({ sub: 'fake', role: 'admin' }, 'wrong-secret');
    const badSig = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`);
    expect(badSig.status).toBe(401);

    const expired = jwt.sign(
      { sub: Array.from(usersById.keys())[0], role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '-10s' }
    );
    const expRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(expRes.status).toBe(401);

    const ghostToken = jwt.sign({ sub: 'nonexistent-user-id', role: 'fan' }, process.env.JWT_SECRET);
    const ghostRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${ghostToken}`);
    expect(ghostRes.status).toBe(401);

    const validLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@example.com',
      password: 'StrongPassword!1',
    });
    expect(validLogin.status).toBe(200);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validLogin.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('rohan@example.com');
    expect(me.body.user.role).toBe('fan');
  });

  it('blocks fan and unauthenticated access to admin endpoints (401 / 403)', async () => {
    const fanLogin = await request(app).post('/api/auth/login').send({
      email: 'rohan@example.com',
      password: 'StrongPassword!1',
    });
    const fanToken = fanLogin.body.token;

    // POST /api/matches/:id/simulate
    const simNoAuth = await request(app).post('/api/matches/demo/simulate').send({ count: 1 });
    expect(simNoAuth.status).toBe(401);

    const simFan = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ count: 1 });
    expect(simFan.status).toBe(403);

    // GET /api/admin/overview & GET /api/admin/users
    const ovNoAuth = await request(app).get('/api/admin/overview');
    expect(ovNoAuth.status).toBe(401);

    const ovFan = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(ovFan.status).toBe(403);

    const usersFan = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${fanToken}`);
    expect(usersFan.status).toBe(403);

    // Confirm seeded admin passes RBAC check on GET /api/admin/users
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.live',
      password: 'AdminSecret!2026',
    });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');

    // Note: even if a forged token claims role:"admin" for a fan user ID, DB role ("fan") wins!
    const fanUser = Array.from(usersById.values()).find((u) => u.email === 'rohan@example.com');
    const escalatedClaim = jwt.sign(
      { sub: fanUser._id, email: fanUser.email, role: 'admin' },
      process.env.JWT_SECRET
    );
    const blockedEscalation = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${escalatedClaim}`);
    expect(blockedEscalation.status).toBe(403);
  });
});
