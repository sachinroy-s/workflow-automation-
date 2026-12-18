module.exports = [
  {
    name: 'Webhook AI Summarizer to Telegram',
    description: 'Receives incoming webhook payloads, summarizes the text with AI, and sends the summary to Telegram.',
    category: 'AI & Messaging',
    workflowJson: {
      tags: ['webhook', 'ai', 'telegram'],
      nodes: [
        {
          id: 'n1',
          type: 'webhook_trigger',
          name: 'Webhook',
          position: { x: 80, y: 140 },
          params: { method: 'POST', responseMode: 'immediate' },
        },
        {
          id: 'n2',
          type: 'ai_summarize',
          name: 'Summarize',
          position: { x: 380, y: 140 },
          params: { text: '{{ $json.body.content }}', style: 'concise', maxTokens: 256 },
        },
        {
          id: 'n3',
          type: 'telegram_message',
          name: 'Notify Telegram',
          position: { x: 680, y: 140 },
          params: { chatId: '123456789', text: '{{ $json.summary }}' },
        },
      ],
      connections: [
        { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
        { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
      ],
    },
  },
  {
    name: 'Scheduled API Health Monitor',
    description: 'Periodically checks an external API endpoint and sends an email alert if the status is not OK.',
    category: 'Monitoring',
    workflowJson: {
      tags: ['schedule', 'http', 'email'],
      nodes: [
        {
          id: 'n1',
          type: 'schedule_trigger',
          name: 'Every 5 Min',
          position: { x: 80, y: 160 },
          params: { cron: '*/5 * * * *', timezone: 'UTC' },
        },
        {
          id: 'n2',
          type: 'http_request',
          name: 'Check API',
          position: { x: 360, y: 160 },
          params: { method: 'GET', url: 'https://httpbin.org/status/200' },
        },
        {
          id: 'n3',
          type: 'if_condition',
          name: 'Is Healthy?',
          position: { x: 640, y: 160 },
          params: { leftValue: '{{ $json.ok }}', operator: 'equals', rightValue: 'false' },
        },
        {
          id: 'n4',
          type: 'send_email',
          name: 'Send Alert',
          position: { x: 940, y: 100 },
          params: {
            to: 'ops@company.com',
            subject: 'API Health Alert',
            text: 'Endpoint returned status {{ $json.statusCode }}',
          },
        },
      ],
      connections: [
        { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
        { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
        { from: 'n3', fromPort: 'true', to: 'n4', toPort: 'main' },
      ],
    },
  },
  {
    name: 'Customer Feedback Sentiment Triage',
    description: 'Analyzes incoming feedback sentiment and routes negative reviews to Discord while logging positive ones.',
    category: 'AI & Support',
    workflowJson: {
      tags: ['ai', 'sentiment', 'discord'],
      nodes: [
        {
          id: 'n1',
          type: 'webhook_trigger',
          name: 'Feedback Hook',
          position: { x: 80, y: 160 },
          params: { method: 'POST', responseMode: 'immediate' },
        },
        {
          id: 'n2',
          type: 'ai_sentiment',
          name: 'Analyze Sentiment',
          position: { x: 360, y: 160 },
          params: { text: '{{ $json.body.feedback }}' },
        },
        {
          id: 'n3',
          type: 'switch_node',
          name: 'Route Sentiment',
          position: { x: 640, y: 160 },
          params: { value: '{{ $json.sentiment.sentiment }}', case0Value: 'negative', case1Value: 'positive' },
        },
        {
          id: 'n4',
          type: 'discord_webhook',
          name: 'Escalate Discord',
          position: { x: 940, y: 80 },
          params: { webhookUrl: 'mock', content: 'Negative feedback: {{ $json.body.feedback }}' },
        },
        {
          id: 'n5',
          type: 'write_log',
          name: 'Log Positive',
          position: { x: 940, y: 240 },
          params: { level: 'info', message: 'Positive feedback logged' },
        },
      ],
      connections: [
        { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
        { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
        { from: 'n3', fromPort: 'case0', to: 'n4', toPort: 'main' },
        { from: 'n3', fromPort: 'case1', to: 'n5', toPort: 'main' },
      ],
    },
  },
  {
    name: 'Batch Order Filter & Enrichment',
    description: 'Expands an array of orders, filters high-value orders, and enriches each item with metadata.',
    category: 'Data Processing',
    workflowJson: {
      tags: ['loop', 'filter', 'data'],
      nodes: [
        {
          id: 'n1',
          type: 'manual_trigger',
          name: 'Manual Start',
          position: { x: 80, y: 140 },
          params: {
            payload: {
              orders: [
                { id: 'ORD-1', total: 45 },
                { id: 'ORD-2', total: 250 },
              ],
            },
          },
        },
        {
          id: 'n2',
          type: 'loop_items',
          name: 'Expand Orders',
          position: { x: 360, y: 140 },
          params: { arrayField: 'orders', batchSize: 1 },
        },
        {
          id: 'n3',
          type: 'filter_items',
          name: 'High Value Only',
          position: { x: 640, y: 140 },
          params: { leftValue: '{{ $json.total }}', operator: 'greaterThan', rightValue: '100' },
        },
        {
          id: 'n4',
          type: 'set_fields',
          name: 'Tag Priority',
          position: { x: 920, y: 140 },
          params: { fields: { priority: 'high' } },
        },
      ],
      connections: [
        { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
        { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
        { from: 'n3', fromPort: 'main', to: 'n4', toPort: 'main' },
      ],
    },
  },
  {
    name: 'Support Ticket AI Classifier & Extractor',
    description: 'Classifies incoming support tickets, extracts structured fields, and responds to the webhook.',
    category: 'AI & Support',
    workflowJson: {
      tags: ['ai', 'extract', 'webhook'],
      nodes: [
        {
          id: 'n1',
          type: 'webhook_trigger',
          name: 'Ticket Hook',
          position: { x: 80, y: 140 },
          params: { method: 'POST', responseMode: 'onFinish' },
        },
        {
          id: 'n2',
          type: 'ai_classify',
          name: 'Classify Ticket',
          position: { x: 360, y: 140 },
          params: { text: '{{ $json.body.message }}', categories: 'billing, technical, account' },
        },
        {
          id: 'n3',
          type: 'ai_extract',
          name: 'Extract Details',
          position: { x: 640, y: 140 },
          params: { text: '{{ $json.body.message }}', fieldsSchema: { name: 'string', summary: 'string' } },
        },
        {
          id: 'n4',
          type: 'respond_webhook',
          name: 'Respond JSON',
          position: { x: 920, y: 140 },
          params: { statusCode: 200, body: { category: '{{ $json.classification.category }}' } },
        },
      ],
      connections: [
        { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
        { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
        { from: 'n3', fromPort: 'main', to: 'n4', toPort: 'main' },
      ],
    },
  },
];
