import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  PlayCircle,
  RotateCcw,
  Ban,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { getSocket } from '../services/socket';
import { useToastStore } from '../store/toastStore';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

const STATUS_STYLES = {
  queued: 'bg-elevated text-content-secondary',
  running: 'bg-info/15 text-info',
  success: 'bg-success/15 text-success',
  failed: 'bg-error/15 text-error',
  cancelled: 'bg-warning/15 text-warning',
};

export function ExecutionsPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [triggerFilter, setTriggerFilter] = useState('');
  const [page, setPage] = useState(1);

  const addToast = useToastStore((s) => s.addToast);

  const fetchExecutions = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (statusFilter) params.status = statusFilter;
      if (triggerFilter) params.triggeredBy = triggerFilter;
      const res = await api.get('/executions', { params });
      setItems(res.data.items || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      addToast({ type: 'error', title: 'Load failed', message: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, triggerFilter, addToast]);

  useEffect(() => {
    fetchExecutions();
  }, [fetchExecutions]);

  // Live refresh via Socket.IO
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleUpdate = () => fetchExecutions();
    socket.on('execution:started', handleUpdate);
    socket.on('execution:finished', handleUpdate);

    return () => {
      socket.off('execution:started', handleUpdate);
      socket.off('execution:finished', handleUpdate);
    };
  }, [fetchExecutions]);

  async function handleRetry(execId) {
    try {
      await api.post(`/executions/${execId}/retry`);
      addToast({ type: 'success', title: 'Execution queued', message: 'Retrying workflow run' });
      fetchExecutions();
    } catch (err) {
      addToast({ type: 'error', title: 'Retry failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleCancel(execId) {
    try {
      await api.post(`/executions/${execId}/cancel`);
      addToast({ type: 'info', title: 'Execution cancelled' });
      fetchExecutions();
    } catch (err) {
      addToast({ type: 'error', title: 'Cancel failed', message: getApiErrorMessage(err) });
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-content-primary">Executions</h2>
          <p className="text-sm text-content-secondary">
            Live and historical workflow execution logs ({pagination.total} total)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-content-primary"
          >
            <option value="">All statuses</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="success">Success</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            aria-label="Filter by trigger"
            value={triggerFilter}
            onChange={(e) => {
              setPage(1);
              setTriggerFilter(e.target.value);
            }}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-content-primary"
          >
            <option value="">All triggers</option>
            <option value="manual">Manual</option>
            <option value="webhook">Webhook</option>
            <option value="schedule">Schedule</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={PlayCircle}
          title="No executions yet"
          description="Run a workflow manually, via webhook, or on a schedule to see execution logs here."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-panel border border-border bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-elevated/50 text-content-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Workflow</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Trigger</th>
                  <th className="px-4 py-3 font-medium">Duration</th>
                  <th className="px-4 py-3 font-medium">Started</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((ex) => {
                  const durationMs =
                    ex.startedAt && ex.finishedAt
                      ? new Date(ex.finishedAt) - new Date(ex.startedAt)
                      : null;

                  return (
                    <tr key={ex._id} className="hover:bg-elevated/30">
                      <td className="px-4 py-3 font-medium text-content-primary">
                        <Link to={`/executions/${ex._id}`} className="hover:text-primary">
                          {ex.workflowId?.name || 'Deleted Workflow'}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                            STATUS_STYLES[ex.status] || STATUS_STYLES.queued
                          }`}
                        >
                          {ex.status === 'success' && <CheckCircle2 className="h-3 w-3" />}
                          {ex.status === 'failed' && <AlertCircle className="h-3 w-3" />}
                          {ex.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
                          {ex.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 capitalize text-content-secondary">
                        {ex.triggeredBy}
                      </td>
                      <td className="px-4 py-3 font-mono text-content-secondary">
                        {durationMs !== null ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-content-muted" />
                            {durationMs}ms
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-content-muted">
                        {new Date(ex.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {['failed', 'cancelled'].includes(ex.status) && (
                            <button
                              type="button"
                              onClick={() => handleRetry(ex._id)}
                              title="Retry execution"
                              className="rounded p-1.5 text-content-muted hover:bg-elevated hover:text-primary"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {['queued', 'running'].includes(ex.status) && (
                            <button
                              type="button"
                              onClick={() => handleCancel(ex._id)}
                              title="Cancel execution"
                              className="rounded p-1.5 text-content-muted hover:bg-error/10 hover:text-error"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <Link
                            to={`/executions/${ex._id}`}
                            title="Inspect execution"
                            className="rounded p-1.5 text-content-muted hover:bg-elevated hover:text-content-primary"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-content-muted">
                Page {pagination.page} of {pagination.totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs disabled:opacity-50"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
