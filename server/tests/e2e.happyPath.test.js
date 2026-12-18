const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Workflow = require('../models/Workflow');
const Execution = require('../models/Execution');
const { loadNodes } = require('../nodes/registry');
const { executeWorkflow } = require('../engine/executor');
const { stripDangerousKeys } = require('../middleware/sanitizeInput');
const queue = require('../jobs/queue');

jest.mock('../jobs/queue', () => ({
  enqueueWorkflowExecution: jest.fn().mockResolvedValue({ id: 'job_e2e' }),
  registerWorkflowSchedule: jest.fn().mockResolvedValue(null),
  unregisterWorkflowSchedule: jest.fn().mockResolvedValue(null),
  closeQueues: jest.fn().mockResolvedValue(null),
}));

describe('Phase 13: E2E Happy Path & Security Hardening', () => {
  beforeAll(() => {
    loadNodes({ force: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('strips NoSQL operator keys and prototype-pollution keys', () => {
    const dirty = {
      email: 'alice@flowai.dev',
      $gt: '',
      nested: { $where: '1==1', safe: 'ok' },
    };
    const cleaned = stripDangerousKeys(dirty);
    expect(cleaned).toEqual({
      email: 'alice@flowai.dev',
      nested: { safe: 'ok' },
    });
  });

  it('completes full happy path: register -> build 4-node workflow -> queue -> execute -> inspect results', async () => {
    const users = new Map();
    const workflows = new Map();
    const executions = new Map();

    jest.spyOn(User, 'findOne').mockImplementation(async ({ email }) => {
      for (const u of users.values()) {
        if (u.email === email) return u;
      }
      return null;
    });
    jest.spyOn(User, 'create').mockImplementation(async (data) => {
      const doc = {
        _id: 'u_e2e',
        ...data,
        isActive: true,
        usage: { runsToday: 0, aiCallsToday: 0, totalRuns: 0, totalAiCalls: 0, lastResetDate: new Date().toISOString().slice(0, 10) },
        async save() {
          users.set(this._id, this);
          return this;
        },
        toSafeJSON() {
          return { id: this._id, name: this.name, email: this.email, role: this.role };
        },
      };
      users.set(doc._id, doc);
      return doc;
    });
    jest.spyOn(User, 'findById').mockImplementation(async (id) => users.get(id) || null);

    jest.spyOn(Workflow, 'create').mockImplementation(async (data) => {
      const doc = {
        _id: 'wf_e2e',
        ...data,
        async save() {
          workflows.set(this._id, this);
          return this;
        },
      };
      workflows.set(doc._id, doc);
      return doc;
    });
    jest.spyOn(Workflow, 'findById').mockImplementation(async (id) => workflows.get(id) || null);

    jest.spyOn(Execution, 'create').mockImplementation(async (data) => {
      const doc = {
        _id: 'exec_e2e',
        ...data,
        nodeResults: [],
        async save() {
          executions.set(this._id, this);
          return this;
        },
      };
      executions.set(doc._id, doc);
      return doc;
    });
    jest.spyOn(Execution, 'findById').mockImplementation((id) => {
      const doc = executions.get(id) || null;
      return {
        populate: async () => doc,
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
    });

    // 1. Register user
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'E2E User',
      email: 'e2e@flowai.dev',
      password: 'Password123!',
    });
    expect(regRes.statusCode).toBe(201);
    const token = regRes.body.accessToken;

    // 2. Create 4-node workflow (Manual -> Set -> IF -> AI Summarize)
    const wfRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'E2E 4-Node Flow',
        nodes: [
          { id: 'n1', type: 'manual_trigger', name: 'Start', params: { payload: { text: 'FlowAI automates workflows cleanly', enabled: true } } },
          { id: 'n2', type: 'set_fields', name: 'Prepare', params: { fields: { ready: '{{ $json.enabled }}' } } },
          { id: 'n3', type: 'if_condition', name: 'Check', params: { leftValue: '{{ $json.ready }}', operator: 'equals', rightValue: 'true' } },
          { id: 'n4', type: 'ai_summarize', name: 'Summarize', params: { text: '{{ $json.text }}', style: 'concise' } },
        ],
        connections: [
          { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
          { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
          { from: 'n3', fromPort: 'true', to: 'n4', toPort: 'main' },
        ],
      });
    expect(wfRes.statusCode).toBe(201);

    // 3. Queue execution via API
    const runRes = await request(app)
      .post('/api/workflows/wf_e2e/execute')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(runRes.statusCode).toBe(202);
    expect(runRes.body.execution.status).toBe('queued');
    expect(queue.enqueueWorkflowExecution).toHaveBeenCalledTimes(1);

    // 4. Simulate worker executing the queued job
    const workflow = workflows.get('wf_e2e');
    const execution = executions.get('exec_e2e');
    await executeWorkflow({ workflow, execution });

    // 5. Inspect execution results via API
    const detailRes = await request(app)
      .get('/api/executions/exec_e2e')
      .set('Authorization', `Bearer ${token}`);
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.body.execution.status).toBe('success');
    expect(detailRes.body.execution.nodeResults).toHaveLength(4);
    expect(detailRes.body.execution.aiUsage.aiCalls).toBe(1);
  });
});
