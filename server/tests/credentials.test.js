const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const Credential = require('../models/Credential');
const { encryptSecret, decryptSecret } = require('../utils/crypto');
const { signAccessToken } = require('../utils/tokens');
const { loadNodes } = require('../nodes/registry');
const { executeWorkflow } = require('../engine/executor');

describe('Phase 8: Credentials Encryption & Action Nodes', () => {
  beforeAll(() => {
    loadNodes({ force: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('encrypts and decrypts secrets with AES-256-GCM', () => {
    const secret = { botToken: '123456:ABC-DEF', extra: true };
    const encrypted = encryptSecret(secret);

    expect(encrypted.encryptedData).toBeDefined();
    expect(encrypted.iv).toHaveLength(24);
    expect(encrypted.authTag).toHaveLength(32);
    expect(encrypted.encryptedData).not.toContain('123456:ABC-DEF');

    const decrypted = decryptSecret(encrypted);
    expect(decrypted).toEqual(secret);
  });

  it('creates, lists, and tests credentials without ever returning decrypted secrets', async () => {
    const user = { _id: 'u1', id: 'u1', name: 'Alice', email: 'a@flowai.dev', role: 'user', isActive: true };
    const token = signAccessToken(user);
    jest.spyOn(User, 'findById').mockResolvedValue(user);

    const store = new Map();
    jest.spyOn(Credential, 'create').mockImplementation(async (data) => {
      const doc = {
        _id: 'cred_1',
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
        toSafeJSON() {
          return {
            id: this._id,
            _id: this._id,
            ownerId: this.ownerId,
            name: this.name,
            type: this.type,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
          };
        },
      };
      store.set(doc._id, doc);
      return doc;
    });

    jest.spyOn(Credential, 'findById').mockImplementation(async (id) => store.get(id) || null);

    const createRes = await request(app)
      .post('/api/credentials')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'My Telegram Bot',
        type: 'telegram',
        data: { botToken: 'super-secret-bot-token' },
      });

    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.credential.encryptedData).toBeUndefined();
    expect(JSON.stringify(createRes.body)).not.toContain('super-secret-bot-token');

    const testRes = await request(app)
      .post('/api/credentials/cred_1/test')
      .set('Authorization', `Bearer ${token}`);

    expect(testRes.statusCode).toBe(200);
    expect(testRes.body.ok).toBe(true);
    expect(JSON.stringify(testRes.body)).not.toContain('super-secret-bot-token');
  });

  it('executes Send Email, Telegram, Discord, and WriteLog nodes in simulated mode', async () => {
    const workflow = {
      _id: 'wf_actions',
      nodes: [
        {
          id: 't1',
          type: 'manual_trigger',
          name: 'Start',
          params: { payload: { email: 'user@example.com', msg: 'Hello FlowAI' } },
        },
        {
          id: 'a1',
          type: 'send_email',
          name: 'Email',
          params: { to: '{{ $json.email }}', subject: 'Hi', text: '{{ $json.msg }}' },
        },
        {
          id: 'a2',
          type: 'telegram_message',
          name: 'Telegram',
          params: { chatId: '999', text: '{{ $json.msg }}' },
        },
        {
          id: 'a3',
          type: 'discord_webhook',
          name: 'Discord',
          params: { webhookUrl: 'mock', content: '{{ $json.msg }}' },
        },
        {
          id: 'a4',
          type: 'write_log',
          name: 'Log',
          params: { level: 'info', message: 'Sent notifications for {{ $json.email }}' },
        },
      ],
      connections: [
        { from: 't1', to: 'a1' },
        { from: 'a1', to: 'a2' },
        { from: 'a2', to: 'a3' },
        { from: 'a3', to: 'a4' },
      ],
    };

    const res = await executeWorkflow({ workflow });
    expect(res.status).toBe('success');
    const finalJson = res.nodeResults[4].output[0].json;
    expect(finalJson.emailSent).toBe(true);
    expect(finalJson.telegramSent).toBe(true);
    expect(finalJson.discordSent).toBe(true);
    expect(finalJson._logged.level).toBe('info');
  });
});
