const { assertSafeUrl } = require('../../utils/ssrfGuard');

module.exports = {
  type: 'http_request',
  label: 'HTTP Request',
  category: 'actions',
  description: 'Makes an outbound HTTP request with SSRF protection.',
  ports: {
    inputs: ['main'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'method',
      label: 'Method',
      type: 'select',
      options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      default: 'GET',
      required: true,
    },
    {
      name: 'url',
      label: 'URL',
      type: 'string',
      required: true,
      placeholder: 'https://api.example.com/data',
      supportsExpressions: true,
    },
    {
      name: 'headers',
      label: 'Headers (JSON)',
      type: 'json',
      default: {},
      supportsExpressions: true,
    },
    {
      name: 'body',
      label: 'Body (JSON)',
      type: 'json',
      default: null,
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) && items.length > 0 ? items : [{ json: {} }];
    const results = [];

    for (let i = 0; i < inputItems.length; i++) {
      const resolved = context.resolveItemParams(params, inputItems[i], i);
      const method = (resolved.method || 'GET').toUpperCase();
      const rawUrl = String(resolved.url || '').trim();

      const safeUrl = await assertSafeUrl(rawUrl);

      let headers = resolved.headers || {};
      if (typeof headers === 'string') {
        try {
          headers = JSON.parse(headers);
        } catch {
          headers = {};
        }
      }

      const fetchOptions = {
        method,
        headers: { ...headers },
        signal: context.signal,
        redirect: 'manual', // Prevent SSRF via HTTP 3xx redirects to internal IPs
      };

      if (['POST', 'PUT', 'PATCH'].includes(method) && resolved.body !== null && resolved.body !== undefined) {
        if (typeof resolved.body === 'object') {
          fetchOptions.body = JSON.stringify(resolved.body);
          if (!fetchOptions.headers['Content-Type'] && !fetchOptions.headers['content-type']) {
            fetchOptions.headers['Content-Type'] = 'application/json';
          }
        } else {
          fetchOptions.body = String(resolved.body);
        }
      }

      const response = await fetch(safeUrl, fetchOptions);
      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

      results.push({
        json: {
          statusCode: response.status,
          ok: response.ok,
          headers: Object.fromEntries(response.headers.entries()),
          data,
        },
      });
    }

    return results;
  },
};
