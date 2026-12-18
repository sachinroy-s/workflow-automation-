const Template = require('../models/Template');
const Workflow = require('../models/Workflow');
const AppError = require('../utils/AppError');
const defaultTemplates = require('../data/defaultTemplates');

async function ensureDefaultTemplates() {
  const count = await Template.countDocuments();
  if (count === 0) {
    await Template.insertMany(defaultTemplates, { ordered: false }).catch(() => {});
  }
}

exports.listTemplates = async (req, res, next) => {
  try {
    await ensureDefaultTemplates();
    const { category, q } = req.query;
    const filter = {};
    if (category) filter.category = category;
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { description: regex }, { category: regex }];
    }

    const items = await Template.find(filter).sort({ name: 1 }).lean();
    res.status(200).json({ items });
  } catch (err) {
    next(err);
  }
};

exports.useTemplate = async (req, res, next) => {
  try {
    const template = await Template.findById(req.params.id);
    if (!template) {
      throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template not found');
    }

    const wfData = template.workflowJson || {};
    const workflow = await Workflow.create({
      ownerId: req.user.id,
      name: template.name,
      description: template.description,
      nodes: wfData.nodes || [],
      connections: wfData.connections || [],
      settings: wfData.settings || { timeout: 300000, errorWorkflowId: null },
      tags: wfData.tags || [],
      status: 'draft',
      isActive: false,
      version: 1,
      versions: [
        {
          version: 1,
          name: template.name,
          nodes: wfData.nodes || [],
          connections: wfData.connections || [],
          settings: wfData.settings || { timeout: 300000, errorWorkflowId: null },
          savedAt: new Date(),
        },
      ],
    });

    res.status(201).json({ workflow });
  } catch (err) {
    next(err);
  }
};
