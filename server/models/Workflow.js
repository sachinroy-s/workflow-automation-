const mongoose = require('mongoose');

const nodeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: { type: String, required: true },
    name: { type: String, required: true },
    position: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
    },
    params: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const connectionSchema = new mongoose.Schema(
  {
    id: { type: String, default: '' },
    from: { type: String, required: true },
    fromPort: { type: String, default: 'main' },
    to: { type: String, required: true },
    toPort: { type: String, default: 'main' },
  },
  { _id: false }
);

const versionSnapshotSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    name: { type: String, required: true },
    nodes: { type: [nodeSchema], default: [] },
    connections: { type: [connectionSchema], default: [] },
    settings: { type: mongoose.Schema.Types.Mixed, default: {} },
    savedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const workflowSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    description: {
      type: String,
      default: '',
      maxlength: 500,
    },
    nodes: {
      type: [nodeSchema],
      default: [],
    },
    connections: {
      type: [connectionSchema],
      default: [],
    },
    settings: {
      timeout: { type: Number, default: 300000 },
      errorWorkflowId: { type: String, default: null },
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
    },
    isActive: {
      type: Boolean,
      default: false,
    },
    tags: {
      type: [String],
      default: [],
    },
    version: {
      type: Number,
      default: 1,
    },
    versions: {
      type: [versionSnapshotSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

workflowSchema.index({ ownerId: 1, updatedAt: -1 });
workflowSchema.index({ name: 'text', description: 'text', tags: 'text' });

module.exports = mongoose.model('Workflow', workflowSchema);
