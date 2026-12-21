import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { getDbDiagnostics, maskMongoUri } from '../../src/config/db.js';

describe('DB & Health Diagnostic Regression Tests', () => {
  it('masks MongoDB credentials completely so secrets never leak in logs', () => {
    const atlas = 'mongodb+srv://cricketUser:SuperSecretP@ss123@cluster0.abcde.mongodb.net/krikbuzz_live';
    const masked = maskMongoUri(atlas);
    expect(masked).not.toContain('SuperSecretP@ss123');
    expect(masked).toContain('cricketUser:***@');
    expect(maskMongoUri('')).toBe('(empty)');
  });

  it('reports honest degraded status and dbConnected=false when MongoDB is disconnected', async () => {
    const diag = getDbDiagnostics();
    expect(diag.connected).toBe(false);

    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.dbConnected).toBe(false);
    expect(res.body.dbMode).toMatch(/disconnected/);
    expect(typeof res.body.dbReadyState).toBe('number');
  });
});
