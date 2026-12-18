const express = require('express');
const IORedis = require('ioredis');
const env = require('../config/env');
const { getDBStatus } = require('../config/db');

const router = express.Router();

async function checkRedisStatus() {
  const client = new IORedis(env.REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 800,
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
    enableOfflineQueue: false,
  });
  client.on('error', () => {});

  try {
    await client.connect();
    const pong = await client.ping();
    return pong === 'PONG' ? 'ok' : 'down';
  } catch {
    return 'down';
  } finally {
    client.disconnect();
  }
}

router.get('/health', async (req, res) => {
  const mongoOk = getDBStatus() === 'connected';
  const redisStatus = await checkRedisStatus();
  const mongoStatus = mongoOk ? 'ok' : 'down';

  res.status(200).json({
    status: mongoOk && redisStatus === 'ok' ? 'ok' : 'degraded',
    service: 'flowai-server',
    checks: {
      mongodb: mongoStatus,
      redis: redisStatus,
    },
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    correlationId: req.correlationId,
  });
});

router.get('/ready', async (_req, res) => {
  const mongoOk = getDBStatus() === 'connected';
  const redisStatus = await checkRedisStatus();
  const isReady = mongoOk && redisStatus === 'ok';

  res.status(isReady ? 200 : 503).json({
    status: isReady ? 'ready' : 'not_ready',
    checks: {
      mongodb: mongoOk ? 'ok' : 'down',
      redis: redisStatus,
    },
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
