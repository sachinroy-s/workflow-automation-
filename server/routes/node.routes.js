const express = require('express');
const { z } = require('zod');
const { listNodes, getNode } = require('../nodes/registry');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const AppError = require('../utils/AppError');
const { resolveExpressions } = require('../engine/expressionResolver');
const { checkAndIncrementAiLimit } = require('../services/usageLimiter');

const router = express.Router();

router.get('/', authenticate, (_req, res) => {
  res.status(200).json({ nodes: listNodes() });
});

const executeSingleNodeSchema = z.object({
  params: z.record(z.any()).optional().default({}),
  items: z.array(z.any()).optional().default([{ json: {} }]),
  nodeOutputsByName: z.record(z.any()).optional().default({}),
});

router.post(
  '/:type/execute',
  authenticate,
  validate({ body: executeSingleNodeSchema }),
  async (req, res, next) => {
    try {
      const plugin = getNode(req.params.type);
      if (!plugin) {
        throw new AppError(404, 'NODE_NOT_FOUND', `Node type "${req.params.type}" not found`);
      }

      if (plugin.category === 'ai') {
        await checkAndIncrementAiLimit(req.user.id, 1);
      }

      const { params, items, nodeOutputsByName } = req.body;
      const normalizedItems = items.map((entry) =>
        entry && typeof entry === 'object' && 'json' in entry ? entry : { json: entry }
      );

      const startedAt = Date.now();
      const controller = new AbortController();

      const context = {
        nodeType: plugin.type,
        signal: controller.signal,
        resolveItemParams: (paramsObj, item) =>
          resolveExpressions(paramsObj, {
            currentJson: item?.json || {},
            nodeOutputsByName,
          }),
      };

      const output = await plugin.execute({
        params,
        items: normalizedItems,
        credentials: null,
        context,
      });

      res.status(200).json({
        status: 'success',
        durationMs: Date.now() - startedAt,
        output,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
