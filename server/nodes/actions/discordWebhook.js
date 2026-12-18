const { assertSafeUrl } = require('../../utils/ssrfGuard');

module.exports = {
  type: 'discord_webhook',
  label: 'Discord Webhook',
  category: 'actions',
  description: 'Posts a message to a Discord channel via webhook.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'credentialId',
      label: 'Discord Credential ID (optional)',
      type: 'string',
      placeholder: 'Discord credential ID',
    },
    {
      name: 'webhookUrl',
      label: 'Webhook URL (if no credential)',
      type: 'string',
      placeholder: 'https://discord.com/api/webhooks/...',
      supportsExpressions: true,
    },
    {
      name: 'content',
      label: 'Message Content',
      type: 'textarea',
      required: true,
      placeholder: '{{ $json.summary }}',
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, credentials, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const results = [];

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);
      const targetUrl = credentials?.webhookUrl || resolved.webhookUrl;

      if (!targetUrl || targetUrl === 'mock') {
        results.push({
          json: {
            ...(inputItems[i].json || {}),
            discordSent: true,
            simulated: true,
            content: resolved.content,
          },
        });
        continue;
      }

      const safeUrl = await assertSafeUrl(targetUrl);
      const res = await fetch(safeUrl, {
        method: 'POST',
        signal: context.signal,
        redirect: 'manual',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: String(resolved.content || '') }),
      });

      if (!res.ok) {
        throw new Error(`Discord webhook error (${res.status})`);
      }

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          discordSent: true,
          statusCode: res.status,
        },
      });
    }

    return results;
  },
};
