import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { PushSubscription } from '../src/models/PushSubscription.js';

describe('VAPID Web Push Notification Subscriptions', () => {
  let mongod;
  let app;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await PushSubscription.init();
    app = createApp();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });

  it('serves a valid VAPID public key, saves and removes subscriptions cleanly', async () => {
    const keyRes = await request(app).get('/api/notifications/vapid-public-key');
    expect(keyRes.status).toBe(200);
    expect(typeof keyRes.body.publicKey).toBe('string');
    expect(keyRes.body.publicKey.length).toBeGreaterThan(20);

    const endpoint = 'https://push.example.com/sub/test-krikbuzz-1';
    const badSub = await request(app)
      .post('/api/notifications/subscribe')
      .send({ subscription: { endpoint: 'not-a-url', keys: { p256dh: 'x', auth: 'y' } } });
    expect(badSub.status).toBe(400);

    const sub = await request(app)
      .post('/api/notifications/subscribe')
      .send({
        matchId: 'demo',
        subscription: {
          endpoint,
          keys: {
            p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
            auth: 'tBHItJI5svbpez7KI4CCXg',
          },
        },
      });
    expect(sub.status).toBe(201);
    expect(sub.body.subscribed).toBe(true);
    expect(await PushSubscription.countDocuments({ endpoint })).toBe(1);

    const unsub = await request(app)
      .delete('/api/notifications/unsubscribe')
      .send({ endpoint });
    expect(unsub.status).toBe(200);
    expect(await PushSubscription.countDocuments({ endpoint })).toBe(0);
  });
});
