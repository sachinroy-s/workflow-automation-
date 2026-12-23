const User = require('../models/User');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function getTodayStr() {
  return new Date().toISOString().slice(0, 10);
}

async function resetIfNewDay(user) {
  const today = getTodayStr();
  if (!user.usage || user.usage.lastResetDate !== today) {
    user.usage = {
      runsToday: 0,
      aiCallsToday: 0,
      totalRuns: user.usage?.totalRuns || 0,
      totalAiCalls: user.usage?.totalAiCalls || 0,
      lastResetDate: today,
    };
  }
}

async function checkAndIncrementRunLimit(userId) {
  const user = await User.findById(userId);
  if (!user) return;

  await resetIfNewDay(user);

  if (user.role !== 'admin' && user.usage.runsToday >= env.MAX_RUNS_PER_DAY) {
    throw new AppError(
      429,
      'RUN_LIMIT_EXCEEDED',
      `Daily workflow run limit (${env.MAX_RUNS_PER_DAY}/day) reached`
    );
  }

  user.usage.runsToday += 1;
  user.usage.totalRuns += 1;
  await user.save();
}

async function checkAndIncrementAiLimit(userId, aiCalls = 1) {
  if (!aiCalls || aiCalls <= 0) return;
  const user = await User.findById(userId);
  if (!user) return;

  await resetIfNewDay(user);

  if (user.role !== 'admin' && user.usage.aiCallsToday + aiCalls > env.MAX_AI_CALLS_PER_DAY) {
    throw new AppError(
      429,
      'AI_LIMIT_EXCEEDED',
      `Daily AI call limit (${env.MAX_AI_CALLS_PER_DAY}/day) reached`
    );
  }

  user.usage.aiCallsToday += aiCalls;
  user.usage.totalAiCalls += aiCalls;
  await user.save();
}

async function incrementAiUsage(userId, aiCalls = 0) {
  return checkAndIncrementAiLimit(userId, aiCalls);
}

module.exports = {
  checkAndIncrementRunLimit,
  checkAndIncrementAiLimit,
  incrementAiUsage,
};
