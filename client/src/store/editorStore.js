import { create } from 'zustand';
import { addEdge } from '@xyflow/react';
import api from '../services/api';
import { computeAutoLayout } from '../utils/autoLayout';

const MAX_HISTORY = 40;

function toFlowNodes(wfNodes = [], nodeDefinitions = []) {
  const defMap = new Map(nodeDefinitions.map((d) => [d.type, d]));
  return wfNodes.map((n) => {
    const def = defMap.get(n.type);
    return {
      id: n.id,
      type: 'flowNode',
      position: n.position || { x: 100, y: 100 },
      data: {
        nodeType: n.type,
        name: n.name,
        label: def?.label || n.type,
        category: def?.category || 'actions',
        ports: def?.ports || { inputs: ['main'], outputs: ['main'] },
        params: n.params || {},
      },
    };
  });
}

function toFlowEdges(wfConnections = []) {
  return wfConnections.map((c, idx) => ({
    id: c.id || `e-${c.from}-${c.fromPort || 'main'}-${c.to}-${idx}`,
    source: c.from,
    sourceHandle: c.fromPort || 'main',
    target: c.to,
    targetHandle: c.toPort || 'main',
    type: 'smoothstep',
    animated: false,
  }));
}

function fromFlowGraph(nodes, edges) {
  return {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.data.nodeType,
      name: n.data.name,
      position: n.position,
      params: n.data.params || {},
    })),
    connections: edges.map((e) => ({
      id: e.id,
      from: e.source,
      fromPort: e.sourceHandle || 'main',
      to: e.target,
      toPort: e.targetHandle || 'main',
    })),
  };
}

