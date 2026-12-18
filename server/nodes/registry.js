const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

const nodesMap = new Map();
let loaded = false;

/**
 * Auto-loads all node plugin files from server/nodes/<category>/<name>.js.
 * Adding a new node = adding one file.
 */
function loadNodes({ force = false } = {}) {
  if (loaded && !force) return nodesMap;

  nodesMap.clear();
  const nodesRoot = __dirname;
  const entries = fs.readdirSync(nodesRoot, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const categoryDir = path.join(nodesRoot, entry.name);
    const files = fs.readdirSync(categoryDir, { withFileTypes: true });

    for (const file of files) {
      if (!file.isFile() || !file.name.endsWith('.js')) continue;
      const fullPath = path.join(categoryDir, file.name);
      try {
        const plugin = require(fullPath);
        if (!plugin || !plugin.type || typeof plugin.execute !== 'function') {
          logger.warn({ file: fullPath }, 'Skipping invalid node plugin (missing type or execute)');
          continue;
        }
        nodesMap.set(plugin.type, plugin);
      } catch (err) {
        logger.error({ file: fullPath, err: err.message }, 'Failed to load node plugin');
      }
    }
  }

  loaded = true;
  logger.info({ count: nodesMap.size }, 'Node registry loaded');
  return nodesMap;
}

function getNode(type) {
  if (!loaded) loadNodes();
  return nodesMap.get(type) || null;
}

function hasNode(type) {
  if (!loaded) loadNodes();
  return nodesMap.has(type);
}

function listNodes() {
  if (!loaded) loadNodes();
  return [...nodesMap.values()].map((node) => ({
    type: node.type,
    label: node.label,
    category: node.category,
    description: node.description,
    paramsSchema: node.paramsSchema || [],
    ports: node.ports || { inputs: ['main'], outputs: ['main'] },
  }));
}

module.exports = { loadNodes, getNode, hasNode, listNodes };
