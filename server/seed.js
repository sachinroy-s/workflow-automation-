const bcrypt = require('bcryptjs');
const { connectDB, disconnectDB } = require('./config/db');
const User = require('./models/User');
const Workflow = require('./models/Workflow');
const Template = require('./models/Template');
const defaultTemplates = require('./data/defaultTemplates');
const logger = require('./utils/logger');

async function seed() {
  await connectDB();

  // 1. Seed demo user
  let demoUser = await User.findOne({ email: 'demo@flowai.dev' });
  if (!demoUser) {
    demoUser = await User.create({
      name: 'Demo User',
      email: 'demo@flowai.dev',
      passwordHash: await bcrypt.hash('DemoPass123!', 12),
      role: 'user',
      emailVerified: true,
      isActive: true,
    });
    logger.info('Created demo user: demo@flowai.dev / DemoPass123!');
  }

  // 2. Seed admin user
  let adminUser = await User.findOne({ email: 'admin@flowai.dev' });
  if (!adminUser) {
    adminUser = await User.create({
      name: 'FlowAI Admin',
      email: 'admin@flowai.dev',
      passwordHash: await bcrypt.hash('AdminPass123!', 12),
      role: 'admin',
      emailVerified: true,
      isActive: true,
    });
    logger.info('Created admin user: admin@flowai.dev / AdminPass123!');
  }

  // 3. Seed templates
  for (const tpl of defaultTemplates) {
    await Template.updateOne({ name: tpl.name }, { $setOnInsert: tpl }, { upsert: true });
  }
  logger.info({ count: defaultTemplates.length }, 'Seeded workflow templates');

  // 4. Seed demo workflows for demoUser if none exist
  const existingCount = await Workflow.countDocuments({ ownerId: demoUser._id });
  if (existingCount === 0) {
    const demoWorkflows = [
      {
        ownerId: demoUser._id,
        name: 'AI Customer Feedback Triage',
        description: '4-node demo: Manual Trigger -> Set Fields -> IF -> AI Summarize',
        status: 'published',
        isActive: false,
        tags: ['demo', 'ai'],
        version: 1,
        nodes: [
          {
            id: 'n1',
            type: 'manual_trigger',
            name: 'Manual Start',
            position: { x: 80, y: 160 },
            params: { payload: { customer: 'Acme Corp', feedback: 'Great platform, fast AI automation!', priority: 'high' } },
          },
          {
            id: 'n2',
            type: 'set_fields',
            name: 'Normalize Fields',
            position: { x: 360, y: 160 },
            params: { fields: { source: 'demo-seed', ready: true } },
          },
          {
            id: 'n3',
            type: 'if_condition',
            name: 'Is High Priority?',
            position: { x: 640, y: 160 },
            params: { leftValue: '{{ $json.priority }}', operator: 'equals', rightValue: 'high' },
          },
          {
            id: 'n4',
            type: 'ai_summarize',
            name: 'Summarize Feedback',
            position: { x: 940, y: 100 },
            params: { text: '{{ $json.feedback }}', style: 'concise', maxTokens: 200 },
          },
        ],
        connections: [
          { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
          { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
          { from: 'n3', fromPort: 'true', to: 'n4', toPort: 'main' },
        ],
      },
      {
        ownerId: demoUser._id,
        name: 'Webhook Sentiment Logger',
        description: 'Receives webhook payloads, analyzes sentiment with AI, and logs the result.',
        status: 'draft',
        isActive: false,
        tags: ['webhook', 'sentiment'],
        version: 1,
        nodes: [
          {
            id: 'n1',
            type: 'webhook_trigger',
            name: 'Webhook',
            position: { x: 80, y: 160 },
            params: { method: 'POST', responseMode: 'immediate' },
          },
          {
            id: 'n2',
            type: 'ai_sentiment',
            name: 'Analyze Sentiment',
            position: { x: 380, y: 160 },
            params: { text: '{{ $json.body.message }}' },
          },
          {
            id: 'n3',
            type: 'write_log',
            name: 'Log Result',
            position: { x: 680, y: 160 },
            params: { level: 'info', message: 'Sentiment: {{ $json.sentiment.sentiment }}' },
          },
        ],
        connections: [
          { from: 'n1', fromPort: 'main', to: 'n2', toPort: 'main' },
          { from: 'n2', fromPort: 'main', to: 'n3', toPort: 'main' },
        ],
      },
    ];

    await Workflow.insertMany(demoWorkflows);
    logger.info({ count: demoWorkflows.length }, 'Seeded demo workflows');
  }

  await disconnectDB();
  logger.info('Seed completed successfully');
}

seed().catch((err) => {
  logger.error({ err: err.message }, 'Seed script failed');
  process.exit(1);
});
