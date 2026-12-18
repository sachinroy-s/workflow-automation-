const User = require('../models/User');
const Workflow = require('../models/Workflow');
const Execution = require('../models/Execution');
const AppError = require('../utils/AppError');
const { unregisterWorkflowSchedule } = require('../jobs/queue');

exports.getSystemMetrics = async (_req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      totalWorkflows,
      activeWorkflows,
      totalExecutions,
      failedExecutions,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isActive: true }),
      Workflow.countDocuments(),
      Workflow.countDocuments({ isActive: true }),
      Execution.countDocuments(),
      Execution.countDocuments({ status: 'failed' }),
    ]);

    const mem = process.memoryUsage();
    res.status(200).json({
      metrics: {
        totalUsers,
        activeUsers,
        totalWorkflows,
        activeWorkflows,
        totalExecutions,
        failedExecutions,
        uptimeSeconds: Math.round(process.uptime()),
        memoryRssMb: Math.round(mem.rss / 1024 / 1024),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.listUsers = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      User.find()
        .select('-passwordHash -refreshTokenHash -emailVerificationTokenHash -passwordResetTokenHash')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(),
    ]);

    res.status(200).json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
};

exports.toggleUserActive = async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) {
      throw new AppError(400, 'CANNOT_DISABLE_SELF', 'You cannot disable your own admin account');
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    user.isActive = req.body.isActive;
    if (!user.isActive) {
      user.refreshTokenHash = null;
    }
    await user.save();

    res.status(200).json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};

exports.listAllWorkflows = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Workflow.find()
        .select('-versions')
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('ownerId', 'name email')
        .lean(),
      Workflow.countDocuments(),
    ]);

    res.status(200).json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
};

exports.disableWorkflow = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }

    workflow.isActive = false;
    await workflow.save();
    await unregisterWorkflowSchedule(workflow._id).catch(() => {});

    res.status(200).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.listAllExecutions = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Execution.find()
        .select('-nodeResults.input -nodeResults.output')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('workflowId', 'name')
        .populate('ownerId', 'name email')
        .lean(),
      Execution.countDocuments(),
    ]);

    res.status(200).json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    next(err);
  }
};
