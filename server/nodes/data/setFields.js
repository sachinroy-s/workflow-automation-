module.exports = {
  type: 'set_fields',
  label: 'Set / Edit Fields',
  category: 'data',
  description: 'Sets or transforms fields on each incoming item.',
  ports: {
    inputs: ['main'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'keepOnlySet',
      label: 'Keep Only Set Fields',
      type: 'boolean',
      default: false,
      description: 'If enabled, drops existing fields and keeps only newly set fields.',
    },
    {
      name: 'fields',
      label: 'Fields (JSON key-value map)',
      type: 'json',
      default: { processed: true },
      supportsExpressions: true,
      description: 'Key-value pairs to set on each item. Supports {{ $json.field }} expressions.',
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];

    return inputItems.map((item, idx) => {
      const resolved = context.resolveItemParams(params, item, idx);
      let fields = resolved.fields || {};
      if (typeof fields === 'string') {
        try {
          fields = JSON.parse(fields);
        } catch {
          fields = {};
        }
      }

      const base = resolved.keepOnlySet ? {} : { ...(item.json || {}) };
      return {
        json: {
          ...base,
          ...fields,
        },
      };
    });
  },
};
