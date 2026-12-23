import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ArrowLeft,
  Save,
  Play,
  Undo2,
  Redo2,
  Copy,
  ClipboardPaste,
  LayoutGrid,
  Loader2,
  History,
  Download,
  X,
  RotateCcw,
  Power,
  Globe,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useToastStore } from '../store/toastStore';
import { useThemeStore } from '../store/themeStore';
import api, { getApiErrorMessage } from '../services/api';
import { getSocket } from '../services/socket';
import { FlowNode } from '../components/editor/FlowNode';
import { NodePalette } from '../components/editor/NodePalette';
import { DynamicSettingsPanel } from '../components/editor/DynamicSettingsPanel';
import { ExecutionLogsPanel } from '../components/editor/ExecutionLogsPanel';
import { Skeleton } from '../components/ui/Skeleton';

const nodeTypes = { flowNode: FlowNode };

function EditorCanvas() {
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rfInstance, setRfInstance] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const wrapperRef = useRef(null);

  const theme = useThemeStore((s) => s.theme);
  const addToast = useToastStore((s) => s.addToast);

  const {
    workflow,
    nodes,
    edges,
    isDirty,
    isSaving,
    isRunning,
    historyPast,
    historyFuture,
    clipboard,
    loadEditor,
    onNodesChange,
    onEdgesChange,
    onConnect,
    selectNode,
    addNode,
    saveWorkflow,
    setWorkflowMeta,
    replaceWorkflowState,
    undo,
    redo,
    copySelected,
    pasteClipboard,
    autoLayout,
    setRunning,
    setExecutionResult,
    updateNodeRunStatus,
  } = useEditorStore();

  useEffect(() => {
    setLoading(true);
    setError('');
    loadEditor(id)
      .catch((err) => setError(getApiErrorMessage(err, 'Failed to load workflow')))
      .finally(() => setLoading(false));
  }, [id, loadEditor]);

  // Live Socket.IO node updates for this workflow
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !id) return undefined;

    socket.emit('join:workflow', id);

    const onNodeEvent = (evt) => {
      if (!evt?.nodeId) return;
      updateNodeRunStatus(evt.nodeId, {
        status: evt.status,
        itemCount: evt.itemCount,
        durationMs: evt.durationMs,
        error: evt.error,
      });
    };

    const onExecFinished = async (evt) => {
      if (evt?.executionId) {
        try {
          const res = await api.get(`/executions/${evt.executionId}`);
          setExecutionResult(res.data.execution);
        } catch {
          // ignore
        }
      }
      setRunning(false);
    };

    socket.on('node:started', onNodeEvent);
    socket.on('node:finished', onNodeEvent);
    socket.on('node:failed', onNodeEvent);
    socket.on('execution:finished', onExecFinished);

    return () => {
      socket.emit('leave:workflow', id);
      socket.off('node:started', onNodeEvent);
      socket.off('node:finished', onNodeEvent);
      socket.off('node:failed', onNodeEvent);
      socket.off('execution:finished', onExecFinished);
    };
  }, [id, updateNodeRunStatus, setExecutionResult, setRunning]);

  // Unsaved changes browser warning
  useEffect(() => {
    function handleBeforeUnload(e) {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleSave = useCallback(async () => {
    try {
      await saveWorkflow();
      addToast({ type: 'success', title: 'Workflow saved' });
    } catch (err) {
      addToast({ type: 'error', title: 'Save failed', message: getApiErrorMessage(err) });
    }
  }, [saveWorkflow, addToast]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e) {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelected();
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboard();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, undo, redo, copySelected, pasteClipboard]);

  async function handleRun() {
    if (isRunning) return;
    setRunning(true);
    try {
      if (isDirty) {
        await saveWorkflow();
      }
      const execRes = await api.post(`/workflows/${id}/execute`, {});
      const execId = execRes.data.execution._id;

      // Poll execution status until terminal state (replaced by Socket.IO in Phase 9)
      for (let attempt = 0; attempt < 30; attempt++) {
        await new Promise((r) => setTimeout(r, 400));
        const statusRes = await api.get(`/executions/${execId}`);
        const execution = statusRes.data.execution;
        setExecutionResult(execution);

        if (['success', 'failed', 'cancelled'].includes(execution.status)) {
          addToast({
            type: execution.status === 'success' ? 'success' : 'error',
            title: `Execution ${execution.status}`,
            message: execution.error || `${execution.nodeResults?.length || 0} nodes processed`,
          });
          break;
        }
      }
    } catch (err) {
      addToast({ type: 'error', title: 'Run failed', message: getApiErrorMessage(err) });
    } finally {
      setRunning(false);
    }
  }

  async function openHistory() {
    setHistoryOpen(true);
    setLoadingVersions(true);
    try {
      const res = await api.get(`/workflows/${id}/versions`);
      setVersions(res.data.versions || []);
    } catch (err) {
      addToast({ type: 'error', title: 'Failed to load versions', message: getApiErrorMessage(err) });
    } finally {
      setLoadingVersions(false);
    }
  }

  async function handleRestoreVersion(versionNum) {
    try {
      await api.post(`/workflows/${id}/versions/${versionNum}/restore`);
      await loadEditor(id);
      setHistoryOpen(false);
      addToast({ type: 'success', title: `Restored version v${versionNum}` });
    } catch (err) {
      addToast({ type: 'error', title: 'Restore failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleToggleStatus() {
    if (!workflow) return;
    const nextStatus = workflow.status === 'published' ? 'draft' : 'published';
    try {
      const res = await api.patch(`/workflows/${id}/status`, { status: nextStatus });
      replaceWorkflowState(res.data.workflow);
      addToast({ type: 'success', title: `Workflow ${nextStatus}` });
    } catch (err) {
      addToast({ type: 'error', title: 'Status update failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleToggleActive() {
    if (!workflow) return;
    try {
      const res = await api.patch(`/workflows/${id}/active`, { isActive: !workflow.isActive });
      replaceWorkflowState(res.data.workflow);
      addToast({
        type: 'success',
        title: res.data.workflow.isActive ? 'Workflow activated' : 'Workflow paused',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Toggle failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleExport() {
    try {
      const res = await api.get(`/workflows/${id}/export`);
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(workflow?.name || 'workflow').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.flowai.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ type: 'error', title: 'Export failed', message: getApiErrorMessage(err) });
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/flowai-node');
    if (!raw || !rfInstance || !wrapperRef.current) return;

    const def = JSON.parse(raw);
    const bounds = wrapperRef.current.getBoundingClientRect();
    const position = rfInstance.screenToFlowPosition({
      x: e.clientX - bounds.left,
      y: e.clientY - bounds.top,
    });
    addNode(def, position);
  }

  if (loading) {
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="flex-1 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="rounded-panel border border-error/40 bg-error/10 p-6 text-center">
          <p className="text-sm font-medium text-error">{error}</p>
          <Link to="/workflows" className="mt-3 inline-block text-xs text-primary hover:underline">
            Back to Workflows
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden -m-4 sm:-m-6">
      {/* Editor Toolbar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-surface px-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/workflows"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-elevated px-2.5 py-1.5 text-xs text-content-secondary hover:text-content-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Workflows
          </Link>
          <input
            type="text"
            value={workflow?.name || ''}
            onChange={(e) => setWorkflowMeta({ name: e.target.value })}
            aria-label="Workflow name"
            className="min-w-[180px] rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-content-primary hover:border-border focus:border-primary focus:bg-elevated focus:outline-none"
          />
          {isDirty && (
            <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-medium text-warning">
              Unsaved
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={historyPast.length === 0}
            title="Undo (Ctrl+Z)"
            className="rounded-lg p-1.5 text-content-secondary hover:bg-elevated disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={historyFuture.length === 0}
            title="Redo (Ctrl+Y)"
            className="rounded-lg p-1.5 text-content-secondary hover:bg-elevated disabled:opacity-40"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={copySelected}
            title="Copy selected (Ctrl+C)"
            className="rounded-lg p-1.5 text-content-secondary hover:bg-elevated"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={pasteClipboard}
            disabled={!clipboard}
            title="Paste (Ctrl+V)"
            className="rounded-lg p-1.5 text-content-secondary hover:bg-elevated disabled:opacity-40"
          >
            <ClipboardPaste className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={autoLayout}
            title="Auto-layout nodes"
            className="rounded-lg p-1.5 text-content-secondary hover:bg-elevated"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={openHistory}
            title="Version history"
            className="rounded-lg p-1.5 text-content-secondary hover:bg-elevated"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleExport}
            title="Export JSON"
            className="rounded-lg p-1.5 text-content-secondary hover:bg-elevated"
          >
            <Download className="h-4 w-4" />
          </button>

          <div className="mx-1.5 h-5 w-px bg-border" />

          <button
            type="button"
            onClick={handleToggleStatus}
            title="Toggle Draft / Published"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
              workflow?.status === 'published'
                ? 'border-info/40 bg-info/15 text-info'
                : 'border-border bg-elevated text-content-secondary hover:text-content-primary'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {workflow?.status || 'draft'}
          </button>

          <button
            type="button"
            onClick={handleToggleActive}
            title="Activate / Pause workflow"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              workflow?.isActive
                ? 'border-success/40 bg-success/15 text-success'
                : 'border-border bg-elevated text-content-secondary hover:text-content-primary'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {workflow?.isActive ? 'Active' : 'Paused'}
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-content-primary hover:bg-border disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run
          </button>
        </div>
      </div>

      {/* Main Workspace: Left Palette | Center Canvas | Right Settings */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <NodePalette />

        <div
          ref={wrapperRef}
          className="flex-1 relative bg-app"
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={setRfInstance}
            onNodeClick={(_e, node) => selectNode(node.id)}
            onPaneClick={() => selectNode(null)}
            colorMode={theme}
            fitView
            deleteKeyCode={['Backspace', 'Delete']}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1.2}
              color={theme === 'dark' ? '#263045' : '#CBD5E1'}
            />
            <Controls />
            <MiniMap
              pannable
              zoomable
              nodeColor="#6366F1"
              maskColor={theme === 'dark' ? 'rgba(11, 15, 26, 0.7)' : 'rgba(248, 250, 252, 0.7)'}
            />
          </ReactFlow>
        </div>

        <DynamicSettingsPanel />
      </div>

      {/* Bottom Execution Logs */}
      <ExecutionLogsPanel />

      {/* Version History Modal */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-panel border border-border bg-surface p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-content-primary">Version History</h3>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="rounded p-1 text-content-muted hover:text-content-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {loadingVersions ? (
              <Skeleton className="h-32 w-full" />
            ) : versions.length === 0 ? (
              <p className="text-xs text-content-muted py-6 text-center">No saved versions yet.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-border">
                {versions.map((v) => (
                  <div key={v.version} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <p className="font-medium text-content-primary">
                        v{v.version} — {v.name}
                      </p>
                      <p className="text-[11px] text-content-muted">
                        {v.nodes?.length || 0} nodes • {new Date(v.savedAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreVersion(v.version)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-elevated px-2.5 py-1 text-[11px] font-medium hover:border-primary"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function WorkflowEditorPage() {
  return (
    <ReactFlowProvider>
      <EditorCanvas />
    </ReactFlowProvider>
  );
}
