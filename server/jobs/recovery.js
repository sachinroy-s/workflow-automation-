const crypto = require('crypto');
const Workflow = require('../models/Workflow');
const Webhook = require('../models/Webhook');
const { registerWorkflowSchedule } = require('./queue');
const logger = require('../utils/logger');

/**
 * On server start, re-registers all active workflows' schedule and webhook triggers.
 */
async function recoverActiveTriggers() {
  try {
    const activeWorkflows = await Workflow.find({ isActive: true });
    let scheduleCount = 0;
    let webhookCount = 0;

    for (const wf of activeWorkflows) {
      const hasSchedule = (wf.nodes || []).some((n) => n.type === 'schedule_trigger');
      if (hasSchedule) {
        await registerWorkflowSchedule(wf);
        scheduleCount += 1;
      }

      const webhookNode = (wf.nodes || []).find((n) => n.type === 'webhook_trigger');
      if (webhookNode) {
        const existing = await Webhook.findOne({ workflowId: wf._id, mode: 'production' });
        if (!existing) {
          await Webhook.create({
            workflowId: wf._id,
            ownerId: wf.ownerId,
            token: crypto.randomBytes(20).toString('hex'),
            mode: 'production',
            authSecret: webhookNode.params?.authSecret || '',
          });
        }
        webhookCount += 1;
      }
    }

    logger.info(
      { activeWorkflows: activeWorkflows.length, scheduleCount, webhookCount },
      'Recovered active workflow triggers'
    );
  } catch (err) {
    logger.warn({ err: err.message }, 'Trigger recovery skipped or failed (Redis/Mongo unavailable)');
  }
}

module.exports = { recoverActiveTriggers };
