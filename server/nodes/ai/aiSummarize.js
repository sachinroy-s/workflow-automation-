const { callAI } = require('../../services/ai/providers');
const { wrapUntrustedData, SYSTEM_GUARD } = require('../../services/ai/promptSafety');

module.exports = {
  type: 'ai_summarize',
  label: 'AI Summarize',
  category: 'ai',
  description: 'Summarizes incoming text using the configured AI provider.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'text',
      label: 'Input Text',
      type: 'textarea',
      required: true,
      placeholder: '{{ $json.body.content }}',
      supportsExpressions: true,
    },
    {
      name: 'style',
      label: 'Summary Style',
      type: 'select',
      options: ['concise', 'bullet_points', 'executive'],
      default: 'concise',
    },
    {
      name: 'maxTokens',
      label: 'Max Tokens',
      type: 'number',
      default: 256,
    },
    {
      name: 'provider',
      label: 'Provider Override (optional)',
      type: 'select',
      options: ['', 'mock', 'openai', 'anthropic', 'gemini'],
      default: '',
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const results = [];

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);
      const userPrompt = `Summarize the following content in ${resolved.style || 'concise'} style:\n${wrapUntrustedData(resolved.text)}`;

      const aiRes = await callAI({
        systemPrompt: `You are a precise summarization assistant. ${SYSTEM_GUARD}`,
        userPrompt,
        provider: resolved.provider || undefined,
        maxTokens: Number(resolved.maxTokens) || 256,
        signal: context.signal,
        mockHint: 'summarize',
      });

      if (context.recordAiUsage) context.recordAiUsage(aiRes.usage);

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          summary: aiRes.text,
          _ai: { provider: aiRes.provider, model: aiRes.model, usage: aiRes.usage },
        },
      });
    }

    return results;
  },
};
