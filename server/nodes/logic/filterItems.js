const { compareValues } = require('./ifCondition');

module.exports = {
  type: 'filter_items',
  label: 'Filter',
  category: 'logic',
  description: 'Filters the items array, keeping only items that match the condition.',
  ports: {
    inputs: ['main'],
    outputs: ['main'],
  },
  paramsSchema: [
    {
      name: 'leftValue',
      label: 'Value 1',
      type: 'string',
      required: true,
      placeholder: '{{ $json.score }}',
      supportsExpressions: true,
    },
    {
      name: 'operator',
      label: 'Operator',
      type: 'select',
      options: ['equals', 'notEquals', 'contains', 'greaterThan', 'lessThan', 'exists', 'isEmpty'],
      default: 'equals',
    },
    {
      name: 'rightValue',
      label: 'Value 2',
      type: 'string',
      default: '',
      supportsExpressions: true,
    },
  ],
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) ? items : [];
    return inputItems.filter((item, i) => {
      const resolved = context.resolveItemParams(params, item, i);
      return compareValues(resolved.leftValue, resolved.operator || 'equals', resolved.rightValue);
    });
  },
};
