const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Workflow = require('../models/Workflow');
const Webhook = require('../models/Webhook');
const Execution = require('../models/Execution');
const queue = require('../jobs/queue');
const { signAccessToken } = require('../utils/tokens');

jest.mock('../jobs/queue', () => ({
  enqueueWorkflowExecution: jest.fn().mockResolvedValue({ id: 'job_1' }),
  registerWorkflowSchedule: jest.fn().mockResolvedValue(null),
  unregisterWorkflowSchedule: jest.fn().mockResolvedValue(null),
  closeQueues: jest.fn().mockResolvedValue(null),
}));

describe('Phase 5: Webhooks, Secret Header & BullMQ Dispatch', () => {
  const user = { _id: 'u1', id: 'u1', name: 'Alice', email: 'a@flowai.dev', role: 'user', isActive: true };
  let token;

  beforeEach(() => {
    token = signAccessToken(user);
    jest.spyOn(User, 'findById').mockResolvedValue(user);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('registers test/production webhooks, enforces secret, and queues execution with sanitized payload', async () => {
    const wf = {
      _id: 'wf_hook_1',
      ownerId: 'u1',
      isActive: true,
      nodes: [
        {
          id: 'n1',
          type: 'webhook_trigger',
          name: 'Webhook',
          params: { method: 'POST', responseMode: 'immediate', authSecret: 'top-secret-123' },
        },
      ],
      connections: [],
    };

    jest.spyOn(Workflow, 'findById').mockResolvedValue(wf);

    const hooksStore = new Map();
    jest.spyOn(Webhook, 'findOne').mockImplementation(async (query) => {
      for (const h of hooksStore.values()) {
        if (query.workflowId && query.mode && h.workflowId === query.workflowId && h.mode === query.mode) {
          return h;
        }
        if (query.token && query.mode && h.token === query.token && h.mode === query.mode) {
          return h;
        }
      }
      return null;
    });

    jest.spyOn(Webhook, 'create').mockImplementation(async (data) => {
      const doc = {
        ...data,
        _id: `hook_${data.mode}`,
        async save() {
          hooksStore.set(this._id, this);
          return this;
        },
      };
      hooksStore.set(doc._id, doc);
      return doc;
    });

    const execCreateSpy = jest.spyOn(Execution, 'create').mockImplementation(async (data) => ({
      _id: 'exec_123',
      ...data,
    }));

    const enqueueSpy = queue.enqueueWorkflowExecution;
    enqueueSpy.mockClear();

    // 1. Register webhooks
    const regRes = await request(app)
      .post('/api/webhooks/workflows/wf_hook_1/register')
      .set('Authorization', `Bearer ${token}`);

    expect(regRes.statusCode).toBe(200);
    expect(regRes.body.webhooks.test.url).toContain('/api/hooks/test/');
    expect(regRes.body.webhooks.production.url).toContain('/api/hooks/prod/');

    const prodUrl = regRes.body.webhooks.production.url;

    // 2. Reject missing/wrong secret
    const unauthHook = await request(app).post(prodUrl).send({ hello: 'world' });
    expect(unauthHook.statusCode).toBe(401);
    expect(unauthHook.body.code).toBe('INVALID_WEBHOOK_SECRET');

    // 3. Valid secret queues execution & strips x-webhook-secret from triggerData
    const okHook = await request(app)
      .post(prodUrl)
      .set('x-webhook-secret', 'top-secret-123')
      .send({ event: 'order.created' });

    expect(okHook.statusCode).toBe(202);
    expect(okHook.body.queued).toBe(true);
    expect(okHook.body.executionId).toBe('exec_123');
    expect(execCreateSpy).toHaveBeenCalledTimes(1);
    expect(enqueueSpy).toHaveBeenCalledTimes(1);

    const passedTriggerData = execCreateSpy.mock.calls[0][0].triggerData;
    expect(passedTriggerData._untrustedInput).toBe(true);
    expect(passedTriggerData.headers['x-webhook-secret']).toBeUndefined();
    expect(passedTriggerData.body).toEqual({ event: 'order.created' });
  });
});
