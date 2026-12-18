const { callAI } = require('../../services/ai/providers');
const { wrapUntrustedData, SYSTEM_GUARD } = require('../../services/ai/promptSafety');

module.exports = {
  type: 'ai_classify',
  label: 'AI Classify',
  category: 'ai',
  description: 'Classifies text into one of the specified categories.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'text',
      label: 'Input Text',
      type: 'textarea',
      required: true,
      placeholder: '{{ $json.message }}',
      supportsExpressions: true,
    },
    {
      name: 'categories',
      label: 'Categories (comma-separated)',
      type: 'string',
      required: true,
      default: 'support, billing, sales, spam',
    },
    {
      name: 'maxTokens',
      label: 'Max Tokens',
      type: 'number',
      default: 150,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const results = [];

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);
      const categories = resolved.categories || 'general, other';
      const userPrompt = `Classify the data below into one of these categories: ${categories}\nRespond with JSON: {"category": string, "confidence": number, "reasoning": string}\n${wrapUntrustedData(resolved.text)}`;

      const aiRes = await callAI({
        systemPrompt: `You are a strict JSON classifier. ${SYSTEM_GUARD}`,
        userPrompt,
        maxTokens: Number(resolved.maxTokens) || 150,
        jsonMode: true,
        signal: context.signal,
        mockHint: 'classify',
      });

      if (context.recordAiUsage) context.recordAiUsage(aiRes.usage);

      let parsed;
      try {
        parsed = JSON.parse(aiRes.text);
      } catch {
        parsed = { category: categories.split(',')[0].trim(), confidence: 0.5, raw: aiRes.text };
      }

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          classification: parsed,
          _ai: { provider: aiRes.provider, model: aiRes.model, usage: aiRes.usage },
        },
      });
    }

    return results;
  },
};
