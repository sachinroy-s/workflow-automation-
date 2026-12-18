const mongoose = require('mongoose');

const nodeResultSchema = new mongoose.Schema(
  {
    nodeId: { type: String, required: true },
    nodeName: { type: String, default: '' },
    nodeType: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'running', 'success', 'failed', 'skipped'],
      required: true,
    },
    input: { type: mongoose.Schema.Types.Mixed, default: null },
    output: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: null },
    durationMs: { type: Number, default: 0 },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  { _id: false }
);

const executionSchema = new mongoose.Schema(
  {
    workflowId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workflow',
      required: true,
      index: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['queued', 'running', 'success', 'failed', 'cancelled'],
      default: 'queued',
      index: true,
    },
    triggeredBy: {
      type: String,
      enum: ['manual', 'webhook', 'schedule'],
      default: 'manual',
    },
    triggerData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    nodeResults: {
      type: [nodeResultSchema],
      default: [],
    },
    aiUsage: {
      promptTokens: { type: Number, default: 0 },
      completionTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      estimatedCostUsd: { type: Number, default: 0 },
      aiCalls: { type: Number, default: 0 },
    },
    error: { type: String, default: null },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      index: { expireAfterSeconds: 0 },
    },
  },
  {
    timestamps: true,
  }
);

executionSchema.index({ ownerId: 1, createdAt: -1 });
executionSchema.index({ workflowId: 1, createdAt: -1 });

module.exports = mongoose.model('Execution', executionSchema);
