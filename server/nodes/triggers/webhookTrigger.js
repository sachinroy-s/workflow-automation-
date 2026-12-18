module.exports = {
  type: 'webhook_trigger',
  label: 'Webhook Trigger',
  category: 'triggers',
  description: 'Starts the workflow when an HTTP request hits its unique webhook URL.',
  ports: {
    inputs: [],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'method',
      label: 'HTTP Method',
      type: 'select',
      options: ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      default: 'POST',
    },
    {
      name: 'responseMode',
      label: 'Response Mode',
      type: 'select',
      options: ['immediate', 'onFinish'],
      default: 'immediate',
      description: 'Respond immediately (202) or wait until workflow finishes.',
    },
    {
      name: 'authSecret',
      label: 'Header Secret (x-webhook-secret)',
      type: 'string',
      default: '',
      placeholder: 'Optional shared secret',
    },
  ],
  async execute({ items }) {
    if (Array.isArray(items) && items.length > 0) {
      return items;
    }
    return [{ json: { body: {}, headers: {}, query: {}, _untrustedInput: true } }];
  },
};
