const express = require('express');
const { getDBStatus } = require('../config/db');

const router = express.Router();

router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'flowai-server',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    correlationId: req.correlationId,
  });
});

router.get('/ready', (req, res) => {
  const dbStatus = getDBStatus();
  const isReady = dbStatus === 'connected';

  res.status(isReady ? 200 : 503).json({
    status: isReady ? 'ready' : 'not_ready',
    checks: {
      mongodb: dbStatus,
    },
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
