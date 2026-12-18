const { z } = require('zod');
const providers = require('./providers');
const { listNodes, hasNode } = require('../../nodes/registry');
const { validateGraph } = require('../../engine/graphValidator');
const AppError = require('../../utils/AppError');

const generatedNodeSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  name: z.string().min(1),
  position: z
    .object({
      x: z.number().default(100),
      y: z.number().default(150),
    })
    .optional(),
  params: z.record(z.any()).optional().default({}),
});

const generatedConnectionSchema = z.object({
  from: z.string().min(1),
  fromPort: z.string().optional().default('main'),
  to: z.string().min(1),
  toPort: z.string().optional().default('main'),
});

const generatedWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional().default(''),
  nodes: z.array(generatedNodeSchema).min(1),
  connections: z.array(generatedConnectionSchema).default([]),
});

function extractJsonText(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

/**
 * Asks the AI provider for workflow JSON, strictly validates it against
 * Zod schemas, the node registry, and the DAG graph validator.
 */
async function generateWorkflowFromPrompt(prompt) {
  const availableNodes = listNodes().map((n) => ({
    type: n.type,
    category: n.category,
    ports: n.ports,
    params: (n.paramsSchema || []).map((p) => p.name),
  }));

  const systemPrompt = [
    'You are FlowAI Workflow Architect.',
    'Return ONLY valid JSON matching: { "name": string, "description": string, "nodes": [{ "id": string, "type": string, "name": string, "position": { "x": number, "y": number }, "params": object }], "connections": [{ "from": string, "fromPort": string, "to": string, "toPort": string }] }.',
    `Allowed node types and their ports/params: ${JSON.stringify(availableNodes)}`,
    'Rules: Include exactly one trigger node, no cycles, no orphan connections, and only use allowed node types.',
  ].join('\n');

  const aiRes = await providers.callAI({
    systemPrompt,
    userPrompt: `Create a workflow for: ${prompt}`,
    jsonMode: true,
    maxTokens: 1500,
    temperature: 0.2,
    mockHint: 'generate_workflow',
  });

  let rawParsed;
  try {
    rawParsed = JSON.parse(extractJsonText(aiRes.text));
  } catch {
    throw new AppError(422, 'AI_INVALID_JSON', 'AI returned malformed workflow JSON');
  }

  const parsed = generatedWorkflowSchema.parse(rawParsed);

  // Verify every node type exists in the node registry
  for (const node of parsed.nodes) {
    if (!hasNode(node.type)) {
      throw new AppError(
        422,
        'AI_UNKNOWN_NODE_TYPE',
        `AI generated an unknown node type: "${node.type}"`
      );
    }
  }

  // Assign default layout positions if omitted
  const normalizedNodes = parsed.nodes.map((n, idx) => ({
    ...n,
    position: n.position || { x: 80 + idx * 300, y: 160 },
  }));

  // Validate graph structure (1 trigger, no orphans, no cycles)
  validateGraph(normalizedNodes, parsed.connections);

  return {
    workflow: {
      name: parsed.name,
      description: parsed.description,
      nodes: normalizedNodes,
      connections: parsed.connections,
    },
    aiMeta: {
      provider: aiRes.provider,
      model: aiRes.model,
      usage: aiRes.usage,
    },
  };
}

module.exports = { generateWorkflowFromPrompt };
