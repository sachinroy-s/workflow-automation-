const { z } = require('zod');
const { callAI } = require('../../services/ai/providers');
const { wrapUntrustedData, SYSTEM_GUARD } = require('../../services/ai/promptSafety');

function buildDynamicZodSchema(fieldsSpec) {
  if (!fieldsSpec || typeof fieldsSpec !== 'object') {
    return z.record(z.any());
  }
  const shape = {};
  for (const [key, typeName] of Object.entries(fieldsSpec)) {
    const t = String(typeName).toLowerCase();
    if (t === 'number') shape[key] = z.coerce.number().optional().nullable();
    else if (t === 'boolean') shape[key] = z.coerce.boolean().optional().nullable();
    else if (t === 'array') shape[key] = z.array(z.any()).optional().nullable();
    else shape[key] = z.string().optional().nullable();
  }
  return z.object(shape).passthrough();
}

module.exports = {
  type: 'ai_extract',
  label: 'AI Extract Fields',
  category: 'ai',
  description: 'Extracts structured JSON fields validated against a target schema.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'text',
      label: 'Source Text',
      type: 'textarea',
      required: true,
      placeholder: '{{ $json.emailBody }}',
      supportsExpressions: true,
    },
    {
      name: 'fieldsSchema',
      label: 'Target Fields Schema (JSON)',
      type: 'json',
      required: true,
      default: { name: 'string', amount: 'number' },
      description: 'Map of field names to types: string | number | boolean | array',
    },
    {
      name: 'maxTokens',
      label: 'Max Tokens',
      type: 'number',
      default: 300,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const results = [];

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);
      let schemaObj = resolved.fieldsSchema || {};
      if (typeof schemaObj === 'string') {
        try {
          schemaObj = JSON.parse(schemaObj);
        } catch {
          schemaObj = {};
        }
      }

      const zodValidator = buildDynamicZodSchema(schemaObj);
      const userPrompt = `Extract JSON matching this schema: ${JSON.stringify(schemaObj)}\n${wrapUntrustedData(resolved.text)}`;

      const aiRes = await callAI({
        systemPrompt: `You extract structured JSON strictly matching the requested schema. ${SYSTEM_GUARD}`,
        userPrompt,
        maxTokens: Number(resolved.maxTokens) || 300,
        jsonMode: true,
        signal: context.signal,
        mockHint: 'extract',
      });

      if (context.recordAiUsage) context.recordAiUsage(aiRes.usage);

      let rawJson = {};
      try {
        rawJson = JSON.parse(aiRes.text);
      } catch {
        throw new Error('AI Extract returned invalid JSON');
      }

      const validated = zodValidator.parse(rawJson);

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          extracted: validated,
          _ai: { provider: aiRes.provider, model: aiRes.model, usage: aiRes.usage },
        },
      });
    }

    return results;
  },
};
