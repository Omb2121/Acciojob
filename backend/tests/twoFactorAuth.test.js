import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { LoginApproval } from '../src/models/LoginApproval.js';

describe('Cross-Device 2FA Phone Approval ("Yes, it\'s me")', () => {
  let mongod;
  let app;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'two-factor-test-secret-32chars-min!';
    delete process.env.RESEND_API_KEY;
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await LoginApproval.init();
    app = createApp();

    const signup = await request(app)
      .post('/api/auth/signup')
      .send({
        username: 'TwoFaFan',
        email: 'twofa@example.com',
        password: 'StrongPassword123!',
      });
    expect(signup.status).toBe(201);
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });

  it('rejects wrong password at 2FA start with HTTP 401', async () => {
    const res = await request(app)
      .post('/api/auth/login/2fa/start')
      .send({ email: 'twofa@example.com', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('completes full approve flow, issues JWT exactly once, and blocks tampering/replay', async () => {
    const start = await request(app)
      .post('/api/auth/login/2fa/start')
      .send({
        email: 'twofa@example.com',
        password: 'StrongPassword123!',
        frontendOrigin: 'http://127.0.0.1:5173',
      });
    expect(start.status).toBe(202);
    expect(start.body.matchCode).toMatch(/^\d{2}$/);
    expect(start.body.emailSent).toBe(false);
    expect(start.body.approvalUrl).toContain('/auth/approve?');

    const parsedUrl = new URL(start.body.approvalUrl);
    const challengeId = parsedUrl.searchParams.get('id');
    const secret = parsedUrl.searchParams.get('secret');
    const { pollSecret } = start.body;

    // Pending claim yields zero JWT
    const pendingClaim = await request(app)
      .post('/api/auth/login/2fa/claim')
      .send({ challengeId, pollSecret });
    expect(pendingClaim.status).toBe(200);
    expect(pendingClaim.body.status).toBe('pending');
    expect(pendingClaim.body.token).toBeUndefined();

    // Bad secret rejected
    const badDetails = await request(app).get(
      `/api/auth/login/2fa/details?id=${challengeId}&secret=0000000000000000`
    );
    expect(badDetails.status).toBe(404);

    // Valid phone details read
    const details = await request(app).get(
      `/api/auth/login/2fa/details?id=${challengeId}&secret=${secret}`
    );
    expect(details.status).toBe(200);
    expect(details.body.matchCode).toBe(start.body.matchCode);
    expect(details.body.email).toBe('twofa@example.com');
    expect(details.body.token).toBeUndefined();

    // Phone taps "Yes, it's me — Approve"
    const approve = await request(app)
      .post('/api/auth/login/2fa/respond')
      .send({ challengeId, secret, decision: 'approve' });
    expect(approve.status).toBe(200);
    expect(approve.body.status).toBe('approved');

    // Duplicate response blocked
    const dupRespond = await request(app)
      .post('/api/auth/login/2fa/respond')
      .send({ challengeId, secret, decision: 'deny' });
    expect(dupRespond.status).toBe(409);

    // Wrong pollSecret blocked
    const badClaim = await request(app)
      .post('/api/auth/login/2fa/claim')
      .send({ challengeId, pollSecret: 'ffffffffffffffffffffffff' });
    expect(badClaim.status).toBe(404);

    // Valid claim exchanges approval for real JWT exactly once
    const claim = await request(app)
      .post('/api/auth/login/2fa/claim')
      .send({ challengeId, pollSecret });
    expect(claim.status).toBe(200);
    expect(claim.body.status).toBe('approved');
    expect(typeof claim.body.token).toBe('string');
    expect(claim.body.user.role).toBe('fan');

    // Replay blocked
    const replayClaim = await request(app)
      .post('/api/auth/login/2fa/claim')
      .send({ challengeId, pollSecret });
    expect(replayClaim.status).toBe(410);
  });

  it('blocks JWT issuance when phone taps Deny', async () => {
    const start = await request(app)
      .post('/api/auth/login/2fa/start')
      .send({ email: 'twofa@example.com', password: 'StrongPassword123!' });
    const parsedUrl = new URL(start.body.approvalUrl);
    const challengeId = parsedUrl.searchParams.get('id');
    const secret = parsedUrl.searchParams.get('secret');

    const deny = await request(app)
      .post('/api/auth/login/2fa/respond')
      .send({ challengeId, secret, decision: 'deny' });
    expect(deny.status).toBe(200);
    expect(deny.body.status).toBe('denied');

    const claim = await request(app)
      .post('/api/auth/login/2fa/claim')
      .send({ challengeId, pollSecret: start.body.pollSecret });
    expect(claim.status).toBe(403);
    expect(claim.body.token).toBeUndefined();
  });
});
