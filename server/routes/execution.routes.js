const express = require('express');
const { z } = require('zod');
const executionController = require('../controllers/execution.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const listQuerySchema = z.object({
  workflowId: z.string().optional(),
  status: z.enum(['queued', 'running', 'success', 'failed', 'cancelled']).optional(),
  triggeredBy: z.enum(['manual', 'webhook', 'schedule']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

router.use(authenticate);

router.get('/', validate({ query: listQuerySchema }), executionController.listExecutions);
router.get('/:id', validate({ params: z.object({ id: z.string().min(1) }) }), executionController.getExecution);
router.post('/:id/retry', validate({ params: z.object({ id: z.string().min(1) }) }), executionController.retryExecution);
router.post('/:id/cancel', validate({ params: z.object({ id: z.string().min(1) }) }), executionController.cancelExecution);

module.exports = router;
