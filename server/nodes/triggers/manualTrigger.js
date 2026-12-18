module.exports = {
  type: 'manual_trigger',
  label: 'Manual Trigger',
  category: 'triggers',
  description: 'Starts the workflow when manually triggered by a user.',
  ports: {
    inputs: [],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'payload',
      label: 'Sample Payload (JSON)',
      type: 'json',
      default: { triggeredAt: 'manual' },
      description: 'Optional initial JSON payload passed to the next node.',
    },
  ],
  async execute({ params, items }) {
    if (Array.isArray(items) && items.length > 0) {
      return items;
    }

    let payload = params?.payload ?? { triggered: true };
    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload);
      } catch {
        payload = { raw: payload };
      }
    }

    if (Array.isArray(payload)) {
      return payload.map((entry) => (entry && entry.json ? entry : { json: entry }));
    }

    return [{ json: typeof payload === 'object' && payload !== null ? payload : { value: payload } }];
  },
};
