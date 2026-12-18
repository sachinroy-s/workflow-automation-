module.exports = {
  type: 'respond_webhook',
  label: 'Respond to Webhook',
  category: 'actions',
  description: 'Formats a custom HTTP response payload for webhook-triggered workflows.',
  ports: {
    inputs: ['main'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'statusCode',
      label: 'HTTP Status Code',
      type: 'number',
      default: 200,
    },
    {
      name: 'body',
      label: 'Response Body (JSON)',
      type: 'json',
      default: { ok: true },
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    return inputItems.map((item, idx) => {
      const resolved = context.resolveItemParams(params, item, idx);
      return {
        json: {
          ...(item.json || {}),
          _webhookResponse: {
            statusCode: Number(resolved.statusCode) || 200,
            body: resolved.body ?? { ok: true },
          },
        },
      };
    });
  },
};
