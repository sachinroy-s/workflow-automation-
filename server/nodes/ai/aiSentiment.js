const { callAI } = require('../../services/ai/providers');
const { wrapUntrustedData, SYSTEM_GUARD } = require('../../services/ai/promptSafety');

module.exports = {
  type: 'ai_sentiment',
  label: 'AI Sentiment',
  category: 'ai',
  description: 'Analyzes sentiment (positive, neutral, negative) and score.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'text',
      label: 'Input Text',
      type: 'textarea',
      required: true,
      placeholder: '{{ $json.feedback }}',
      supportsExpressions: true,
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
      const userPrompt = `Analyze the sentiment of the data below. Return JSON: {"sentiment": "positive"|"neutral"|"negative", "score": number, "reasoning": string}\n${wrapUntrustedData(resolved.text)}`;

      const aiRes = await callAI({
        systemPrompt: `You are a sentiment analysis engine. ${SYSTEM_GUARD}`,
        userPrompt,
        maxTokens: Number(resolved.maxTokens) || 150,
        jsonMode: true,
        signal: context.signal,
        mockHint: 'sentiment',
      });

      if (context.recordAiUsage) context.recordAiUsage(aiRes.usage);

      let parsed;
      try {
        parsed = JSON.parse(aiRes.text);
      } catch {
        parsed = { sentiment: 'neutral', score: 0, raw: aiRes.text };
      }

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          sentiment: parsed,
          _ai: { provider: aiRes.provider, model: aiRes.model, usage: aiRes.usage },
        },
      });
    }

    return results;
  },
};
