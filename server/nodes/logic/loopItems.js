const { getByPath } = require('../../engine/expressionResolver');

module.exports = {
  type: 'loop_items',
  label: 'Loop Over Items',
  category: 'logic',
  description: 'Expands an array field into individual items or tags each item with loop metadata.',
  ports: {
    inputs: ['main'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'arrayField',
      label: 'Array Field Path (optional)',
      type: 'string',
      default: '',
      placeholder: 'items',
      description: 'If set, splits item.json[arrayField] into separate items.',
    },
    {
      name: 'batchSize',
      label: 'Batch Size',
      type: 'number',
      default: 1,
    },
  ],
  async execute({ params, items }) {
    const inputItems = Array.isArray(items) ? items : [];
    const arrayField = (params?.arrayField || '').trim();
    const batchSize = Math.max(1, Number(params?.batchSize) || 1);

    let expanded = [];
    if (arrayField) {
      for (const item of inputItems) {
        const arr = getByPath(item?.json || {}, arrayField);
        if (Array.isArray(arr)) {
          for (const entry of arr) {
            expanded.push({
              json: typeof entry === 'object' && entry !== null ? entry : { value: entry },
            });
          }
        }
      }
    } else {
      expanded = inputItems;
    }

    const total = expanded.length;
    return expanded.map((item, index) => ({
      json: {
        ...(item.json || {}),
        _loop: {
          index,
          total,
          batch: Math.floor(index / batchSize),
          isFirst: index === 0,
          isLast: index === total - 1,
        },
      },
    }));
  },
};
