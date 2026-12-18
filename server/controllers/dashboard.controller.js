const Workflow = require('../models/Workflow');
const Execution = require('../models/Execution');

exports.getDashboardStats = async (req, res, next) => {
  try {
    const ownerFilter = { ownerId: req.user.id };
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalWorkflows,
      activeWorkflows,
      runsToday,
      recentExecutions,
      recentFailures,
    ] = await Promise.all([
      Workflow.countDocuments(ownerFilter),
      Workflow.countDocuments({ ...ownerFilter, isActive: true }),
      Execution.countDocuments({ ...ownerFilter, createdAt: { $gte: startOfToday } }),
      Execution.find({ ...ownerFilter, createdAt: { $gte: sevenDaysAgo } })
        .select('status startedAt finishedAt createdAt')
        .lean(),
      Execution.find({ ...ownerFilter, status: 'failed' })
        .select('workflowId status triggeredBy error createdAt')
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('workflowId', 'name')
        .lean(),
    ]);

    let completedCount = 0;
    let successCount = 0;
    let totalDurationMs = 0;
    let durationSamples = 0;

    // Build 7-day map
    const dailyMap = new Map();
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(d.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, success: 0, failed: 0 });
    }

    for (const ex of recentExecutions) {
      if (ex.status === 'success' || ex.status === 'failed') {
        completedCount += 1;
        if (ex.status === 'success') successCount += 1;
      }
      if (ex.startedAt && ex.finishedAt) {
        totalDurationMs += new Date(ex.finishedAt) - new Date(ex.startedAt);
        durationSamples += 1;
      }
      const dayKey = new Date(ex.createdAt).toISOString().slice(0, 10);
      if (dailyMap.has(dayKey)) {
        const entry = dailyMap.get(dayKey);
        if (ex.status === 'success') entry.success += 1;
        if (ex.status === 'failed') entry.failed += 1;
      }
    }

    const successRate = completedCount > 0 ? Math.round((successCount / completedCount) * 100) : 100;
    const avgDurationMs = durationSamples > 0 ? Math.round(totalDurationMs / durationSamples) : 0;

    res.status(200).json({
      stats: {
        totalWorkflows,
        activeWorkflows,
        runsToday,
        successRate,
        avgDurationMs,
      },
      dailyRuns: [...dailyMap.values()],
      recentFailures,
    });
  } catch (err) {
    next(err);
  }
};
