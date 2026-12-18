const crypto = require('crypto');
const Workflow = require('../models/Workflow');
const Webhook = require('../models/Webhook');
const Execution = require('../models/Execution');
const AppError = require('../utils/AppError');
const { assertOwnership } = require('../middleware/auth');
const { enqueueWorkflowExecution } = require('../jobs/queue');

function generateWebhookToken() {
  return crypto.randomBytes(20).toString('hex');
}

function sanitizeIncomingWebhookData(req) {
  // Strip sensitive auth headers before passing untrusted input into workflow items
  const safeHeaders = { ...req.headers };
  delete safeHeaders.authorization;
  delete safeHeaders.cookie;
  delete safeHeaders['x-webhook-secret'];

  return {
    method: req.method,
    query: req.query || {},
    headers: safeHeaders,
    body: req.body ?? {},
    receivedAt: new Date().toISOString(),
    _untrustedInput: true,
  };
}

exports.getOrRegisterWebhooks = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.workflowId);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    const webhookNode = (workflow.nodes || []).find((n) => n.type === 'webhook_trigger');
    const authSecret = webhookNode?.params?.authSecret || '';

    const modes = ['test', 'production'];
    const result = {};

    for (const mode of modes) {
      let hook = await Webhook.findOne({ workflowId: workflow._id, mode });
      if (!hook) {
        hook = await Webhook.create({
          workflowId: workflow._id,
          ownerId: workflow.ownerId,
          token: generateWebhookToken(),
          mode,
          authSecret,
        });
      } else if (hook.authSecret !== authSecret) {
        hook.authSecret = authSecret;
        await hook.save();
      }
      result[mode] = {
        token: hook.token,
        url: `/api/hooks/${mode === 'production' ? 'prod' : 'test'}/${hook.token}`,
        isListening: hook.isListening,
        lastTestEvent: hook.lastTestEvent,
      };
    }

    res.status(200).json({ webhooks: result });
  } catch (err) {
    next(err);
  }
};

exports.startListeningTestWebhook = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.workflowId);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    let hook = await Webhook.findOne({ workflowId: workflow._id, mode: 'test' });
    if (!hook) {
      hook = await Webhook.create({
        workflowId: workflow._id,
        ownerId: workflow.ownerId,
        token: generateWebhookToken(),
        mode: 'test',
        isListening: true,
      });
    } else {
      hook.isListening = true;
      hook.lastTestEvent = null;
      await hook.save();
    }

    res.status(200).json({
      listening: true,
      url: `/api/hooks/test/${hook.token}`,
    });
  } catch (err) {
    next(err);
  }
};

async function handleIncomingWebhook(req, res, next, mode) {
  try {
    const hook = await Webhook.findOne({ token: req.params.token, mode });
    if (!hook) {
      throw new AppError(404, 'WEBHOOK_NOT_FOUND', 'Webhook endpoint not found');
    }

    const workflow = await Workflow.findById(hook.workflowId);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Associated workflow not found');
    }

    if (mode === 'production' && !workflow.isActive) {
      throw new AppError(409, 'WORKFLOW_INACTIVE', 'Workflow is not active');
    }

    const webhookNode = (workflow.nodes || []).find((n) => n.type === 'webhook_trigger');
    const configuredMethod = webhookNode?.params?.method || 'ANY';
    if (configuredMethod !== 'ANY' && configuredMethod.toUpperCase() !== req.method.toUpperCase()) {
      throw new AppError(405, 'METHOD_NOT_ALLOWED', `Expected ${configuredMethod} request`);
    }

    const expectedSecret = webhookNode?.params?.authSecret || hook.authSecret;
    if (expectedSecret) {
      const provided = req.headers['x-webhook-secret'];
      if (provided !== expectedSecret) {
        throw new AppError(401, 'INVALID_WEBHOOK_SECRET', 'Invalid x-webhook-secret header');
      }
    }

    const sanitizedPayload = sanitizeIncomingWebhookData(req);

    if (mode === 'test' && hook.isListening) {
      hook.lastTestEvent = sanitizedPayload;
      hook.isListening = false;
      await hook.save();
    }

    const execution = await Execution.create({
      workflowId: workflow._id,
      ownerId: workflow.ownerId,
      status: 'queued',
      triggeredBy: 'webhook',
      triggerData: sanitizedPayload,
    });

    try {
      await enqueueWorkflowExecution({
        executionId: execution._id,
        workflowId: workflow._id,
        triggerItems: [{ json: sanitizedPayload }],
        triggeredBy: 'webhook',
      });
    } catch (queueErr) {
      execution.status = 'failed';
      execution.error = queueErr.message;
      execution.finishedAt = new Date();
      await execution.save().catch(() => {});
      throw queueErr;
    }

    const responseMode = webhookNode?.params?.responseMode || 'immediate';
    if (responseMode === 'onFinish') {
      // Poll briefly (up to 15s) for completion
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const updated = await Execution.findById(execution._id).lean();
        if (updated && ['success', 'failed', 'cancelled'].includes(updated.status)) {
          return res.status(updated.status === 'success' ? 200 : 500).json({
            executionId: updated._id,
            status: updated.status,
            nodeResults: updated.nodeResults,
            error: updated.error,
          });
        }
      }
    }

    return res.status(202).json({
      queued: true,
      executionId: execution._id,
      mode,
    });
  } catch (err) {
    return next(err);
  }
}

exports.handleTestWebhook = (req, res, next) => handleIncomingWebhook(req, res, next, 'test');
exports.handleProdWebhook = (req, res, next) => handleIncomingWebhook(req, res, next, 'production');
