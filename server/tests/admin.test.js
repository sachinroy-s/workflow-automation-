const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Workflow = require('../models/Workflow');
const Execution = require('../models/Execution');
const { signAccessToken } = require('../utils/tokens');
const { checkAndIncrementRunLimit, checkAndIncrementAiLimit } = require('../services/usageLimiter');
const env = require('../config/env');

describe('Phase 11: Admin RBAC & Usage Limits', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('blocks non-admin users from /api/admin/metrics with 403 FORBIDDEN', async () => {
    const regularUser = { _id: 'u1', id: 'u1', name: 'User', email: 'u@flowai.dev', role: 'user', isActive: true };
    jest.spyOn(User, 'findById').mockResolvedValue(regularUser);
    const token = signAccessToken(regularUser);

    const res = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', `Bearer ${token}`);

    expect(res.statusCode).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('allows admin users to fetch /api/admin/metrics', async () => {
    const adminUser = { _id: 'adm1', id: 'adm1', name: 'Admin', email: 'adm@flowai.dev', role: 'admin', isActive: true };
    jest.spyOn(User, 'findById').mockResolvedValue(adminUser);
    jest.spyOn(User, 'countDocuments').mockResolvedValue(5);
    jest.spyOn(Workflow, 'countDocuments').mockResolvedValue(12);
    jest.spyOn(Execution, 'countDocuments').mockResolvedValue(40);
    const token = signAccessToken(adminUser);

    const res = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', `Bearer ${token}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.metrics.totalUsers).toBe(5);
    expect(res.body.metrics.totalWorkflows).toBe(12);
    expect(res.body.metrics.totalExecutions).toBe(40);
  });

  it('enforces daily run limit per user', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const userDoc = {
      _id: 'u_limit',
      role: 'user',
      usage: {
        runsToday: env.MAX_RUNS_PER_DAY,
        aiCallsToday: 0,
        totalRuns: env.MAX_RUNS_PER_DAY,
        totalAiCalls: 0,
        lastResetDate: today,
      },
      save: jest.fn(),
    };
    jest.spyOn(User, 'findById').mockResolvedValue(userDoc);

    await expect(checkAndIncrementRunLimit('u_limit')).rejects.toThrow('Daily workflow run limit');
  });

  it('enforces daily AI call limit per user with 429', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const userDoc = {
      _id: 'u_ai_limit',
      role: 'user',
      usage: {
        runsToday: 0,
        aiCallsToday: env.MAX_AI_CALLS_PER_DAY,
        totalRuns: 0,
        totalAiCalls: env.MAX_AI_CALLS_PER_DAY,
        lastResetDate: today,
      },
      save: jest.fn(),
    };
    jest.spyOn(User, 'findById').mockResolvedValue(userDoc);

    await expect(checkAndIncrementAiLimit('u_ai_limit', 1)).rejects.toMatchObject({
      statusCode: 429,
      code: 'AI_LIMIT_EXCEEDED',
    });
  });
});
