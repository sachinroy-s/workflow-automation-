const http = require('http');
const app = require('./app');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { loadNodes } = require('./nodes/registry');
const { recoverActiveTriggers } = require('./jobs/recovery');
const { closeQueues } = require('./jobs/queue');
const { initSocketServer, closeSocketServer } = require('./sockets');
const logger = require('./utils/logger');

let server;

async function start() {
  try {
    loadNodes();
    // Attempt MongoDB connection if available
    try {
      await connectDB();
      await recoverActiveTriggers();
    } catch (dbErr) {
      logger.warn(
        { err: dbErr.message },
        'MongoDB not reachable at startup; continuing without DB connection'
      );
    }

    server = http.createServer(app);
    initSocketServer(server);

    server.listen(env.PORT, () => {
      logger.info({ port: env.PORT, env: env.NODE_ENV }, 'FlowAI API server listening');
    });
  } catch (err) {
    logger.error({ err: err.message }, 'Failed to start server');
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info({ signal }, 'Graceful shutdown initiated');
  if (server) {
    server.close(async () => {
      await closeSocketServer();
      await closeQueues();
      await disconnectDB();
      logger.info('Server and database connections closed');
      process.exit(0);
    });
  } else {
    await closeSocketServer();
    await closeQueues();
    await disconnectDB();
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
