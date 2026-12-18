const express = require('express');
const { z } = require('zod');
const adminController = require('../controllers/admin.controller');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

router.use(authenticate, requireRole('admin'));

router.get('/metrics', adminController.getSystemMetrics);
router.get('/users', validate({ query: paginationSchema }), adminController.listUsers);
router.patch(
  '/users/:id/active',
  validate({ params: z.object({ id: z.string().min(1) }), body: z.object({ isActive: z.boolean() }) }),
  adminController.toggleUserActive
);
router.get('/workflows', validate({ query: paginationSchema }), adminController.listAllWorkflows);
router.patch(
  '/workflows/:id/disable',
  validate({ params: z.object({ id: z.string().min(1) }) }),
  adminController.disableWorkflow
);
router.get('/executions', validate({ query: paginationSchema }), adminController.listAllExecutions);

module.exports = router;
