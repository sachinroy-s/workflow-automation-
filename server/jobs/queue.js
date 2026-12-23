const { Queue } = require('bullmq');
const { createRedisConnection } = require('../config/redis');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const EXECUTION_QUEUE_NAME = 'flowai-executions';
const SCHEDULE_QUEUE_NAME = 'flowai-schedules';

let executionQueue = null;
let scheduleQueue = null;
let sharedConnection = null;

function getConnection() {
  if (!sharedConnection) {
    sharedConnection = createRedisConnection('bullmq-producer');
  }
  return sharedConnection;
}

function getExecutionQueue() {
  if (!executionQueue) {
    executionQueue = new Queue(EXECUTION_QUEUE_NAME, {
      connection: getConnection(),
      defaultJobOptions: {
        removeOnComplete: 500,
        removeOnFail: 500,
      },
    });
  }
  return executionQueue;
}

function getScheduleQueue() {
  if (!scheduleQueue) {
    scheduleQueue = new Queue(SCHEDULE_QUEUE_NAME, {
      connection: getConnection(),
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    });
  }
  return scheduleQueue;
}

async function enqueueWorkflowExecution({ executionId, workflowId, triggerItems = null, triggeredBy = 'manual' }) {
  try {
    const queue = getExecutionQueue();
    const job = await Promise.race([
      queue.add('execute-workflow', {
        executionId: executionId.toString(),
        workflowId: workflowId.toString(),
        triggerItems,
        triggeredBy,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Redis queue timeout')), 2000)
      ),
    ]);
    logger.info(
      { jobId: job.id, executionId: executionId.toString(), workflowId: workflowId.toString() },
      'Queued workflow execution job'
    );
    return job;
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed to enqueue workflow execution (Redis unavailable)');
    throw new AppError(
      503,
      'QUEUE_UNAVAILABLE',
      'Execution queue (Redis) is currently unavailable. Please start Redis and try again.'
    );
  }
}

async function registerWorkflowSchedule(workflow) {
  const scheduleNode = (workflow.nodes || []).find((n) => n.type === 'schedule_trigger');
  if (!scheduleNode) return null;

  const cron = scheduleNode.params?.cron || '*/5 * * * *';
  const tz = scheduleNode.params?.timezone || 'UTC';
  const queue = getScheduleQueue();
  const schedulerId = `wf-schedule-${workflow._id.toString()}`;

  const job = await queue.upsertJobScheduler(
    schedulerId,
    { pattern: cron, tz },
    {
      name: `schedule-${workflow._id.toString()}`,
      data: { workflowId: workflow._id.toString() },
    }
  );

  logger.info(
    { workflowId: workflow._id.toString(), cron, tz, schedulerId },
    'Registered workflow job scheduler'
  );
  return job;
}

async function unregisterWorkflowSchedule(workflowId) {
  const queue = getScheduleQueue();
  const schedulerId = `wf-schedule-${workflowId.toString()}`;
  await queue.removeJobScheduler(schedulerId);
}

async function closeQueues() {
  if (executionQueue) {
    await executionQueue.close();
    executionQueue = null;
  }
  if (scheduleQueue) {
    await scheduleQueue.close();
    scheduleQueue = null;
  }
  if (sharedConnection) {
    await sharedConnection.quit();
    sharedConnection = null;
  }
}

module.exports = {
  EXECUTION_QUEUE_NAME,
  SCHEDULE_QUEUE_NAME,
  getExecutionQueue,
  getScheduleQueue,
  enqueueWorkflowExecution,
  registerWorkflowSchedule,
  unregisterWorkflowSchedule,
  closeQueues,
};
