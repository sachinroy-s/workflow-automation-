const express = require('express');
const { z } = require('zod');
const templateController = require('../controllers/template.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get(
  '/',
  validate({
    query: z.object({
      category: z.string().trim().optional(),
      q: z.string().trim().optional(),
    }),
  }),
  templateController.listTemplates
);

router.post(
  '/:id/use',
  validate({ params: z.object({ id: z.string().min(1) }) }),
  templateController.useTemplate
);

module.exports = router;
