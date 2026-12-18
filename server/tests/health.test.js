const request = require('supertest');
const app = require('../app');

describe('Health & Error Handling', () => {
  it('GET /api/health returns 200, dependency checks, and correlation ID header', async () => {
    const res = await request(app).get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(['ok', 'degraded']).toContain(res.body.status);
    expect(res.body.checks).toBeDefined();
    expect(['ok', 'down']).toContain(res.body.checks.mongodb);
    expect(['ok', 'down']).toContain(res.body.checks.redis);
    expect(res.body.service).toBe('flowai-server');
    expect(res.headers['x-correlation-id']).toBeDefined();
  });

  it('GET /api/unknown-route returns 404 in standard error format', async () => {
    const res = await request(app).get('/api/unknown-route');

    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({
      code: 'NOT_FOUND',
      message: 'Route GET /api/unknown-route not found',
      details: null,
    });
  });
});
