import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Upload,
  Download,
  Copy,
  Trash2,
  Workflow as WorkflowIcon,
  Power,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
  Sparkles,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToastStore } from '../store/toastStore';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

export function WorkflowsPage() {
  const [workflows, setWorkflows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTags, setNewTags] = useState('');
  const [creating, setCreating] = useState(false);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);

  const fileInputRef = useRef(null);
  const addToast = useToastStore((s) => s.addToast);
  const navigate = useNavigate();

  const fetchWorkflows = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 12 };
      if (search.trim()) params.q = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (activeFilter) params.isActive = activeFilter;

      const res = await api.get('/workflows', { params });
      setWorkflows(res.data.items || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load workflows'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, activeFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchWorkflows, 200);
    return () => clearTimeout(timer);
  }, [fetchWorkflows]);

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    try {
      const tags = newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await api.post('/workflows', {
        name: newName.trim(),
        description: newDesc.trim(),
        tags,
      });
      addToast({ type: 'success', title: 'Workflow created', message: res.data.workflow.name });
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      setNewTags('');
      navigate(`/workflows/${res.data.workflow._id}`);
    } catch (err) {
      addToast({ type: 'error', title: 'Create failed', message: getApiErrorMessage(err) });
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(wf) {
    try {
      const res = await api.patch(`/workflows/${wf._id}/active`, { isActive: !wf.isActive });
      setWorkflows((prev) => prev.map((item) => (item._id === wf._id ? res.data.workflow : item)));
      addToast({
        type: 'success',
        title: res.data.workflow.isActive ? 'Workflow activated' : 'Workflow paused',
        message: wf.name,
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Action failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleDuplicate(wf) {
    try {
      await api.post(`/workflows/${wf._id}/duplicate`);
      addToast({ type: 'success', title: 'Workflow duplicated', message: `${wf.name} (Copy)` });
      fetchWorkflows();
    } catch (err) {
      addToast({ type: 'error', title: 'Duplicate failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleExport(wf) {
    try {
      const res = await api.get(`/workflows/${wf._id}/export`);
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${wf.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.flowai.json`;
      a.click();
      URL.revokeObjectURL(url);
      addToast({ type: 'success', title: 'Exported JSON', message: wf.name });
    } catch (err) {
      addToast({ type: 'error', title: 'Export failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.post('/workflows/import', parsed);
      addToast({
        type: 'success',
        title: 'Workflow imported',
        message: res.data.workflow.name,
      });
      fetchWorkflows();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Import failed',
        message: getApiErrorMessage(err, 'Invalid workflow JSON file'),
      });
    } finally {
      e.target.value = '';
    }
  }

  async function handleGenerateAi(e) {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await api.post('/workflows/generate', {
        prompt: aiPrompt.trim(),
        createDraft: true,
      });
      addToast({
        type: 'success',
        title: 'AI Workflow Generated',
        message: 'Validated and loaded onto the canvas for review.',
      });
      setAiOpen(false);
      setAiPrompt('');
      navigate(`/workflows/${res.data.workflow._id}`);
    } catch (err) {
      addToast({ type: 'error', title: 'Generation failed', message: getApiErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(wf) {
    try {
      await api.delete(`/workflows/${wf._id}`);
      addToast({ type: 'info', title: 'Workflow deleted', message: wf.name });
      fetchWorkflows();
    } catch (err) {
      addToast({ type: 'error', title: 'Delete failed', message: getApiErrorMessage(err) });
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-content-primary">Workflows</h2>
          <p className="text-sm text-content-secondary">
            Design, activate, and manage your automation pipelines ({pagination.total} total)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-node-ai/50 bg-node-ai/10 px-3.5 py-2 text-xs font-medium text-node-ai hover:bg-node-ai/20 focus:outline-none focus:ring-2 focus:ring-node-ai"
          >
            <Sparkles className="h-4 w-4" />
            Generate with AI
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-content-primary hover:bg-elevated focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <Upload className="h-4 w-4" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <Plus className="h-4 w-4" />
            New Workflow
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-panel border border-border bg-surface p-3.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search workflows by name, description, or tag..."
            className="w-full rounded-lg border border-border bg-elevated pl-9 pr-3 py-2 text-xs text-content-primary placeholder:text-content-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="rounded-lg border border-border bg-elevated px-3 py-2 text-xs text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
        </select>

        <select
          aria-label="Filter by active state"
          value={activeFilter}
          onChange={(e) => {
            setPage(1);
            setActiveFilter(e.target.value);
          }}
          className="rounded-lg border border-border bg-elevated px-3 py-2 text-xs text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
        >
          <option value="">All states</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-panel border border-error/40 bg-error/10 p-6 text-center">
          <p className="text-sm font-medium text-error">{error}</p>
          <button
            type="button"
            onClick={fetchWorkflows}
            className="mt-3 rounded-lg bg-surface px-3.5 py-1.5 text-xs font-medium text-content-primary border border-border hover:bg-elevated"
          >
            Retry
          </button>
        </div>
      ) : workflows.length === 0 ? (
        <EmptyState
          icon={WorkflowIcon}
          title="No workflows found"
          description="Create your first automation workflow or import an existing JSON definition."
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              Create Workflow
            </button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workflows.map((wf) => (
              <div
                key={wf._id}
                className="flex flex-col justify-between rounded-panel border border-border bg-surface p-5 transition-colors duration-150 hover:border-primary/50"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/workflows/${wf._id}`}
                      className="text-sm font-semibold text-content-primary hover:text-primary line-clamp-1"
                    >
                      {wf.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(wf)}
                      title={wf.isActive ? 'Deactivate workflow' : 'Activate workflow'}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        wf.isActive
                          ? 'bg-success/15 text-success'
                          : 'bg-elevated text-content-muted hover:text-content-primary'
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      {wf.isActive ? 'Active' : 'Paused'}
                    </button>
                  </div>

                  <p className="mt-1.5 text-xs text-content-secondary line-clamp-2 min-h-[2rem]">
                    {wf.description || 'No description provided'}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-medium capitalize ${
                        wf.status === 'published'
                          ? 'bg-info/15 text-info'
                          : 'bg-elevated text-content-secondary'
                      }`}
                    >
                      {wf.status}
                    </span>
                    <span className="rounded bg-elevated px-2 py-0.5 font-mono text-[11px] text-content-muted">
                      v{wf.version}
                    </span>
                    <span className="rounded bg-elevated px-2 py-0.5 font-mono text-[11px] text-content-muted">
                      {wf.nodes?.length || 0} nodes
                    </span>
                    {(wf.tags || []).slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-primary-soft px-2 py-0.5 text-[11px] text-primary"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                  <Link
                    to={`/workflows/${wf._id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-hover"
                  >
                    Open Editor
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDuplicate(wf)}
                      title="Duplicate workflow"
                      aria-label="Duplicate workflow"
                      className="rounded p-1.5 text-content-muted hover:bg-elevated hover:text-content-primary"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport(wf)}
                      title="Export JSON"
                      aria-label="Export JSON"
                      className="rounded p-1.5 text-content-muted hover:bg-elevated hover:text-content-primary"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(wf)}
                      title="Delete workflow"
                      aria-label="Delete workflow"
                      className="rounded p-1.5 text-content-muted hover:bg-error/10 hover:text-error"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border pt-4">
              <p className="text-xs text-content-muted">
                Page {pagination.page} of {pagination.totalPages}
              </p>
              <div className="flex items-center gap-2">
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

      {/* Create Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-panel border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-content-primary">New Workflow</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded p-1 text-content-muted hover:text-content-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-content-secondary mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Webhook AI Triage"
                  className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2 text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-content-secondary mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Optional summary of what this workflow automates"
                  className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2 text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-content-secondary mb-1.5">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="ai, webhook, alerts"
                  className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2 text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-border bg-elevated px-4 py-2 text-xs font-medium text-content-secondary hover:text-content-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create Workflow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Generate Modal */}
      {aiOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-panel border border-border bg-surface p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-node-ai" />
                <h3 className="text-base font-semibold text-content-primary">
                  Generate Workflow from Prompt
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAiOpen(false)}
                className="rounded p-1 text-content-muted hover:text-content-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-content-secondary mb-4">
              Describe your automation in plain English. FlowAI generates the workflow JSON,
              validates every node and connection against the registry, and loads it onto the canvas.
            </p>
            <form onSubmit={handleGenerateAi} className="space-y-4">
              <textarea
                rows={4}
                required
                minLength={5}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. When a webhook arrives, summarize the message with AI and send it to Telegram."
                className="w-full rounded-lg border border-border bg-elevated px-3.5 py-2.5 text-sm text-content-primary placeholder:text-content-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  className="rounded-lg border border-border bg-elevated px-4 py-2 text-xs font-medium text-content-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generating}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {generating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Generate &amp; Open Canvas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
