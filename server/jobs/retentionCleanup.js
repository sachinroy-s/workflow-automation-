const Execution = require('../models/Execution');
const env = require('../config/env');
const logger = require('../utils/logger');

let cleanupInterval = null;

async function runRetentionCleanup() {
  try {
    const cutoff = new Date(Date.now() - env.EXECUTION_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const result = await Execution.deleteMany({ createdAt: { $lt: cutoff } });
    if (result.deletedCount > 0) {
      logger.info({ deletedCount: result.deletedCount }, 'Execution retention cleanup removed expired logs');
    }
  } catch (err) {
    logger.warn({ err: err.message }, 'Execution retention cleanup failed');
  }
}

function startRetentionCleanupJob() {
  // Run once on startup and then every 6 hours
  runRetentionCleanup();
  cleanupInterval = setInterval(runRetentionCleanup, 6 * 60 * 60 * 1000);
  if (cleanupInterval.unref) cleanupInterval.unref();
}

function stopRetentionCleanupJob() {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
}

module.exports = {
  runRetentionCleanup,
  startRetentionCleanupJob,
  stopRetentionCleanupJob,
};
