const logger = require('../../utils/logger');

module.exports = {
  type: 'write_log',
  label: 'Write to Log',
  category: 'actions',
  description: 'Writes a structured log entry for debugging and audit trails.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'level',
      label: 'Log Level',
      type: 'select',
      options: ['info', 'warn', 'error'],
      default: 'info',
    },
    {
      name: 'message',
      label: 'Message',
      type: 'string',
      required: true,
      placeholder: 'Processed item {{ $json.id }}',
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    return inputItems.map((item, idx) => {
      const resolved = context.resolveItemParams(params, item, idx);
      const level = ['info', 'warn', 'error'].includes(resolved.level) ? resolved.level : 'info';
      logger[level](
        {
          workflowId: context.workflowId,
          executionId: context.executionId,
          nodeName: context.nodeName,
          message: resolved.message,
        },
        'Workflow log node entry'
      );
      return {
        json: {
          ...(item.json || {}),
          _logged: { level, message: resolved.message, timestamp: new Date().toISOString() },
        },
      };
    });
  },
};
