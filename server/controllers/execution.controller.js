const Workflow = require('../models/Workflow');
const Execution = require('../models/Execution');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const { assertOwnership } = require('../middleware/auth');
const { validateGraph } = require('../engine/graphValidator');
const { enqueueWorkflowExecution } = require('../jobs/queue');
const { checkAndIncrementRunLimit } = require('../services/usageLimiter');

/**
 * Queues a manual execution for a workflow.
 * Creates an Execution record (status: queued) and pushes a job to BullMQ.
 */
exports.executeWorkflowRoute = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    // Validate graph & usage limits before queueing
    validateGraph(workflow.nodes, workflow.connections);
    await checkAndIncrementRunLimit(req.user.id);

    const triggerData = req.body?.triggerData ?? null;
    const execution = await Execution.create({
      workflowId: workflow._id,
      ownerId: workflow.ownerId,
      status: 'queued',
      triggeredBy: 'manual',
      triggerData,
    });

    const triggerItems = triggerData
      ? Array.isArray(triggerData)
        ? triggerData.map((d) => (d?.json ? d : { json: d }))
        : [{ json: triggerData }]
      : null;

    try {
      await enqueueWorkflowExecution({
        executionId: execution._id,
        workflowId: workflow._id,
        triggerItems,
        triggeredBy: 'manual',
      });
    } catch (queueErr) {
      execution.status = 'failed';
      execution.error = queueErr.message;
      execution.finishedAt = new Date();
      await execution.save().catch(() => {});
      throw queueErr;
    }

    res.status(202).json({ execution });
  } catch (err) {
    next(err);
  }
};

exports.listExecutions = async (req, res, next) => {
  try {
    const { workflowId, status, triggeredBy, page, limit } = req.query;

    const filter = {};
    if (req.user.role !== 'admin') {
      filter.ownerId = req.user.id;
    }
    if (workflowId) filter.workflowId = workflowId;
    if (status) filter.status = status;
    if (triggeredBy) filter.triggeredBy = triggeredBy;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Execution.find(filter)
        .select('-nodeResults.input -nodeResults.output')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('workflowId', 'name')
        .lean(),
      Execution.countDocuments(filter),
    ]);

    res.status(200).json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.getExecution = async (req, res, next) => {
  try {
    const execution = await Execution.findById(req.params.id).populate('workflowId', 'name');
    if (!execution) {
      throw new AppError(404, 'EXECUTION_NOT_FOUND', 'Execution not found');
    }
    assertOwnership(execution.ownerId, req.user);

    res.status(200).json({ execution });
  } catch (err) {
    next(err);
  }
};

exports.retryExecution = async (req, res, next) => {
  try {
    const original = await Execution.findById(req.params.id);
    if (!original) {
      throw new AppError(404, 'EXECUTION_NOT_FOUND', 'Execution not found');
    }
    assertOwnership(original.ownerId, req.user);

    const workflow = await Workflow.findById(original.workflowId);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Associated workflow not found');
    }

    const retried = await Execution.create({
      workflowId: workflow._id,
      ownerId: original.ownerId,
      status: 'queued',
      triggeredBy: original.triggeredBy || 'manual',
      triggerData: original.triggerData,
    });

    const triggerItems = original.triggerData
      ? Array.isArray(original.triggerData)
        ? original.triggerData.map((d) => (d?.json ? d : { json: d }))
        : [{ json: original.triggerData }]
      : null;

    try {
      await enqueueWorkflowExecution({
        executionId: retried._id,
        workflowId: workflow._id,
        triggerItems,
        triggeredBy: retried.triggeredBy,
      });
    } catch (queueErr) {
      retried.status = 'failed';
      retried.error = queueErr.message;
      retried.finishedAt = new Date();
      await retried.save().catch(() => {});
      throw queueErr;
    }

    res.status(202).json({ execution: retried });
  } catch (err) {
    next(err);
  }
};

exports.cancelExecution = async (req, res, next) => {
  try {
    const execution = await Execution.findById(req.params.id);
    if (!execution) {
      throw new AppError(404, 'EXECUTION_NOT_FOUND', 'Execution not found');
    }
    assertOwnership(execution.ownerId, req.user);

    if (!['queued', 'running'].includes(execution.status)) {
      throw new AppError(409, 'CANNOT_CANCEL', `Cannot cancel execution in ${execution.status} state`);
    }

    execution.status = 'cancelled';
    execution.finishedAt = new Date();
    await execution.save();

    // Signal worker via Redis key if Redis is available
    try {
      const { createRedisConnection } = require('../config/redis');
      const r = createRedisConnection('cancel-flag');
      await r.connect();
      await r.set(`cancel:execution:${execution._id.toString()}`, '1', 'EX', 300);
      await r.quit();
    } catch {
      // Non-fatal if Redis unavailable
    }

    res.status(200).json({ execution });
  } catch (err) {
    next(err);
  }
};
