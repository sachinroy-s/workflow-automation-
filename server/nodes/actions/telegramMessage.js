module.exports = {
  type: 'telegram_message',
  label: 'Telegram Message',
  category: 'actions',
  description: 'Sends a message to a Telegram chat using a Bot Token credential.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'credentialId',
      label: 'Telegram Credential ID',
      type: 'string',
      placeholder: 'Telegram Bot credential ID',
    },
    {
      name: 'chatId',
      label: 'Chat ID',
      type: 'string',
      required: true,
      placeholder: '123456789',
      supportsExpressions: true,
    },
    {
      name: 'text',
      label: 'Message Text',
      type: 'textarea',
      required: true,
      placeholder: '{{ $json.summary }}',
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, credentials, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const botToken = credentials?.botToken;
    const results = [];

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);

      if (!botToken || botToken === 'mock') {
        results.push({
          json: {
            ...(inputItems[i].json || {}),
            telegramSent: true,
            simulated: true,
            chatId: resolved.chatId,
            text: resolved.text,
          },
        });
        continue;
      }

      const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
      const res = await fetch(url, {
        method: 'POST',
        signal: context.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: resolved.chatId,
          text: String(resolved.text || ''),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(`Telegram API error: ${data.description || res.status}`);
      }

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          telegramSent: true,
          messageId: data.result?.message_id,
        },
      });
    }

    return results;
  },
};
