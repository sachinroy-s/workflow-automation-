module.exports = {
  type: 'wait_delay',
  label: 'Wait / Delay',
  category: 'logic',
  description: 'Pauses workflow execution for a specified duration in milliseconds.',
  ports: {
    inputs: ['main'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'delayMs',
      label: 'Delay (ms)',
      type: 'number',
      required: true,
      default: 1000,
      description: 'Duration to wait (max 60000ms).',
    },
  ],
  async execute({ params, items, context }) {
    const delayMs = Math.min(Math.max(0, Number(params?.delayMs) || 0), 60000);
    if (delayMs > 0) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        if (context?.signal) {
          context.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(new Error('Wait cancelled'));
            },
            { once: true }
          );
        }
      });
    }
    return Array.isArray(items) ? items : [];
  },
};
