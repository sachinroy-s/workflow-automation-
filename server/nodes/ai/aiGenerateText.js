const { callAI } = require('../../services/ai/providers');
const { SYSTEM_GUARD } = require('../../services/ai/promptSafety');

module.exports = {
  type: 'ai_generate',
  label: 'AI Generate Text',
  category: 'ai',
  description: 'Generates text from a customizable prompt template with expressions.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'systemPrompt',
      label: 'System Prompt',
      type: 'textarea',
      default: 'You are a helpful automation assistant.',
    },
    {
      name: 'prompt',
      label: 'Prompt Template',
      type: 'textarea',
      required: true,
      placeholder: 'Draft a reply for {{ $json.customer }}...',
      supportsExpressions: true,
    },
    {
      name: 'maxTokens',
      label: 'Max Tokens',
      type: 'number',
      default: 512,
    },
    {
      name: 'temperature',
      label: 'Temperature (0-1)',
      type: 'number',
      default: 0.4,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const results = [];

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);
      const aiRes = await callAI({
        systemPrompt: `${resolved.systemPrompt || ''} ${SYSTEM_GUARD}`.trim(),
        userPrompt: String(resolved.prompt || ''),
        maxTokens: Number(resolved.maxTokens) || 512,
        temperature: resolved.temperature !== undefined ? Number(resolved.temperature) : 0.4,
        signal: context.signal,
      });

      if (context.recordAiUsage) context.recordAiUsage(aiRes.usage);

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          generatedText: aiRes.text,
          _ai: { provider: aiRes.provider, model: aiRes.model, usage: aiRes.usage },
        },
      });
    }

    return results;
  },
};
