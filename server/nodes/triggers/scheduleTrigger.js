module.exports = {
  type: 'schedule_trigger',
  label: 'Schedule Trigger',
  category: 'triggers',
  description: 'Runs the workflow automatically on a cron schedule.',
  ports: {
    inputs: [],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'cron',
      label: 'Cron Expression',
      type: 'string',
      required: true,
      default: '*/5 * * * *',
      placeholder: '*/5 * * * *',
      description: 'Standard 5-field cron expression (minute hour day month weekday).',
    },
    {
      name: 'timezone',
      label: 'Timezone',
      type: 'string',
      default: 'UTC',
      placeholder: 'UTC',
    },
    {
      name: 'payload',
      label: 'Static Payload (JSON)',
      type: 'json',
      default: { scheduled: true },
    },
  ],
  async execute({ params, items }) {
    if (Array.isArray(items) && items.length > 0) {
      return items;
    }
    return [
      {
        json: {
          ...(typeof params?.payload === 'object' && params.payload !== null ? params.payload : {}),
          triggeredAt: new Date().toISOString(),
        },
      },
    ];
  },
};
