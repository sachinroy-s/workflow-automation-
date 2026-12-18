const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const { signAccessToken } = require('../utils/tokens');
const { resolveExpressions } = require('../engine/expressionResolver');
const { validateGraph } = require('../engine/graphValidator');
const { executeWorkflow, truncateForStorage } = require('../engine/executor');
const { assertSafeUrl, isPrivateOrReservedIP } = require('../utils/ssrfGuard');
const { loadNodes, listNodes } = require('../nodes/registry');

describe('Phase 3: Node Registry, Expression Resolver, SSRF & Engine v1', () => {
  beforeAll(() => {
    loadNodes({ force: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('auto-loads 3 core nodes and exposes them via GET /api/nodes', async () => {
    const user = { _id: 'u1', id: 'u1', name: 'Tester', email: 't@flowai.dev', role: 'user', isActive: true };
    jest.spyOn(User, 'findById').mockResolvedValue(user);
    const token = signAccessToken(user);

    const res = await request(app)
      .get('/api/nodes')
      .set('Authorization', `Bearer ${token}`);

    expect(res.statusCode).toBe(200);
    const types = res.body.nodes.map((n) => n.type);
    expect(types).toContain('manual_trigger');
    expect(types).toContain('http_request');
    expect(types).toContain('set_fields');
    expect(listNodes().length).toBeGreaterThanOrEqual(3);
  });

  it('resolves $json and $node["Name"].json expressions safely without eval', () => {
    const context = {
      currentJson: { user: { name: 'Alice', score: 42 }, tags: ['pro', 'ai'] },
      nodeOutputsByName: {
        'Manual Trigger': [{ json: { requestId: 'req-999' } }],
      },
    };

    expect(resolveExpressions('{{ $json.user.name }}', context)).toBe('Alice');
    expect(resolveExpressions('{{ $json.user.score }}', context)).toBe(42);
    expect(resolveExpressions('{{ $json.tags[1] }}', context)).toBe('ai');
    expect(
      resolveExpressions('Hi {{ $json.user.name }}, ref={{ $node["Manual Trigger"].json.requestId }}', context)
    ).toBe('Hi Alice, ref=req-999');

    // Blocks prototype pollution keys
    expect(resolveExpressions('{{ $json.__proto__ }}', context)).toBeUndefined();
    expect(resolveExpressions('{{ $json.constructor }}', context)).toBeUndefined();
  });

  it('blocks SSRF targets (localhost, private IPs, cloud metadata)', async () => {
    expect(isPrivateOrReservedIP('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIP('10.0.0.5')).toBe(true);
    expect(isPrivateOrReservedIP('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIP('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIP('8.8.8.8')).toBe(false);

    await expect(assertSafeUrl('http://localhost:5000/api/health', { skipDns: true })).rejects.toThrow();
    await expect(assertSafeUrl('http://127.0.0.1:6379', { skipDns: true })).rejects.toThrow();
    await expect(assertSafeUrl('http://169.254.169.254/latest/meta-data', { skipDns: true })).rejects.toThrow();
    await expect(assertSafeUrl('file:///etc/passwd', { skipDns: true })).rejects.toThrow();
    await expect(assertSafeUrl('https://8.8.8.8/dns-query', { skipDns: true })).resolves.toBe(
      'https://8.8.8.8/dns-query'
    );
  });

  it('validates graph: rejects missing trigger, orphan connections, and cycles', () => {
    expect(() => validateGraph([], [])).toThrow('at least one node');

    expect(() =>
      validateGraph([{ id: 'n1', type: 'set_fields', name: 'Set' }], [])
    ).toThrow('one trigger node');

    expect(() =>
      validateGraph(
        [{ id: 't1', type: 'manual_trigger', name: 'Trigger' }],
        [{ from: 't1', to: 'missing_node' }]
      )
    ).toThrow('missing node');

    expect(() =>
      validateGraph(
        [
          { id: 't1', type: 'manual_trigger', name: 'Trigger' },
          { id: 'n1', type: 'set_fields', name: 'A' },
          { id: 'n2', type: 'set_fields', name: 'B' },
        ],
        [
          { from: 't1', to: 'n1' },
          { from: 'n1', to: 'n2' },
          { from: 'n2', to: 'n1' },
        ]
      )
    ).toThrow('cycle');
  });

  it('executes a 3-node workflow (Manual -> Set -> Set) and truncates >100KB outputs', async () => {
    const workflow = {
      _id: 'wf_test',
      nodes: [
        {
          id: 'n1',
          type: 'manual_trigger',
          name: 'Start',
          params: { payload: { customer: 'Acme Corp', count: 3 } },
        },
        {
          id: 'n2',
          type: 'set_fields',
          name: 'Enrich',
          params: {
            fields: {
              greeting: 'Hello {{ $json.customer }}',
              doubled: '{{ $json.count }}',
            },
          },
        },
        {
          id: 'n3',
          type: 'set_fields',
          name: 'Finalize',
          params: {
            fields: {
              summary: '{{ $node["Enrich"].json.greeting }} ({{ $node["Start"].json.count }})',
            },
          },
        },
      ],
      connections: [
        { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
        { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
      ],
      settings: { timeout: 10000 },
    };

    const result = await executeWorkflow({ workflow });
    expect(result.status).toBe('success');
    expect(result.nodeResults).toHaveLength(3);
    expect(result.nodeResults[2].output[0].json.summary).toBe('Hello Acme Corp (3)');

    // Truncation check (> 100KB)
    const bigPayload = { text: 'x'.repeat(120 * 1024) };
    const truncated = truncateForStorage(bigPayload);
    expect(truncated._truncated).toBe(true);
    expect(truncated.originalBytes).toBeGreaterThan(100 * 1024);
  });
});
