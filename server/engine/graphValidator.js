const AppError = require('../utils/AppError');
const { getNode } = require('../nodes/registry');

/**
 * Validates workflow graph structure:
 * - Must contain at least 1 node and exactly 1 trigger node
 * - No orphan/broken connections (missing source or target node)
 * - No cycles (DAG check)
 * Returns { triggerNode, orderedNodes, incomingMap, outgoingMap }
 */
function validateGraph(nodes = [], connections = []) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    throw new AppError(400, 'INVALID_GRAPH', 'Workflow must contain at least one node');
  }

  const nodeMap = new Map();
  const triggerNodes = [];

  for (const node of nodes) {
    if (nodeMap.has(node.id)) {
      throw new AppError(400, 'INVALID_GRAPH', `Duplicate node id: ${node.id}`);
    }
    nodeMap.set(node.id, node);

    const plugin = getNode(node.type);
    if (plugin && plugin.category === 'triggers') {
      triggerNodes.push(node);
    }
  }

  if (triggerNodes.length === 0) {
    throw new AppError(400, 'INVALID_GRAPH', 'Workflow must have one trigger node');
  }
  if (triggerNodes.length > 1) {
    throw new AppError(400, 'INVALID_GRAPH', 'Workflow can only have one trigger node');
  }

  const incomingMap = new Map();
  const outgoingMap = new Map();
  const inDegree = new Map();

  for (const node of nodes) {
    incomingMap.set(node.id, []);
    outgoingMap.set(node.id, []);
    inDegree.set(node.id, 0);
  }

  for (const conn of connections) {
    if (!nodeMap.has(conn.from) || !nodeMap.has(conn.to)) {
      throw new AppError(
        400,
        'ORPHAN_CONNECTION',
        `Connection references missing node (${conn.from} -> ${conn.to})`
      );
    }
    if (conn.from === conn.to) {
      throw new AppError(400, 'CYCLE_DETECTED', `Self-loop detected on node ${conn.from}`);
    }
    outgoingMap.get(conn.from).push(conn);
    incomingMap.get(conn.to).push(conn);
    inDegree.set(conn.to, inDegree.get(conn.to) + 1);
  }

  // Kahn's topological sort
  const queue = [];
  for (const [nodeId, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(nodeId);
  }

  const orderedNodes = [];
  while (queue.length > 0) {
    const currentId = queue.shift();
    orderedNodes.push(nodeMap.get(currentId));

    for (const conn of outgoingMap.get(currentId)) {
      const nextDeg = inDegree.get(conn.to) - 1;
      inDegree.set(conn.to, nextDeg);
      if (nextDeg === 0) {
        queue.push(conn.to);
      }
    }
  }

  if (orderedNodes.length !== nodes.length) {
    throw new AppError(400, 'CYCLE_DETECTED', 'Workflow graph contains a cycle');
  }

  return {
    triggerNode: triggerNodes[0],
    orderedNodes,
    nodeMap,
    incomingMap,
    outgoingMap,
  };
}

module.exports = { validateGraph };
