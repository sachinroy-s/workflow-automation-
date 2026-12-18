const { Worker } = require('bullmq');
const { connectDB, disconnectDB } = require('./config/db');
const { createRedisConnection } = require('./config/redis');
const { loadNodes } = require('./nodes/registry');
const Workflow = require('./models/Workflow');
const Execution = require('./models/Execution');
const Credential = require('./models/Credential');
const { decryptSecret } = require('./utils/crypto');
const { executeWorkflow } = require('./engine/executor');
const {
  EXECUTION_QUEUE_NAME,
  SCHEDULE_QUEUE_NAME,
  enqueueWorkflowExecution,
  closeQueues,
} = require('./jobs/queue');
const { startRetentionCleanupJob, stopRetentionCleanupJob } = require('./jobs/retentionCleanup');
const { incrementAiUsage } = require('./services/usageLimiter');
const { publishExecutionEvent } = require('./sockets');
const logger = require('./utils/logger');

let executionWorker;
let scheduleWorker;
let pubRedis;

async function startWorker() {
  await connectDB();
  loadNodes();

  const execConn = createRedisConnection('worker-executions');
  const schedConn = createRedisConnection('worker-schedules');
  pubRedis = createRedisConnection('worker-pubsub');
  await pubRedis.connect().catch(() => {});

  executionWorker = new Worker(
    EXECUTION_QUEUE_NAME,
    async (job) => {
      const { executionId, workflowId, triggerItems } = job.data;
      logger.info({ jobId: job.id, executionId, workflowId }, 'Worker picked up execution job');

      const [workflow, execution] = await Promise.all([
        Workflow.findById(workflowId),
        Execution.findById(executionId),
      ]);

      if (!workflow || !execution) {
        logger.warn({ executionId, workflowId }, 'Workflow or execution not found; skipping job');
        return;
      }

      if (execution.status === 'cancelled') {
        logger.info({ executionId }, 'Execution was cancelled before starting');
        return;
      }

      // Hydrate decrypted credentials owned by the workflow owner
      const credIds = (workflow.nodes || [])
        .map((n) => n.params?.credentialId)
        .filter(Boolean);
      const credentialsById = {};
      if (credIds.length > 0) {
        const creds = await Credential.find({
          _id: { $in: credIds },
          ownerId: workflow.ownerId,
        });
        for (const c of creds) {
          credentialsById[c._id.toString()] = decryptSecret({
            encryptedData: c.encryptedData,
            iv: c.iv,
            authTag: c.authTag,
          });
        }
      }

      let cancelledFlag = false;
      const cancelPoll = setInterval(async () => {
        try {
          const val = await pubRedis.get(`cancel:execution:${executionId}`);
          if (val === '1') cancelledFlag = true;
        } catch {
          // ignore
        }
      }, 1000);

      await publishExecutionEvent(pubRedis, {
        eventName: 'execution:started',
        executionId,
        workflowId,
        ownerId: workflow.ownerId,
        data: { executionId, workflowId, status: 'running' },
      });

      try {
        const result = await executeWorkflow({
          workflow,
          execution,
          triggerItems,
          credentialsById,
          isCancelled: () => cancelledFlag,
          onNodeEvent: (evt) => {
            publishExecutionEvent(pubRedis, {
              eventName: evt.type,
              executionId,
              workflowId,
              ownerId: workflow.ownerId,
              data: { executionId, workflowId, ...evt },
            });
          },
        });

        if (result.aiUsage?.aiCalls > 0) {
          await incrementAiUsage(workflow.ownerId, result.aiUsage.aiCalls).catch(() => {});
        }

        // Trigger global/workflow error workflow if configured
        const errorWorkflowId = workflow.settings?.errorWorkflowId;
        if (result.status === 'failed' && errorWorkflowId && errorWorkflowId !== workflow._id.toString()) {
          const errWf = await Workflow.findById(errorWorkflowId);
          if (errWf) {
            const errPayload = {
              failedWorkflowId: workflow._id.toString(),
              failedWorkflowName: workflow.name,
              failedExecutionId: executionId,
              error: result.error,
              failedAt: new Date().toISOString(),
            };
            const errExec = await Execution.create({
              workflowId: errWf._id,
              ownerId: errWf.ownerId,
              status: 'queued',
              triggeredBy: 'manual',
              triggerData: errPayload,
            });
            await enqueueWorkflowExecution({
              executionId: errExec._id,
              workflowId: errWf._id,
              triggerItems: [{ json: errPayload }],
              triggeredBy: 'manual',
            });
          }
        }

        await publishExecutionEvent(pubRedis, {
          eventName: 'execution:finished',
          executionId,
          workflowId,
          ownerId: workflow.ownerId,
          data: {
            executionId,
            workflowId,
            status: result.status,
            error: result.error,
          },
        });
      } finally {
        clearInterval(cancelPoll);
      }
    },
    { connection: execConn, concurrency: 5 }
  );

  scheduleWorker = new Worker(
    SCHEDULE_QUEUE_NAME,
    async (job) => {
      const { workflowId } = job.data;
      const workflow = await Workflow.findById(workflowId);
      if (!workflow || !workflow.isActive) {
        logger.info({ workflowId }, 'Skipping schedule trigger for inactive/missing workflow');
        return;
      }

      const execution = await Execution.create({
        workflowId: workflow._id,
        ownerId: workflow.ownerId,
        status: 'queued',
        triggeredBy: 'schedule',
        triggerData: { scheduledAt: new Date().toISOString() },
      });

      await enqueueWorkflowExecution({
        executionId: execution._id,
        workflowId: workflow._id,
        triggeredBy: 'schedule',
      });
    },
    { connection: schedConn, concurrency: 5 }
  );

  executionWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Execution worker job failed');
  });

  scheduleWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Schedule worker job failed');
  });

  startRetentionCleanupJob();
  logger.info('FlowAI BullMQ workers started');
}

async function shutdown(signal) {
  logger.info({ signal }, 'Worker graceful shutdown initiated');
  stopRetentionCleanupJob();
  if (executionWorker) await executionWorker.close();
  if (scheduleWorker) await scheduleWorker.close();
  if (pubRedis) await pubRedis.quit().catch(() => {});
  await closeQueues();
  await disconnectDB();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

startWorker().catch((err) => {
  logger.error({ err: err.message }, 'Worker failed to start');
  process.exit(1);
});
