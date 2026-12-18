function compareValues(actual, operator, expected) {
  switch (operator) {
    case 'equals':
      return String(actual) === String(expected);
    case 'notEquals':
      return String(actual) !== String(expected);
    case 'contains':
      return String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
    case 'greaterThan':
      return Number(actual) > Number(expected);
    case 'lessThan':
      return Number(actual) < Number(expected);
    case 'exists':
      return actual !== undefined && actual !== null;
    case 'isEmpty':
      return (
        actual === undefined ||
        actual === null ||
        actual === '' ||
        (Array.isArray(actual) && actual.length === 0)
      );
    default:
      return false;
  }
}

module.exports = {
  type: 'if_condition',
  label: 'IF',
  category: 'logic',
  description: 'Routes items to the true or false output port based on a condition.',
  ports: {
    inputs: ['main'],
    outputs: ['true', 'false'],
  },
  paramsSchema: [
    {
      name: 'leftValue',
      label: 'Value 1',
      type: 'string',
      required: true,
      placeholder: '{{ $json.status }}',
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
      placeholder: 'active',
      supportsExpressions: true,
    },
  ],
  compareValues,
  async execute({ params, items, context }) {
    const inputItems = Array.isArray(items) ? items : [];
    const trueItems = [];
    const falseItems = [];

    for (let i = 0; i < inputItems.length; i++) {
      const item = inputItems[i];
      const resolved = context.resolveItemParams(params, item, i);
      const passed = compareValues(resolved.leftValue, resolved.operator || 'equals', resolved.rightValue);
      if (passed) {
        trueItems.push(item);
      } else {
        falseItems.push(item);
      }
    }

    return {
      true: trueItems,
      false: falseItems,
    };
  },
};
