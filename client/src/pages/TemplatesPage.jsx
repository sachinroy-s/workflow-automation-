import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutTemplate, Search, ArrowRight, Loader2 } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToastStore } from '../store/toastStore';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

export function TemplatesPage() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [usingId, setUsingId] = useState(null);

  const navigate = useNavigate();
  const addToast = useToastStore((s) => s.addToast);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search.trim()) params.q = search.trim();
      if (category) params.category = category;
      const res = await api.get('/templates', { params });
      setTemplates(res.data.items || []);
    } catch (err) {
      addToast({ type: 'error', title: 'Load failed', message: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [search, category, addToast]);

  useEffect(() => {
    const t = setTimeout(fetchTemplates, 150);
    return () => clearTimeout(t);
  }, [fetchTemplates]);

  async function handleUseTemplate(tpl) {
    setUsingId(tpl._id);
    try {
      const res = await api.post(`/templates/${tpl._id}/use`);
      addToast({ type: 'success', title: 'Template cloned', message: tpl.name });
      navigate(`/workflows/${res.data.workflow._id}`);
    } catch (err) {
      addToast({ type: 'error', title: 'Failed to clone template', message: getApiErrorMessage(err) });
    } finally {
      setUsingId(null);
    }
  }

  const categories = [...new Set(templates.map((t) => t.category))];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-content-primary">Templates</h2>
        <p className="text-sm text-content-secondary">
          Start immediately with pre-built AI and automation blueprints.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-panel border border-border bg-surface p-3.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="w-full rounded-lg border border-border bg-elevated pl-9 pr-3 py-2 text-xs text-content-primary"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-border bg-elevated px-3 py-2 text-xs text-content-primary"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <EmptyState
          icon={LayoutTemplate}
          title="No matching templates"
          description="Try clearing your search or category filter."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <div
              key={tpl._id}
              className="flex flex-col justify-between rounded-panel border border-border bg-surface p-5 hover:border-primary/50 transition-colors"
            >
              <div>
                <span className="inline-block rounded bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                  {tpl.category}
                </span>
                <h3 className="mt-2.5 text-sm font-semibold text-content-primary">{tpl.name}</h3>
                <p className="mt-1 text-xs text-content-secondary line-clamp-3">
                  {tpl.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <span className="font-mono text-[11px] text-content-muted">
                  {tpl.workflowJson?.nodes?.length || 0} nodes
                </span>
                <button
                  type="button"
                  onClick={() => handleUseTemplate(tpl)}
                  disabled={usingId === tpl._id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {usingId === tpl._id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowRight className="h-3.5 w-3.5" />
                  )}
                  Use Template
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
