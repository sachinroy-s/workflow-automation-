import { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RotateCcw,
  Ban,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  Loader2,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { getSocket } from '../services/socket';
import { useToastStore } from '../store/toastStore';
import { Skeleton } from '../components/ui/Skeleton';

export function ExecutionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [execution, setExecution] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const addToast = useToastStore((s) => s.addToast);

  const fetchDetail = useCallback(async () => {
    try {
      const res = await api.get(`/executions/${id}`);
      setExecution(res.data.execution);
      if (!selectedNodeId && res.data.execution?.nodeResults?.length > 0) {
        setSelectedNodeId(res.data.execution.nodeResults[0].nodeId);
      }
    } catch (err) {
      addToast({ type: 'error', title: 'Load failed', message: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [id, addToast, selectedNodeId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    socket.emit('join:execution', id);
    const refresh = () => fetchDetail();
    socket.on('node:started', refresh);
    socket.on('node:finished', refresh);
    socket.on('node:failed', refresh);
    socket.on('execution:finished', refresh);

    return () => {
      socket.emit('leave:execution', id);
      socket.off('node:started', refresh);
      socket.off('node:finished', refresh);
      socket.off('node:failed', refresh);
      socket.off('execution:finished', refresh);
    };
  }, [id, fetchDetail]);

  async function handleRetry() {
    try {
      const res = await api.post(`/executions/${id}/retry`);
      addToast({ type: 'success', title: 'Retry queued' });
      navigate(`/executions/${res.data.execution._id}`);
    } catch (err) {
      addToast({ type: 'error', title: 'Retry failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleCancel() {
    try {
      await api.post(`/executions/${id}/cancel`);
      addToast({ type: 'info', title: 'Execution cancelled' });
      fetchDetail();
    } catch (err) {
      addToast({ type: 'error', title: 'Cancel failed', message: getApiErrorMessage(err) });
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!execution) {
    return (
      <div className="mx-auto max-w-3xl text-center py-12">
        <p className="text-sm text-content-secondary">Execution not found.</p>
        <Link to="/executions" className="mt-2 inline-block text-xs text-primary hover:underline">
          Back to Executions
        </Link>
      </div>
    );
  }

  const nodeResults = execution.nodeResults || [];
  const activeResult = nodeResults.find((n) => n.nodeId === selectedNodeId) || nodeResults[0] || null;
  const durationMs =
    execution.startedAt && execution.finishedAt
      ? new Date(execution.finishedAt) - new Date(execution.startedAt)
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-border bg-surface p-5">
        <div className="space-y-1">
          <Link
            to="/executions"
            className="inline-flex items-center gap-1 text-xs text-content-secondary hover:text-content-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Executions
          </Link>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-content-primary">
              {execution.workflowId?.name || 'Workflow Run'}
            </h2>
            <span className="rounded-full bg-elevated px-2.5 py-0.5 text-xs font-medium capitalize">
              {execution.status}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-content-muted">
            <span>Trigger: {execution.triggeredBy}</span>
            <span>Duration: {durationMs !== null ? `${durationMs}ms` : 'Running...'}</span>
            {execution.aiUsage?.aiCalls > 0 && (
              <span className="inline-flex items-center gap-1 text-accent">
                <Sparkles className="h-3.5 w-3.5" />
                {execution.aiUsage.totalTokens} tokens (\${execution.aiUsage.estimatedCostUsd})
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {['failed', 'cancelled'].includes(execution.status) && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-white hover:bg-primary-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Retry Run
            </button>
          )}
          {['queued', 'running'].includes(execution.status) && (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-error/40 bg-error/10 px-3.5 py-2 text-xs font-medium text-error hover:bg-error/20"
            >
              <Ban className="h-3.5 w-3.5" /> Cancel Run
            </button>
          )}
        </div>
      </div>

      {execution.error && (
        <div className="rounded-panel border border-error/40 bg-error/10 p-4 text-xs text-error">
          {execution.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Node list */}
        <div className="lg:col-span-4 space-y-2 rounded-panel border border-border bg-surface p-3">
          <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
            Node Steps ({nodeResults.length})
          </p>
          {nodeResults.length === 0 ? (
            <div className="flex items-center gap-2 p-3 text-xs text-content-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Waiting for worker...
            </div>
          ) : (
            nodeResults.map((nr) => (
              <button
                key={nr.nodeId}
                type="button"
                onClick={() => setSelectedNodeId(nr.nodeId)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition-colors ${
                  activeResult?.nodeId === nr.nodeId
                    ? 'bg-primary-soft text-primary'
                    : 'hover:bg-elevated text-content-primary'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  {nr.status === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  ) : nr.status === 'failed' ? (
                    <AlertCircle className="h-4 w-4 shrink-0 text-error" />
                  ) : (
                    <Clock className="h-4 w-4 shrink-0 text-content-muted" />
                  )}
                  <span className="truncate font-medium">{nr.nodeName || nr.nodeId}</span>
                </span>
                <span className="font-mono text-[11px] text-content-muted">{nr.durationMs}ms</span>
              </button>
            ))
          )}
        </div>

        {/* Node JSON Inspector */}
        <div className="lg:col-span-8 rounded-panel border border-border bg-surface p-4 space-y-4">
          {activeResult ? (
            <>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-content-primary">
                    {activeResult.nodeName || activeResult.nodeId}
                  </h3>
                  <p className="font-mono text-[11px] text-content-muted">{activeResult.nodeType}</p>
                </div>
                <span className="font-mono text-xs text-content-secondary">
                  {activeResult.durationMs}ms • {activeResult.status}
                </span>
              </div>

              {activeResult.error && (
                <div className="rounded-lg border border-error/40 bg-error/10 p-3 text-xs text-error">
                  {activeResult.error}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase text-content-muted">
                    Input Items
                  </p>
                  <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-app p-3 font-mono text-[11px] text-content-secondary">
                    {JSON.stringify(activeResult.input, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase text-content-muted">
                    Output Items
                  </p>
                  <pre className="max-h-80 overflow-auto rounded-lg border border-border bg-app p-3 font-mono text-[11px] text-content-secondary">
                    {JSON.stringify(activeResult.output, null, 2)}
                  </pre>
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-content-muted py-12 text-center">
              Select a node step to inspect its input and output.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
