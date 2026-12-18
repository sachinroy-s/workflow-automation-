const { Server } = require('socket.io');
const env = require('../config/env');
const { createRedisConnection } = require('../config/redis');
const { verifyAccessToken } = require('../utils/tokens');
const logger = require('../utils/logger');

const EXECUTION_EVENTS_CHANNEL = 'flowai:execution-events';

let io = null;
let subscriber = null;

function initSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  // JWT authentication for Socket.IO connections
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }
      const payload = verifyAccessToken(token);
      socket.user = { id: payload.sub, role: payload.role };
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userRoom = `user:${socket.user.id}`;
    socket.join(userRoom);

    socket.on('join:workflow', (workflowId) => {
      if (typeof workflowId === 'string' && workflowId.length > 0) {
        socket.join(`workflow:${workflowId}`);
      }
    });

    socket.on('leave:workflow', (workflowId) => {
      if (typeof workflowId === 'string' && workflowId.length > 0) {
        socket.leave(`workflow:${workflowId}`);
      }
    });

    socket.on('join:execution', (executionId) => {
      if (typeof executionId === 'string' && executionId.length > 0) {
        socket.join(`execution:${executionId}`);
      }
    });

    socket.on('leave:execution', (executionId) => {
      if (typeof executionId === 'string' && executionId.length > 0) {
        socket.leave(`execution:${executionId}`);
      }
    });
  });

  // Subscribe to worker events over Redis Pub/Sub
  subscriber = createRedisConnection('socket-pubsub');
  subscriber.connect().then(() => {
    subscriber.subscribe(EXECUTION_EVENTS_CHANNEL, (err) => {
      if (err) {
        logger.warn({ err: err.message }, 'Failed to subscribe to execution events channel');
      } else {
        logger.info('Socket.IO subscribed to Redis execution events');
      }
    });
  }).catch((err) => {
    logger.warn({ err: err.message }, 'Redis Pub/Sub unavailable for Socket.IO');
  });

  subscriber.on('message', (_channel, message) => {
    try {
      const payload = JSON.parse(message);
      const { eventName, executionId, workflowId, ownerId, data } = payload;
      if (!io || !eventName) return;

      if (ownerId) io.to(`user:${ownerId}`).emit(eventName, data);
      if (workflowId) io.to(`workflow:${workflowId}`).emit(eventName, data);
      if (executionId) io.to(`execution:${executionId}`).emit(eventName, data);
    } catch (err) {
      logger.warn({ err: err.message }, 'Failed to parse Redis execution event');
    }
  });

  return io;
}

async function publishExecutionEvent(redisPub, { eventName, executionId, workflowId, ownerId, data }) {
  if (!redisPub) return;
  try {
    await redisPub.publish(
      EXECUTION_EVENTS_CHANNEL,
      JSON.stringify({
        eventName,
        executionId: executionId?.toString(),
        workflowId: workflowId?.toString(),
        ownerId: ownerId?.toString(),
        data,
      })
    );
  } catch {
    // Non-fatal if pub/sub is temporarily unavailable
  }
}

async function closeSocketServer() {
  if (subscriber) {
    try {
      await subscriber.quit();
    } catch {
      // ignore
    }
    subscriber = null;
  }
  if (io) {
    io.close();
    io = null;
  }
}

module.exports = {
  EXECUTION_EVENTS_CHANNEL,
  initSocketServer,
  publishExecutionEvent,
  closeSocketServer,
};
