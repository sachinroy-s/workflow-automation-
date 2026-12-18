const IORedis = require('ioredis');
const env = require('./env');
const logger = require('../utils/logger');

function createRedisConnection(name = 'default', options = {}) {
  let loggedError = false;

  const conn = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: (times) => Math.min(times * 1000, 30000),
    ...options,
  });

  conn.on('ready', () => {
    loggedError = false;
  });

  conn.on('error', (err) => {
    if (!loggedError) {
      loggedError = true;
      logger.warn(
        { redis: name, err: err?.message || 'Redis connection failed' },
        'Redis connection error (suppressing repeated logs until reconnected)'
      );
    }
  });

  return conn;
}

module.exports = { createRedisConnection };
