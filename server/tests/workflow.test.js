const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Workflow = require('../models/Workflow');
const { signAccessToken } = require('../utils/tokens');

const workflows = new Map();
let wfCounter = 1;

function createMockWorkflowDoc(data) {
  const doc = {
    _id: data._id || `wf_${wfCounter++}`,
    ownerId: data.ownerId,
    name: data.name,
    description: data.description || '',
    nodes: data.nodes || [],
    connections: data.connections || [],
    settings: data.settings || { timeout: 300000, errorWorkflowId: null },
    status: data.status || 'draft',
    isActive: Boolean(data.isActive),
    tags: data.tags || [],
    version: data.version || 1,
    versions: data.versions || [],
    createdAt: new Date(),
    updatedAt: new Date(),
    async save() {
      this.updatedAt = new Date();
      workflows.set(this._id, this);
      return this;
    },
    async deleteOne() {
      workflows.delete(this._id);
    },
  };
  return doc;
}

describe('Workflow CRUD & Ownership', () => {
  const userA = { _id: 'user_a', id: 'user_a', name: 'Alice', email: 'a@flowai.dev', role: 'user', isActive: true };
  const userB = { _id: 'user_b', id: 'user_b', name: 'Bob', email: 'b@flowai.dev', role: 'user', isActive: true };
  let tokenA;
  let tokenB;

  beforeEach(() => {
    workflows.clear();
    wfCounter = 1;
    tokenA = signAccessToken(userA);
    tokenB = signAccessToken(userB);

    jest.spyOn(User, 'findById').mockImplementation(async (id) => {
      if (id === 'user_a') return userA;
      if (id === 'user_b') return userB;
      return null;
    });

    jest.spyOn(Workflow, 'create').mockImplementation(async (data) => {
      const doc = createMockWorkflowDoc(data);
      workflows.set(doc._id, doc);
      return doc;
    });

    jest.spyOn(Workflow, 'findById').mockImplementation((id) => {
      const doc = workflows.get(id) || null;
      return {
        select: () => Promise.resolve(doc),
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
    });

    jest.spyOn(Workflow, 'countDocuments').mockImplementation(async (filter) => {
      return [...workflows.values()].filter((w) => !filter.ownerId || w.ownerId === filter.ownerId).length;
    });

    jest.spyOn(Workflow, 'find').mockImplementation((filter) => {
      const list = [...workflows.values()].filter((w) => !filter.ownerId || w.ownerId === filter.ownerId);
      return {
        select: () => ({
          sort: () => ({
            skip: () => ({
              limit: () => ({
                lean: async () => list,
              }),
            }),
          }),
        }),
      };
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates, lists, updates, duplicates, exports, and enforces ownership', async () => {
    // Create workflow as user A
    const createRes = await request(app)
      .post('/api/workflows')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Daily AI Digest', description: 'Summarizes news', tags: ['ai'] });

    expect(createRes.statusCode).toBe(201);
    const wfId = createRes.body.workflow._id;
    expect(createRes.body.workflow.version).toBe(1);

    // User B cannot access User A's workflow
    const forbiddenRes = await request(app)
      .get(`/api/workflows/${wfId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenRes.statusCode).toBe(403);

    // User A can update and increment version
    const updateRes = await request(app)
      .patch(`/api/workflows/${wfId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Daily AI Digest v2' });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.workflow.version).toBe(2);

    // Duplicate
    const dupRes = await request(app)
      .post(`/api/workflows/${wfId}/duplicate`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dupRes.statusCode).toBe(201);
    expect(dupRes.body.workflow.name).toContain('(Copy)');

    // Export
    const exportRes = await request(app)
      .get(`/api/workflows/${wfId}/export`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(exportRes.statusCode).toBe(200);
    expect(exportRes.body.workflow.name).toBe('Daily AI Digest v2');
  });
});
