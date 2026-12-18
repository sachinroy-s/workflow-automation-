const mongoose = require('mongoose');

const templateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    description: { type: String, required: true },
    category: { type: String, required: true, index: true },
    workflowJson: {
      nodes: { type: Array, default: [] },
      connections: { type: Array, default: [] },
      settings: { type: mongoose.Schema.Types.Mixed, default: { timeout: 300000 } },
      tags: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Template', templateSchema);
