const express = require('express');
const { z } = require('zod');
const webhookController = require('../controllers/webhook.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const workflowIdParams = z.object({
  workflowId: z.string().trim().min(1),
});

// Authenticated management endpoints
router.post(
  '/workflows/:workflowId/register',
  authenticate,
  validate({ params: workflowIdParams }),
  webhookController.getOrRegisterWebhooks
);
router.post(
  '/workflows/:workflowId/listen',
  authenticate,
  validate({ params: workflowIdParams }),
  webhookController.startListeningTestWebhook
);

module.exports = router;
