const env = require('../../config/env');

const COST_PER_1K_TOKENS = {
  mock: 0,
  openai: 0.002,
  anthropic: 0.003,
  gemini: 0.0005,
};

function estimateTokens(text) {
  if (!text) return 0;
  return Math.max(1, Math.ceil(String(text).length / 4));
}

function buildMockWorkflowJson(userPrompt) {
  const lower = String(userPrompt || '').toLowerCase();
  const nodes = [];
  const connections = [];

  // 1. Pick trigger
  let triggerType = 'manual_trigger';
  let triggerName = 'Manual Trigger';
  let triggerParams = { payload: { message: 'Sample event' } };

  if (lower.includes('webhook') || lower.includes('http post') || lower.includes('incoming')) {
    triggerType = 'webhook_trigger';
    triggerName = 'Webhook Trigger';
    triggerParams = { method: 'POST', responseMode: 'immediate' };
  } else if (lower.includes('schedule') || lower.includes('every') || lower.includes('daily') || lower.includes('cron')) {
    triggerType = 'schedule_trigger';
    triggerName = 'Schedule Trigger';
    triggerParams = { cron: '0 9 * * *', timezone: 'UTC' };
  }

  nodes.push({
    id: 'n1',
    type: triggerType,
    name: triggerName,
    position: { x: 80, y: 160 },
    params: triggerParams,
  });

  let prevId = 'n1';
  let xPos = 380;
  let stepIdx = 2;

  const pushStep = (type, name, params) => {
    const id = `n${stepIdx++}`;
    nodes.push({ id, type, name, position: { x: xPos, y: 160 }, params });
    connections.push({ from: prevId, fromPort: 'main', to: id, toPort: 'main' });
    prevId = id;
    xPos += 300;
  };

  if (lower.includes('fetch') || lower.includes('api') || lower.includes('http')) {
    pushStep('http_request', 'Fetch API', { method: 'GET', url: 'https://httpbin.org/json' });
  }

  if (lower.includes('summarize') || lower.includes('summary')) {
    pushStep('ai_summarize', 'AI Summarize', { text: '{{ $json.body }}', style: 'concise', maxTokens: 256 });
  } else if (lower.includes('sentiment')) {
    pushStep('ai_sentiment', 'AI Sentiment', { text: '{{ $json.body }}' });
  } else if (lower.includes('classify')) {
    pushStep('ai_classify', 'AI Classify', { text: '{{ $json.body }}', categories: 'urgent, normal, low' });
  }

  if (lower.includes('telegram')) {
    pushStep('telegram_message', 'Send Telegram', { chatId: '123456789', text: '{{ $json.summary }}' });
  } else if (lower.includes('discord')) {
    pushStep('discord_webhook', 'Send Discord', { webhookUrl: 'mock', content: '{{ $json.summary }}' });
  } else if (lower.includes('email')) {
    pushStep('send_email', 'Send Email', { to: 'team@company.com', subject: 'FlowAI Alert', text: '{{ $json.summary }}' });
  } else if (nodes.length === 1) {
    pushStep('set_fields', 'Transform Data', { fields: { processed: true } });
  }

  return JSON.stringify({
    name: 'AI Generated Workflow',
    description: `Generated from prompt: ${String(userPrompt).slice(0, 120)}`,
    nodes,
    connections,
  });
}

function buildMockResponse({ userPrompt, systemPrompt, jsonMode, mockHint }) {
  if (mockHint === 'generate_workflow') {
    return buildMockWorkflowJson(userPrompt);
  }
  const combined = `${systemPrompt || ''}\n${userPrompt || ''}`.toLowerCase();

  if (mockHint === 'sentiment' || combined.includes('sentiment')) {
    return JSON.stringify({
      sentiment: combined.includes('bad') || combined.includes('fail') || combined.includes('angry')
        ? 'negative'
        : combined.includes('great') || combined.includes('love') || combined.includes('good')
        ? 'positive'
        : 'neutral',
      score: combined.includes('great') || combined.includes('good') ? 0.85 : 0.15,
      reasoning: 'Mock sentiment evaluation based on input text.',
    });
  }

  if (mockHint === 'classify' || combined.includes('classify')) {
    const catMatch = userPrompt.match(/categories:\s*([^\n]+)/i);
    const firstCat = catMatch
      ? catMatch[1].split(',')[0].trim()
      : 'general';
    return JSON.stringify({
      category: firstCat,
      confidence: 0.92,
      reasoning: 'Mock classification matched primary category.',
    });
  }

  if (mockHint === 'extract' || jsonMode) {
    return JSON.stringify({
      extracted: true,
      summary: 'Mock structured extraction output',
    });
  }

  if (mockHint === 'summarize' || combined.includes('summarize')) {
    return 'Mock Summary: Key points extracted cleanly from the provided input data.';
  }

  return `Mock AI Response: Processed prompt (${String(userPrompt).slice(0, 80)}...)`;
}

