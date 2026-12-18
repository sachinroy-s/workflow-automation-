import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Zap,
  GitBranch,
  Database,
  Globe,
  Sparkles,
  StickyNote,
  CheckCircle2,
  AlertCircle,
  Loader2,
  SkipForward,
} from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';

const CATEGORY_COLORS = {
  triggers: '#F59E0B',
  logic: '#8B5CF6',
  data: '#06B6D4',
  actions: '#3B82F6',
  ai: '#D946EF',
  notes: '#64748B',
};

const CATEGORY_ICONS = {
  triggers: Zap,
  logic: GitBranch,
  data: Database,
  actions: Globe,
  ai: Sparkles,
  notes: StickyNote,
};

export const FlowNode = memo(function FlowNode({ id, data, selected }) {
  const runInfo = useEditorStore((s) => s.nodeRunStatus[id]);
  const color = CATEGORY_COLORS[data.category] || '#3B82F6';
  const Icon = CATEGORY_ICONS[data.category] || Globe;
  const inputs = data.ports?.inputs || [];
  const outputs = data.ports?.outputs || ['main'];

  const statusBorder =
    runInfo?.status === 'success'
      ? 'border-success'
      : runInfo?.status === 'failed'
      ? 'border-error'
      : runInfo?.status === 'running'
      ? 'border-accent'
      : selected
      ? 'border-primary ring-2 ring-primary/30'
      : 'border-border';

  return (
    <div
      className={`relative min-w-[210px] max-w-[250px] rounded-card border bg-surface shadow-md transition-all duration-150 ${statusBorder}`}
    >
      {/* Category accent top bar */}
      <div
        className="h-1.5 w-full rounded-t-[9px]"
        style={{ backgroundColor: color }}
      />

      {/* Input Handles */}
      {inputs.map((port, idx) => (
        <Handle
          key={`in-${port}`}
          id={port}
          type="target"
          position={Position.Left}
          style={{
            top: `${((idx + 1) / (inputs.length + 1)) * 100}%`,
            background: '#94A3B8',
            width: 10,
            height: 10,
            border: '2px solid #111827',
          }}
        />
      ))}

      {/* Body */}
      <div className="p-3">
        <div className="flex items-start gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: `${color}22`, color }}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-content-primary">{data.name}</p>
            <p className="truncate text-[11px] text-content-muted">{data.label}</p>
          </div>
        </div>

        {/* Post-run status & item count */}
        {runInfo && (
          <div className="mt-2.5 flex items-center justify-between border-t border-border/70 pt-2 text-[11px]">
            <span className="inline-flex items-center gap-1 font-medium">
              {runInfo.status === 'success' && (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                  <span className="text-success">Success</span>
                </>
              )}
              {runInfo.status === 'failed' && (
                <>
                  <AlertCircle className="h-3.5 w-3.5 text-error" />
                  <span className="text-error">Failed</span>
                </>
              )}
              {runInfo.status === 'running' && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                  <span className="text-accent">Running</span>
                </>
              )}
              {runInfo.status === 'skipped' && (
                <>
                  <SkipForward className="h-3.5 w-3.5 text-content-muted" />
                  <span className="text-content-muted">Skipped</span>
                </>
              )}
            </span>

            <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-content-secondary">
              {runInfo.itemCount ?? 0} {runInfo.itemCount === 1 ? 'item' : 'items'}
            </span>
          </div>
        )}
      </div>

      {/* Output Handles */}
      {outputs.map((port, idx) => (
        <Handle
          key={`out-${port}`}
          id={port}
          type="source"
          position={Position.Right}
          title={port}
          style={{
            top: `${((idx + 1) / (outputs.length + 1)) * 100}%`,
            background: color,
            width: 10,
            height: 10,
            border: '2px solid #111827',
          }}
        />
      ))}
    </div>
  );
});
