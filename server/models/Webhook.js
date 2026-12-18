const mongoose = require('mongoose');

const webhookSchema = new mongoose.Schema(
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
    token: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    mode: {
      type: String,
      enum: ['test', 'production'],
      required: true,
    },
    authSecret: {
      type: String,
      default: '',
    },
    isListening: {
      type: Boolean,
      default: false,
    },
    lastTestEvent: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

webhookSchema.index({ workflowId: 1, mode: 1 }, { unique: true });

module.exports = mongoose.model('Webhook', webhookSchema);
