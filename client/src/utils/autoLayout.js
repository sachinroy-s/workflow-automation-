/**
 * Computes clean left-to-right layered positions for a DAG of React Flow nodes.
 */
export function computeAutoLayout(nodes, edges) {
  if (!nodes || nodes.length === 0) return nodes;

  const adj = new Map();
  const inDegree = new Map();
  nodes.forEach((n) => {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  });

  edges.forEach((e) => {
    if (adj.has(e.source) && inDegree.has(e.target)) {
      adj.get(e.source).push(e.target);
      inDegree.set(e.target, inDegree.get(e.target) + 1);
    }
  });

  const depth = new Map();
  const queue = [];
  inDegree.forEach((deg, id) => {
    if (deg === 0) {
      queue.push(id);
      depth.set(id, 0);
    }
  });

  while (queue.length > 0) {
    const curr = queue.shift();
    const currDepth = depth.get(curr) || 0;
    for (const next of adj.get(curr) || []) {
      depth.set(next, Math.max(depth.get(next) || 0, currDepth + 1));
      inDegree.set(next, inDegree.get(next) - 1);
      if (inDegree.get(next) === 0) {
        queue.push(next);
      }
    }
  }

  // Group by layer
  const layers = new Map();
  nodes.forEach((n) => {
    const d = depth.get(n.id) ?? 0;
    if (!layers.has(d)) layers.set(d, []);
    layers.get(d).push(n.id);
  });

  const X_GAP = 300;
  const Y_GAP = 140;
  const posMap = new Map();

  layers.forEach((ids, layerIdx) => {
    const startY = 80;
    ids.forEach((id, rowIdx) => {
      posMap.set(id, {
        x: 80 + layerIdx * X_GAP,
        y: startY + rowIdx * Y_GAP,
      });
    });
  });

  return nodes.map((n) => ({
    ...n,
    position: posMap.get(n.id) || n.position,
  }));
}