export const useEditorStore = create((set, get) => ({
  workflow: null,
  nodeDefinitions: [],
  nodes: [],
  edges: [],
  selectedNodeId: null,
  isDirty: false,
  isSaving: false,
  isRunning: false,
  lastExecution: null,
  nodeRunStatus: {}, // { [nodeId]: { status, itemCount, durationMs, error, output } }
  historyPast: [],
  historyFuture: [],
  clipboard: null,

  pushHistory: () => {
    const { nodes, edges, historyPast } = get();
    const snapshot = {
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    set({
      historyPast: [...historyPast.slice(-(MAX_HISTORY - 1)), snapshot],
      historyFuture: [],
    });
  },

  undo: () => {
    const { historyPast, historyFuture, nodes, edges } = get();
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    const current = {
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    set({
      nodes: previous.nodes,
      edges: previous.edges,
      historyPast: historyPast.slice(0, -1),
      historyFuture: [current, ...historyFuture.slice(0, MAX_HISTORY - 1)],
      isDirty: true,
    });
  },

  redo: () => {
    const { historyPast, historyFuture, nodes, edges } = get();
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    const current = {
      nodes: JSON.parse(JSON.stringify(nodes)),
      edges: JSON.parse(JSON.stringify(edges)),
    };
    set({
      nodes: next.nodes,
      edges: next.edges,
      historyPast: [...historyPast, current],
      historyFuture: historyFuture.slice(1),
      isDirty: true,
    });
  },

  loadEditor: async (workflowId) => {
    const [nodesRes, wfRes] = await Promise.all([
      api.get('/nodes'),
      api.get(`/workflows/${workflowId}`),
    ]);
    const defs = nodesRes.data.nodes || [];
    const wf = wfRes.data.workflow;

    set({
      workflow: wf,
      nodeDefinitions: defs,
      nodes: toFlowNodes(wf.nodes, defs),
      edges: toFlowEdges(wf.connections),
      selectedNodeId: null,
      isDirty: false,
      lastExecution: null,
      nodeRunStatus: {},
      historyPast: [],
      historyFuture: [],
    });
  },

  onNodesChange: (changes) => {
    const changeList = [...changes];
    const hasRemove = changeList.some((c) => c.type === 'remove');
    if (hasRemove) get().pushHistory();

    set((state) => ({
      nodes: changes.applyTo(state.nodes),
      isDirty: state.isDirty || changeList.some((c) => c.type !== 'select'),
    }));
  },

  onEdgesChange: (changes) => {
    const changeList = [...changes];
    if (changeList.some((c) => c.type === 'remove')) get().pushHistory();
    set((state) => ({
      edges: changes.applyTo(state.edges),
      isDirty: state.isDirty || changeList.some((c) => c.type !== 'select'),
    }));
  },

  onConnect: (connection) => {
    get().pushHistory();
    set((state) => ({
      edges: addEdge(
        {
          ...connection,
          type: 'smoothstep',
        },
        state.edges
      ),
      isDirty: true,
    }));
  },

  selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

  addNode: (definition, position = { x: 200, y: 150 }) => {
    get().pushHistory();
    const { nodes } = get();
    const count = nodes.filter((n) => n.data.nodeType === definition.type).length + 1;
    const defaultParams = {};
    (definition.paramsSchema || []).forEach((field) => {
      if (field.default !== undefined) {
        defaultParams[field.name] = field.default;
      }
    });

    const newNode = {
      id: `node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'flowNode',
      position,
      data: {
        nodeType: definition.type,
        name: count > 1 ? `${definition.label} ${count}` : definition.label,
        label: definition.label,
        category: definition.category,
        ports: definition.ports || { inputs: ['main'], outputs: ['main'] },
        params: defaultParams,
      },
    };

    set({
      nodes: [...nodes, newNode],
      selectedNodeId: newNode.id,
      isDirty: true,
    });
  },

  updateNodeData: (nodeId, updater) => {
    set((state) => ({
      nodes: state.nodes.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, ...updater(n.data) } } : n
      ),
      isDirty: true,
    }));
  },

  copySelected: () => {
    const { nodes, edges } = get();
    const selectedNodes = nodes.filter((n) => n.selected);
    if (selectedNodes.length === 0) return;
    const selectedIds = new Set(selectedNodes.map((n) => n.id));
    const selectedEdges = edges.filter(
      (e) => selectedIds.has(e.source) && selectedIds.has(e.target)
    );
    set({
      clipboard: {
        nodes: JSON.parse(JSON.stringify(selectedNodes)),
        edges: JSON.parse(JSON.stringify(selectedEdges)),
      },
    });
  },

  pasteClipboard: () => {
    const { clipboard, nodes, edges } = get();
    if (!clipboard || clipboard.nodes.length === 0) return;
    get().pushHistory();

    const idMap = new Map();
    const pastedNodes = clipboard.nodes.map((n) => {
      const newId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      idMap.set(n.id, newId);
      return {
        ...n,
        id: newId,
        selected: true,
        position: { x: n.position.x + 40, y: n.position.y + 40 },
        data: { ...n.data, name: `${n.data.name} Copy` },
      };
    });

    const pastedEdges = clipboard.edges.map((e, i) => ({
      ...e,
      id: `e_paste_${Date.now()}_${i}`,
      source: idMap.get(e.source),
      target: idMap.get(e.target),
    }));

    set({
      nodes: [...nodes.map((n) => ({ ...n, selected: false })), ...pastedNodes],
      edges: [...edges, ...pastedEdges],
      selectedNodeId: pastedNodes[0]?.id || null,
      isDirty: true,
    });
  },

  deleteSelected: () => {
    const { nodes, edges, selectedNodeId } = get();
    const selectedIds = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
    if (selectedNodeId) selectedIds.add(selectedNodeId);
    if (selectedIds.size === 0) return;

    get().pushHistory();
    set({
      nodes: nodes.filter((n) => !selectedIds.has(n.id)),
      edges: edges.filter((e) => !selectedIds.has(e.source) && !selectedIds.has(e.target)),
      selectedNodeId: null,
      isDirty: true,
    });
  },

  autoLayout: () => {
    get().pushHistory();
    const { nodes, edges } = get();
    set({
      nodes: computeAutoLayout(nodes, edges),
      isDirty: true,
    });
  },

  saveWorkflow: async () => {
    const { workflow, nodes, edges } = get();
    if (!workflow) return null;
    set({ isSaving: true });
    try {
      const payload = fromFlowGraph(nodes, edges);
      const res = await api.patch(`/workflows/${workflow._id}`, {
        name: workflow.name,
        nodes: payload.nodes,
        connections: payload.connections,
      });
      set({ workflow: res.data.workflow, isDirty: false });
      return res.data.workflow;
    } finally {
      set({ isSaving: false });
    }
  },

  setWorkflowMeta: (partial) => {
    set((state) => ({
      workflow: state.workflow ? { ...state.workflow, ...partial } : null,
      isDirty: true,
    }));
  },

  replaceWorkflowState: (updatedWorkflow) => {
    set({ workflow: updatedWorkflow });
  },

  setExecutionResult: (execution) => {
    const statusMap = {};
    (execution?.nodeResults || []).forEach((nr) => {
      const outputItems = Array.isArray(nr.output)
        ? nr.output
        : nr.output && typeof nr.output === 'object'
        ? Object.values(nr.output).flat()
        : [];
      statusMap[nr.nodeId] = {
        status: nr.status,
        itemCount: outputItems.length,
        durationMs: nr.durationMs,
        error: nr.error,
        output: nr.output,
      };
    });
    set({ lastExecution: execution, nodeRunStatus: statusMap });
  },

  updateNodeRunStatus: (nodeId, partial) => {
    set((state) => ({
      nodeRunStatus: {
        ...state.nodeRunStatus,
        [nodeId]: { ...(state.nodeRunStatus[nodeId] || {}), ...partial },
      },
    }));
  },

  setRunning: (isRunning) => set({ isRunning }),
}));
