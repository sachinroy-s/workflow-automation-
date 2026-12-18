const nodemailer = require('nodemailer');

module.exports = {
  type: 'send_email',
  label: 'Send Email (SMTP)',
  category: 'actions',
  description: 'Sends an email via SMTP using an encrypted SMTP credential.',
  ports: { inputs: ['main'], outputs: ['main'] },
  paramsSchema: [
    {
      name: 'credentialId',
      label: 'SMTP Credential ID',
      type: 'string',
      placeholder: 'Select or paste SMTP credential ID',
    },
    {
      name: 'to',
      label: 'To',
      type: 'string',
      required: true,
      placeholder: '{{ $json.email }}',
      supportsExpressions: true,
    },
    {
      name: 'subject',
      label: 'Subject',
      type: 'string',
      required: true,
      placeholder: 'Alert: {{ $json.title }}',
      supportsExpressions: true,
    },
    {
      name: 'text',
      label: 'Body (Text)',
      type: 'textarea',
      required: true,
      placeholder: 'Hello {{ $json.name }}...',
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, credentials, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const results = [];

    const useJsonTransport = !credentials || !credentials.host || credentials.host === 'mock';
    const transporter = useJsonTransport
      ? nodemailer.createTransport({ jsonTransport: true })
      : nodemailer.createTransport({
          host: credentials.host,
          port: Number(credentials.port) || 587,
          secure: Boolean(credentials.secure),
          auth: {
            user: credentials.user,
            pass: credentials.pass,
          },
        });

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);
      const info = await transporter.sendMail({
        from: credentials?.from || credentials?.user || 'noreply@flowai.local',
        to: resolved.to,
        subject: resolved.subject,
        text: resolved.text,
      });

      results.push({
        json: {
          ...(inputItems[i].json || {}),
          emailSent: true,
          messageId: info.messageId,
          simulated: useJsonTransport,
        },
      });
    }

    return results;
  },
};
