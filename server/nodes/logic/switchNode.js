module.exports = {
  type: 'switch_node',
  label: 'Switch',
  category: 'logic',
  description: 'Routes items to case0, case1, case2, or default output port.',
  ports: {
    inputs: ['main'],
    outputs: ['case0', 'case1', 'case2', 'default'],
  },
  paramsSchema: [
    {
      name: 'value',
      label: 'Value to Match',
      type: 'string',
      required: true,
      placeholder: '{{ $json.type }}',
      supportsExpressions: true,
    },
    {
      name: 'case0Value',
      label: 'Case 0 Equals',
      type: 'string',
      default: '',
      supportsExpressions: true,
    },
    {
      name: 'case1Value',
      label: 'Case 1 Equals',
      type: 'string',
      default: '',
      supportsExpressions: true,
    },
    {
      name: 'case2Value',
      label: 'Case 2 Equals',
      type: 'string',
      default: '',
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) ? items : [];
    const out = { case0: [], case1: [], case2: [], default: [] };

    for (let i = 0; i < inputItems.length; i++) {
      const item = inputItems[i];
      const resolved = context.resolveItemParams(params, item, i);
      const val = String(resolved.value ?? '');

      if (resolved.case0Value !== '' && val === String(resolved.case0Value)) {
        out.case0.push(item);
      } else if (resolved.case1Value !== '' && val === String(resolved.case1Value)) {
        out.case1.push(item);
      } else if (resolved.case2Value !== '' && val === String(resolved.case2Value)) {
        out.case2.push(item);
      } else {
        out.default.push(item);
      }
    }

    return out;
  },
};
