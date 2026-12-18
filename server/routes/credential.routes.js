const express = require('express');
const { z } = require('zod');
const credentialController = require('../controllers/credential.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const credentialTypes = z.enum(['smtp', 'telegram', 'discord', 'api_key', 'bearer_token']);

const createSchema = z.object({
  name: z.string().trim().min(1).max(100),
  type: credentialTypes,
  data: z.record(z.any()),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  type: credentialTypes.optional(),
  data: z.record(z.any()).optional(),
});

router.use(authenticate);

router.get('/', credentialController.listCredentials);
router.post('/', validate({ body: createSchema }), credentialController.createCredential);
router.patch(
  '/:id',
  validate({ params: z.object({ id: z.string().min(1) }), body: updateSchema }),
  credentialController.updateCredential
);
router.delete(
  '/:id',
  validate({ params: z.object({ id: z.string().min(1) }) }),
  credentialController.deleteCredential
);
router.post(
  '/:id/test',
  validate({ params: z.object({ id: z.string().min(1) }) }),
  credentialController.testCredential
);

module.exports = router;
