const { loadNodes } = require('../nodes/registry');
const providers = require('../services/ai/providers');
const { generateWorkflowFromPrompt } = require('../services/ai/workflowGenerator');

describe('Phase 12: Generate Workflow from Prompt', () => {
  beforeAll(() => {
    loadNodes({ force: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('generates and validates a multi-node workflow from plain English in mock mode', async () => {
    const res = await generateWorkflowFromPrompt(
      'When a webhook arrives, summarize the content with AI and send it to Telegram'
    );

    expect(res.workflow.nodes.length).toBe(3);
    expect(res.workflow.nodes.map((n) => n.type)).toEqual([
      'webhook_trigger',
      'ai_summarize',
      'telegram_message',
    ]);
    expect(res.workflow.connections).toHaveLength(2);
  });

  it('rejects raw LLM output with hallucinated/unknown node types', async () => {
    jest.spyOn(providers, 'callAI').mockResolvedValue({
      text: JSON.stringify({
        name: 'Bad Workflow',
        nodes: [
          { id: 'n1', type: 'manual_trigger', name: 'Start' },
          { id: 'n2', type: 'hallucinated_magic_node', name: 'Magic' },
        ],
        connections: [{ from: 'n1', to: 'n2' }],
      }),
      provider: 'mock',
      model: 'mock',
      usage: {},
    });

    await expect(generateWorkflowFromPrompt('Do magic')).rejects.toThrow('unknown node type');
  });

  it('rejects raw LLM output containing cycles', async () => {
    jest.spyOn(providers, 'callAI').mockResolvedValue({
      text: JSON.stringify({
        name: 'Cyclic Workflow',
        nodes: [
          { id: 'n1', type: 'manual_trigger', name: 'Start' },
          { id: 'n2', type: 'set_fields', name: 'A' },
          { id: 'n3', type: 'set_fields', name: 'B' },
        ],
        connections: [
          { from: 'n1', to: 'n2' },
          { from: 'n2', to: 'n3' },
          { from: 'n3', to: 'n2' },
        ],
      }),
      provider: 'mock',
      model: 'mock',
      usage: {},
    });

    await expect(generateWorkflowFromPrompt('Loop forever')).rejects.toThrow('cycle');
  });
});
