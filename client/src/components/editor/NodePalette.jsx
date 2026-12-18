import { useState } from 'react';
import { Search, Zap, GitBranch, Database, Globe, Sparkles, StickyNote, Plus } from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';

const CATEGORY_META = {
  triggers: { label: 'Triggers', color: '#F59E0B', icon: Zap },
  logic: { label: 'Logic', color: '#8B5CF6', icon: GitBranch },
  data: { label: 'Data', color: '#06B6D4', icon: Database },
  actions: { label: 'Actions', color: '#3B82F6', icon: Globe },
  ai: { label: 'AI', color: '#D946EF', icon: Sparkles },
  notes: { label: 'Notes', color: '#64748B', icon: StickyNote },
};

const CATEGORY_ORDER = ['triggers', 'logic', 'data', 'actions', 'ai', 'notes'];

export function NodePalette() {
  const [search, setSearch] = useState('');
  const nodeDefinitions = useEditorStore((s) => s.nodeDefinitions);
  const addNode = useEditorStore((s) => s.addNode);

  const filtered = nodeDefinitions.filter((n) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      n.label.toLowerCase().includes(q) ||
      n.type.toLowerCase().includes(q) ||
      (n.description || '').toLowerCase().includes(q)
    );
  });

  const grouped = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    meta: CATEGORY_META[cat],
    items: filtered.filter((n) => n.category === cat),
  })).filter((g) => g.items.length > 0);

  function handleDragStart(e, def) {
    e.dataTransfer.setData('application/flowai-node', JSON.stringify(def));
    e.dataTransfer.effectAllowed = 'move';
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-surface">
      <div className="border-b border-border p-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-content-muted mb-2">
          Nodes
        </p>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search nodes..."
            className="w-full rounded-lg border border-border bg-elevated pl-8 pr-2.5 py-1.5 text-xs text-content-primary placeholder:text-content-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {grouped.length === 0 ? (
          <p className="text-xs text-content-muted text-center py-6">No matching nodes</p>
        ) : (
          grouped.map(({ category, meta, items }) => {
            const CatIcon = meta.icon;
            return (
              <div key={category}>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-content-secondary">
                  <CatIcon className="h-3.5 w-3.5" style={{ color: meta.color }} />
                  <span>{meta.label}</span>
                </div>
                <div className="space-y-1.5">
                  {items.map((def) => (
                    <div
                      key={def.type}
                      draggable
                      onDragStart={(e) => handleDragStart(e, def)}
                      onClick={() => addNode(def)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          addNode(def);
                        }
                      }}
                      className="group flex cursor-grab items-center justify-between rounded-lg border border-border bg-elevated/50 px-2.5 py-2 transition-colors hover:border-primary/60 hover:bg-elevated active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-xs font-medium text-content-primary">
                          {def.label}
                        </p>
                        <p className="truncate text-[10px] text-content-muted">
                          {def.description}
                        </p>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-content-muted opacity-0 group-hover:opacity-100" />
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
