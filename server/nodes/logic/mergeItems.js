module.exports = {
  type: 'merge_items',
  label: 'Merge',
  category: 'logic',
  description: 'Combines items from multiple incoming branches into one stream.',
  ports: {
    inputs: ['input1', 'input2'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'mode',
      label: 'Merge Mode',
      type: 'select',
      options: ['append', 'deduplicate'],
      default: 'append',
    },
    {
      name: 'dedupKey',
      label: 'Deduplicate Key (optional)',
      type: 'string',
      default: 'id',
      description: 'Used when Merge Mode is deduplicate.',
    },
  ],
  async execute({ params, items }) {
    const inputItems = Array.isArray(items) ? items : [];
    if (params?.mode === 'deduplicate') {
      const key = params.dedupKey || 'id';
      const seen = new Set();
      return inputItems.filter((item) => {
        const val = item?.json?.[key];
        if (val === undefined) return true;
        const str = String(val);
        if (seen.has(str)) return false;
        seen.add(str);
        return true;
      });
    }
    return inputItems;
  },
};
