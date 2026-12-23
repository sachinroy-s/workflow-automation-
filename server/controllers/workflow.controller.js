const Workflow = require('../models/Workflow');
const AppError = require('../utils/AppError');
const { assertOwnership } = require('../middleware/auth');
const { registerWorkflowSchedule, unregisterWorkflowSchedule } = require('../jobs/queue');
const { generateWorkflowFromPrompt } = require('../services/ai/workflowGenerator');
const { checkAndIncrementAiLimit } = require('../services/usageLimiter');

const MAX_VERSION_HISTORY = 20;

function createSnapshot(workflow) {
  return {
    version: workflow.version,
    name: workflow.name,
    nodes: workflow.nodes,
    connections: workflow.connections,
    settings: workflow.settings,
    savedAt: new Date(),
  };
}

exports.listWorkflows = async (req, res, next) => {
  try {
    const { q, status, isActive, tag, page, limit } = req.query;

    const filter = {};
    if (req.user.role !== 'admin') {
      filter.ownerId = req.user.id;
    }
    if (status) {
      filter.status = status;
    }
    if (isActive !== undefined) {
      filter.isActive = isActive === 'true';
    }
    if (tag) {
      filter.tags = tag;
    }
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { description: regex }, { tags: regex }];
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Workflow.find(filter)
        .select('-versions')
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Workflow.countDocuments(filter),
    ]);

    res.status(200).json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.createWorkflow = async (req, res, next) => {
  try {
    const { name, description, nodes, connections, settings, tags } = req.body;

    const workflow = await Workflow.create({
      ownerId: req.user.id,
      name,
      description: description || '',
      nodes: nodes || [],
      connections: connections || [],
      settings: settings || { timeout: 300000, errorWorkflowId: null },
      tags: tags || [],
      status: 'draft',
      isActive: false,
      version: 1,
      versions: [
        {
          version: 1,
          name,
          nodes: nodes || [],
          connections: connections || [],
          settings: settings || { timeout: 300000, errorWorkflowId: null },
          savedAt: new Date(),
        },
      ],
    });

    res.status(201).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.getWorkflow = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    res.status(200).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.updateWorkflow = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    const { name, description, nodes, connections, settings, tags, status } = req.body;

    if (name !== undefined) workflow.name = name;
    if (description !== undefined) workflow.description = description;
    if (nodes !== undefined) workflow.nodes = nodes;
    if (connections !== undefined) workflow.connections = connections;
    if (settings !== undefined) {
      workflow.settings = { ...workflow.settings, ...settings };
    }
    if (tags !== undefined) workflow.tags = tags;
    if (status !== undefined) workflow.status = status;

    workflow.version += 1;
    workflow.versions.push(createSnapshot(workflow));
    if (workflow.versions.length > MAX_VERSION_HISTORY) {
      workflow.versions = workflow.versions.slice(-MAX_VERSION_HISTORY);
    }

    await workflow.save();
    res.status(200).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.deleteWorkflow = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    await workflow.deleteOne();
    res.status(200).json({ message: 'Workflow deleted' });
  } catch (err) {
    next(err);
  }
};

exports.duplicateWorkflow = async (req, res, next) => {
  try {
    const source = await Workflow.findById(req.params.id);
    if (!source) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(source.ownerId, req.user);

    const copyName = `${source.name} (Copy)`.slice(0, 120);
    const duplicated = await Workflow.create({
      ownerId: req.user.id,
      name: copyName,
      description: source.description,
      nodes: source.nodes,
      connections: source.connections,
      settings: source.settings,
      tags: source.tags,
      status: 'draft',
      isActive: false,
      version: 1,
      versions: [
        {
          version: 1,
          name: copyName,
          nodes: source.nodes,
          connections: source.connections,
          settings: source.settings,
          savedAt: new Date(),
        },
      ],
    });

    res.status(201).json({ workflow: duplicated });
  } catch (err) {
    next(err);
  }
};

exports.toggleActive = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    workflow.isActive = req.body.isActive;
    await workflow.save();

    if (workflow.isActive) {
      await registerWorkflowSchedule(workflow);
    } else {
      await unregisterWorkflowSchedule(workflow._id);
    }

    res.status(200).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.publishWorkflow = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    workflow.status = req.body.status;
    if (workflow.status === 'draft') {
      workflow.isActive = false;
    }
    await workflow.save();

    res.status(200).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.exportWorkflow = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    res.status(200).json({
      exportVersion: 1,
      exportedAt: new Date().toISOString(),
      workflow: {
        name: workflow.name,
        description: workflow.description,
        nodes: workflow.nodes,
        connections: workflow.connections,
        settings: workflow.settings,
        tags: workflow.tags,
      },
    });
  } catch (err) {
    next(err);
  }
};

exports.importWorkflow = async (req, res, next) => {
  try {
    const payload = req.body.workflow || req.body;
    const workflow = await Workflow.create({
      ownerId: req.user.id,
      name: payload.name,
      description: payload.description || '',
      nodes: payload.nodes || [],
      connections: payload.connections || [],
      settings: payload.settings || { timeout: 300000, errorWorkflowId: null },
      tags: payload.tags || [],
      status: 'draft',
      isActive: false,
      version: 1,
      versions: [
        {
          version: 1,
          name: payload.name,
          nodes: payload.nodes || [],
          connections: payload.connections || [],
          settings: payload.settings || { timeout: 300000, errorWorkflowId: null },
          savedAt: new Date(),
        },
      ],
    });

    res.status(201).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.getVersions = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id).select('ownerId version versions');
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    const versions = [...(workflow.versions || [])].reverse();
    res.status(200).json({ currentVersion: workflow.version, versions });
  } catch (err) {
    next(err);
  }
};

exports.restoreVersion = async (req, res, next) => {
  try {
    const workflow = await Workflow.findById(req.params.id);
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    assertOwnership(workflow.ownerId, req.user);

    const targetVersion = Number(req.params.version);
    const snapshot = workflow.versions.find((v) => v.version === targetVersion);
    if (!snapshot) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${targetVersion} not found`);
    }

    workflow.name = snapshot.name;
    workflow.nodes = snapshot.nodes;
    workflow.connections = snapshot.connections;
    workflow.settings = snapshot.settings || workflow.settings;
    workflow.version += 1;
    workflow.versions.push(createSnapshot(workflow));
    if (workflow.versions.length > MAX_VERSION_HISTORY) {
      workflow.versions = workflow.versions.slice(-MAX_VERSION_HISTORY);
    }

    await workflow.save();
    res.status(200).json({ workflow });
  } catch (err) {
    next(err);
  }
};

exports.generateFromPrompt = async (req, res, next) => {
  try {
    await checkAndIncrementAiLimit(req.user.id, 1);
    const { prompt, createDraft } = req.body;
    const generated = await generateWorkflowFromPrompt(prompt);

    if (createDraft) {
      const workflow = await Workflow.create({
        ownerId: req.user.id,
        name: generated.workflow.name,
        description: generated.workflow.description,
        nodes: generated.workflow.nodes,
        connections: generated.workflow.connections,
        status: 'draft',
        isActive: false,
        version: 1,
        versions: [
          {
            version: 1,
            name: generated.workflow.name,
            nodes: generated.workflow.nodes,
            connections: generated.workflow.connections,
            settings: { timeout: 300000, errorWorkflowId: null },
            savedAt: new Date(),
          },
        ],
      });
      return res.status(201).json({ workflow, aiMeta: generated.aiMeta });
    }

    return res.status(200).json(generated);
  } catch (err) {
    return next(err);
  }
};
