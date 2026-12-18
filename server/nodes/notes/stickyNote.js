module.exports = {
  type: 'sticky_note',
  label: 'Sticky Note',
  category: 'notes',
  description: 'Adds documentation or comments directly on the workflow canvas.',
  ports: {
    inputs: [],
    outputs: [],
  },
  paramsSchema: [
    {
      name: 'text',
      label: 'Note Content',
      type: 'textarea',
      default: 'Describe this part of the workflow...',
    },
  ],
  async execute({ items }) {
    return items || [];
  },
};
