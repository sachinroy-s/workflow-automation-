const express = require('express');
const { z } = require('zod');
const workflowController = require('../controllers/workflow.controller');
const executionController = require('../controllers/execution.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const nodeZod = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  name: z.string().min(1),
  position: z
    .object({
      x: z.number().default(0),
      y: z.number().default(0),
    })
    .default({ x: 0, y: 0 }),
  params: z.record(z.any()).default({}),
});

const connectionZod = z.object({
  id: z.string().optional().default(''),
  from: z.string().min(1),
  fromPort: z.string().default('main'),
  to: z.string().min(1),
  toPort: z.string().default('main'),
});

const settingsZod = z
  .object({
    timeout: z.number().int().positive().max(3600000).optional(),
    errorWorkflowId: z.string().nullable().optional(),
  })
  .optional();

const listQuerySchema = z.object({
  q: z.string().trim().optional(),
  status: z.enum(['draft', 'published']).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  tag: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const createWorkflowSchema = z.object({
  name: z.string().trim().min(1, 'Workflow name is required').max(120),
  description: z.string().max(500).optional().default(''),
  nodes: z.array(nodeZod).optional().default([]),
  connections: z.array(connectionZod).optional().default([]),
  settings: settingsZod,
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
});

const updateWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  nodes: z.array(nodeZod).optional(),
  connections: z.array(connectionZod).optional(),
  settings: settingsZod,
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  status: z.enum(['draft', 'published']).optional(),
});

const importWorkflowSchema = z.union([
  z.object({ workflow: createWorkflowSchema }),
  createWorkflowSchema,
]);

const idParamsSchema = z.object({
  id: z.string().min(1),
});

router.use(authenticate);

router.get('/', validate({ query: listQuerySchema }), workflowController.listWorkflows);
router.post('/', validate({ body: createWorkflowSchema }), workflowController.createWorkflow);
router.post('/import', validate({ body: importWorkflowSchema }), workflowController.importWorkflow);
router.post(
  '/generate',
  validate({
    body: z.object({
      prompt: z.string().trim().min(5, 'Prompt must be at least 5 characters').max(1000),
      createDraft: z.boolean().optional().default(true),
    }),
  }),
  workflowController.generateFromPrompt
);

router.get('/:id', validate({ params: idParamsSchema }), workflowController.getWorkflow);
router.patch(
  '/:id',
  validate({ params: idParamsSchema, body: updateWorkflowSchema }),
  workflowController.updateWorkflow
);
router.delete('/:id', validate({ params: idParamsSchema }), workflowController.deleteWorkflow);

router.post(
  '/:id/execute',
  validate({
    params: idParamsSchema,
    body: z.object({ triggerData: z.any().optional() }).optional().default({}),
  }),
  executionController.executeWorkflowRoute
);

router.post(
  '/:id/duplicate',
  validate({ params: idParamsSchema }),
  workflowController.duplicateWorkflow
);
router.patch(
  '/:id/active',
  validate({ params: idParamsSchema, body: z.object({ isActive: z.boolean() }) }),
  workflowController.toggleActive
);
router.patch(
  '/:id/status',
  validate({ params: idParamsSchema, body: z.object({ status: z.enum(['draft', 'published']) }) }),
  workflowController.publishWorkflow
);
router.get('/:id/export', validate({ params: idParamsSchema }), workflowController.exportWorkflow);
router.get('/:id/versions', validate({ params: idParamsSchema }), workflowController.getVersions);
router.post(
  '/:id/versions/:version/restore',
  validate({ params: z.object({ id: z.string().min(1), version: z.coerce.number().int().min(1) }) }),
  workflowController.restoreVersion
);

module.exports = router;
