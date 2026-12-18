const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const { assertOwnership } = require('../middleware/auth');

// In-memory store backing mocked Mongoose User methods
const users = new Map();
let idCounter = 1;

function createMockUserDoc(data) {
  const doc = {
    _id: data._id || `user_${idCounter++}`,
    name: data.name,
    email: data.email.toLowerCase(),
    passwordHash: data.passwordHash,
    role: data.role || 'user',
    isActive: data.isActive !== undefined ? data.isActive : true,
    emailVerified: data.emailVerified || false,
    emailVerificationTokenHash: data.emailVerificationTokenHash || null,
    emailVerificationExpires: data.emailVerificationExpires || null,
    passwordResetTokenHash: data.passwordResetTokenHash || null,
    passwordResetExpires: data.passwordResetExpires || null,
    refreshTokenHash: data.refreshTokenHash || null,
    usage: data.usage || { runsToday: 0, aiCallsToday: 0, totalRuns: 0, totalAiCalls: 0 },
    createdAt: data.createdAt || new Date(),
    updatedAt: new Date(),
    async save() {
      this.updatedAt = new Date();
      users.set(this._id, this);
      return this;
    },
    toSafeJSON() {
      return {
        id: this._id,
        name: this.name,
        email: this.email,
        role: this.role,
        isActive: this.isActive,
        emailVerified: this.emailVerified,
        usage: this.usage,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt,
      };
    },
  };
  return doc;
}

describe('Auth & Protected Routes', () => {
  beforeEach(() => {
    users.clear();
    idCounter = 1;

    jest.spyOn(User, 'findOne').mockImplementation(async (query) => {
      for (const user of users.values()) {
        if (query.email && user.email === query.email) return user;
        if (
          query.emailVerificationTokenHash &&
          user.emailVerificationTokenHash === query.emailVerificationTokenHash &&
          user.emailVerificationExpires > query.emailVerificationExpires.$gt
        ) {
          return user;
        }
        if (
          query.passwordResetTokenHash &&
          user.passwordResetTokenHash === query.passwordResetTokenHash &&
          user.passwordResetExpires > query.passwordResetExpires.$gt
        ) {
          return user;
        }
      }
      return null;
    });

    jest.spyOn(User, 'findById').mockImplementation(async (id) => {
      return users.get(id) || null;
    });

    jest.spyOn(User, 'create').mockImplementation(async (data) => {
      const doc = createMockUserDoc(data);
      users.set(doc._id, doc);
      return doc;
    });

    jest.spyOn(User, 'findByIdAndUpdate').mockImplementation(async (id, update) => {
      const user = users.get(id);
      if (user && update.$set) {
        Object.assign(user, update.$set);
      }
      return user || null;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects invalid registration payload with 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.details)).toBe(true);
  });

  it('registers, accesses /me, refreshes token, and logs out', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Demo',
      email: 'alice@flowai.dev',
      password: 'Password123!',
    });

    expect(regRes.statusCode).toBe(201);
    expect(regRes.body.user.email).toBe('alice@flowai.dev');
    expect(regRes.body.user.passwordHash).toBeUndefined();
    expect(regRes.body.accessToken).toBeDefined();

    const cookies = regRes.headers['set-cookie'];
    expect(cookies).toBeDefined();

    // Protected route without token fails
    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.statusCode).toBe(401);

    // Protected route with token succeeds
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${regRes.body.accessToken}`);
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.user.name).toBe('Alice Demo');

    // Refresh token rotation
    const refreshRes = await request(app).post('/api/auth/refresh').set('Cookie', cookies);
    expect(refreshRes.statusCode).toBe(200);
    expect(refreshRes.body.accessToken).toBeDefined();

    // Logout clears session
    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', cookies);
    expect(logoutRes.statusCode).toBe(200);
  });

  it('enforces ownership checks and admin bypass', () => {
    expect(() =>
      assertOwnership('user_1', { id: 'user_2', role: 'user' })
    ).toThrow('You do not have access to this resource');

    expect(() =>
      assertOwnership('user_1', { id: 'user_2', role: 'admin' })
    ).not.toThrow();
  });
});
