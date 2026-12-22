import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { User } from '../src/models/User.js';
import { Prediction } from '../src/models/Prediction.js';
import { getLeaderboard } from '../src/services/predictionService.js';

describe('Leaderboard streak and accuracy computation', () => {
  let mongod;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });

  it('computes real consecutive hit streaks and accuracy percentages from settled predictions', async () => {
    const alice = await User.create({
      username: 'alice_streak',
      email: 'alice_streak@example.com',
      passwordHash: 'hashed',
      role: 'fan',
      points: 23,
      predictionsCount: 4,
      exactHits: 2,
      adjacentHits: 1,
    });

    const bob = await User.create({
      username: 'bob_zero',
      email: 'bob_zero@example.com',
      passwordHash: 'hashed',
      role: 'fan',
      points: 0,
      predictionsCount: 0,
      exactHits: 0,
      adjacentHits: 0,
    });

    // Oldest settled: miss -> then 3 consecutive hits (adjacent, exact, exact)
    const now = Date.now();
    await Prediction.insertMany([
      {
        matchId: 'demo',
        cycle: 1,
        userId: alice._id,
        username: alice.username,
        innings: 1,
        overNumber: 1,
        bucket: '0-5',
        status: 'settled',
        outcome: 'miss',
        pointsAwarded: 0,
        settledAt: new Date(now - 40000),
      },
      {
        matchId: 'demo',
        cycle: 1,
        userId: alice._id,
        username: alice.username,
        innings: 1,
        overNumber: 2,
        bucket: '6-10',
        status: 'settled',
        outcome: 'adjacent',
        pointsAwarded: 3,
        settledAt: new Date(now - 30000),
      },
      {
        matchId: 'demo',
        cycle: 1,
        userId: alice._id,
        username: alice.username,
        innings: 1,
        overNumber: 3,
        bucket: '6-10',
        status: 'settled',
        outcome: 'exact',
        pointsAwarded: 10,
        settledAt: new Date(now - 20000),
      },
      {
        matchId: 'demo',
        cycle: 1,
        userId: alice._id,
        username: alice.username,
        innings: 1,
        overNumber: 4,
        bucket: '11+',
        status: 'settled',
        outcome: 'exact',
        pointsAwarded: 10,
        settledAt: new Date(now - 10000),
      },
    ]);

    const board = await getLeaderboard(10);
    const aliceRow = board.find((r) => r.id === alice._id.toString());
    const bobRow = board.find((r) => r.id === bob._id.toString());

    expect(aliceRow).toBeDefined();
    expect(aliceRow.streak).toBe(3);
    expect(aliceRow.accuracyPct).toBe(75);
    expect(bobRow.streak).toBe(0);
    expect(bobRow.accuracyPct).toBe(0);
  });
});
