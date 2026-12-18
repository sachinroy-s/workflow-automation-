const IORedis = require('ioredis');
const env = require('./env');
const logger = require('../utils/logger');

function createRedisConnection(name = 'default') {
  const conn = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
    lazyConnect: true,
  });

  conn.on('error', (err) => {
    logger.warn({ redis: name, err: err.message }, 'Redis connection error');
  });

  return conn;
}

module.exports = { createRedisConnection };