async function callOpenAI({ systemPrompt, userPrompt, model, maxTokens, temperature, jsonMode, signal }) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      max_tokens: maxTokens || 512,
      temperature: temperature ?? 0.3,
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content || '';
  const usage = data.usage || {};
  const promptTokens = usage.prompt_tokens || estimateTokens(userPrompt);
  const completionTokens = usage.completion_tokens || estimateTokens(text);
  const totalTokens = usage.total_tokens || promptTokens + completionTokens;

  return {
    text,
    provider: 'openai',
    model: data.model || model || 'gpt-4o-mini',
    usage: {
      promptTokens,
      completionTokens,
      totalTokens,
      estimatedCostUsd: Number(((totalTokens / 1000) * COST_PER_1K_TOKENS.openai).toFixed(6)),
    },
  };
}

async function callAnthropic({ systemPrompt, userPrompt, model, maxTokens, temperature, signal }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: model || 'claude-3-5-haiku-latest',
      max_tokens: maxTokens || 512,
      temperature: temperature ?? 0.3,
      ...(systemPrompt ? { system: systemPrompt } : {}),
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data.content?.[0]?.text || '';
  const promptTokens = data.usage?.input_tokens || estimateTokens(userPrompt);
  const completionTokens = data.usage?.output_tokens || estimateTokens(text);
  const totalTokens = promptTokens + completionTokens;

  return {
    text,
    provider: 'anthropic',
    model: data.model || model || 'claude-3-5-haiku-latest',
    usage: {
      promptTokens,
      completionTokens,
      totalTokens,
      estimatedCostUsd: Number(((totalTokens / 1000) * COST_PER_1K_TOKENS.anthropic).toFixed(6)),
    },
  };
}

async function callGemini({ systemPrompt, userPrompt, model, maxTokens, temperature, jsonMode, signal }) {
  const targetModel = model || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${process.env.GEMINI_API_KEY}`;

  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        maxOutputTokens: maxTokens || 512,
        temperature: temperature ?? 0.3,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const promptTokens = data.usageMetadata?.promptTokenCount || estimateTokens(userPrompt);
  const completionTokens = data.usageMetadata?.candidatesTokenCount || estimateTokens(text);
  const totalTokens = promptTokens + completionTokens;

  return {
    text,
    provider: 'gemini',
    model: targetModel,
    usage: {
      promptTokens,
      completionTokens,
      totalTokens,
      estimatedCostUsd: Number(((totalTokens / 1000) * COST_PER_1K_TOKENS.gemini).toFixed(6)),
    },
  };
}

/**
 * Unified AI provider abstraction layer (OpenAI / Anthropic / Gemini / Mock).
 */
async function callAI(options) {
  const provider = options.provider || env.AI_PROVIDER || 'mock';
  const useMock =
    env.AI_MOCK_MODE ||
    provider === 'mock' ||
    (provider === 'openai' && !process.env.OPENAI_API_KEY) ||
    (provider === 'anthropic' && !process.env.ANTHROPIC_API_KEY) ||
    (provider === 'gemini' && !process.env.GEMINI_API_KEY);

  if (useMock) {
    const text = buildMockResponse(options);
    const promptTokens = estimateTokens(options.userPrompt) + estimateTokens(options.systemPrompt);
    const completionTokens = estimateTokens(text);
    const totalTokens = promptTokens + completionTokens;
    return {
      text,
      provider: 'mock',
      model: 'flowai-mock-v1',
      usage: {
        promptTokens,
        completionTokens,
        totalTokens,
        estimatedCostUsd: 0,
      },
    };
  }

  if (provider === 'openai') return callOpenAI(options);
  if (provider === 'anthropic') return callAnthropic(options);
  if (provider === 'gemini') return callGemini(options);

  throw new Error(`Unsupported AI provider: ${provider}`);
}

module.exports = { callAI };
