import { useState } from 'react';
import { ChevronUp, ChevronDown, Terminal, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';

export function ExecutionLogsPanel() {
  const [open, setOpen] = useState(false);
  const [activeNodeId, setActiveNodeId] = useState(null);
  const lastExecution = useEditorStore((s) => s.lastExecution);

  const nodeResults = lastExecution?.nodeResults || [];
  const selectedResult =
    nodeResults.find((r) => r.nodeId === activeNodeId) || nodeResults[0] || null;

  return (
    <div className="border-t border-border bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-full items-center justify-between px-4 text-xs font-medium text-content-secondary hover:bg-elevated/50"
      >
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-accent" />
          <span>Execution Logs</span>
          {lastExecution && (
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                lastExecution.status === 'success'
                  ? 'bg-success/15 text-success'
                  : lastExecution.status === 'failed'
                  ? 'bg-error/15 text-error'
                  : 'bg-info/15 text-info'
              }`}
            >
              {lastExecution.status}
            </span>
          )}
        </div>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
      </button>

      {open && (
        <div className="grid h-56 grid-cols-12 border-t border-border">
          <div className="col-span-4 overflow-y-auto border-r border-border p-2 space-y-1">
            {nodeResults.length === 0 ? (
              <p className="p-3 text-xs text-content-muted">
                Run the workflow to inspect per-node inputs, outputs, and timings.
              </p>
            ) : (
              nodeResults.map((nr) => (
                <button
                  key={nr.nodeId}
                  type="button"
                  onClick={() => setActiveNodeId(nr.nodeId)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    selectedResult?.nodeId === nr.nodeId
                      ? 'bg-primary-soft text-primary'
                      : 'hover:bg-elevated text-content-primary'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {nr.status === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-error" />
                    )}
                    <span className="truncate">{nr.nodeName || nr.nodeId}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-content-muted">
                    <Clock className="h-3 w-3" />
                    {nr.durationMs}ms
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="col-span-8 overflow-y-auto p-3">
            {selectedResult ? (
              <div className="space-y-2">
                {selectedResult.error && (
                  <div className="rounded border border-error/40 bg-error/10 p-2 text-xs text-error">
                    {selectedResult.error}
                  </div>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-content-muted mb-1">
                      Input
                    </p>
                    <pre className="max-h-36 overflow-auto rounded bg-app p-2 font-mono text-[10px] text-content-secondary">
                      {JSON.stringify(selectedResult.input, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-content-muted mb-1">
                      Output
                    </p>
                    <pre className="max-h-36 overflow-auto rounded bg-app p-2 font-mono text-[10px] text-content-secondary">
                      {JSON.stringify(selectedResult.output, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-content-muted">Select a node result to inspect JSON.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
