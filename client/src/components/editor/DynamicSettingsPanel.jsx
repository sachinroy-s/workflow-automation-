import { useState, useEffect, useRef } from 'react';
import { Play, Trash2, Loader2, Sparkles, X, Copy, Radio } from 'lucide-react';
import { useEditorStore } from '../../store/editorStore';
import { useToastStore } from '../../store/toastStore';
import api, { getApiErrorMessage } from '../../services/api';
import { hasExpression, previewExpression } from '../../utils/expressionPreview';

export function DynamicSettingsPanel() {
  const {
    workflow,
    nodes,
    edges,
    selectedNodeId,
    nodeDefinitions,
    nodeRunStatus,
    updateNodeData,
    deleteSelected,
    selectNode,
  } = useEditorStore();
  const addToast = useToastStore((s) => s.addToast);

  const [sampleJson, setSampleJson] = useState('{"customer": "Acme", "count": 3}');
  const [testOutput, setTestOutput] = useState(null);
  const [testing, setTesting] = useState(false);

  const [webhooks, setWebhooks] = useState(null);
  const [listening, setListening] = useState(false);
  const [testEventData, setTestEventData] = useState(null);
  const pollRef = useRef(null);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const isWebhookTrigger = selectedNode?.data?.nodeType === 'webhook_trigger';

  useEffect(() => {
    if (!isWebhookTrigger || !workflow?._id) {
      setWebhooks(null);
      return undefined;
    }
    let mounted = true;
    api
      .post(`/webhooks/workflows/${workflow._id}/register`)
      .then((res) => {
        if (mounted) {
          setWebhooks(res.data.webhooks);
          if (res.data.webhooks?.test?.lastTestEvent) {
            setTestEventData(res.data.webhooks.test.lastTestEvent);
          }
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [isWebhookTrigger, workflow?._id]);

  if (!selectedNode) {
    return (
      <aside className="flex w-80 shrink-0 flex-col items-center justify-center border-l border-border bg-surface p-6 text-center">
        <p className="text-xs font-medium text-content-secondary">No node selected</p>
        <p className="mt-1 text-[11px] text-content-muted">
          Click a node on the canvas to configure its parameters and test expressions.
        </p>
      </aside>
    );
  }

  const def = nodeDefinitions.find((d) => d.type === selectedNode.data.nodeType);
  const schema = def?.paramsSchema || [];
  const params = selectedNode.data.params || {};

  // Build expression preview context from sampleJson + previous node outputs
  let parsedSample = {};
  try {
    parsedSample = JSON.parse(sampleJson || '{}');
  } catch {
    parsedSample = {};
  }

  // If an incoming node has run output, prefer its first item as currentJson preview
  const incomingEdge = edges.find((e) => e.target === selectedNode.id);
  const prevOutput = incomingEdge ? nodeRunStatus[incomingEdge.source]?.output : null;
  const prevFirstItem = Array.isArray(prevOutput) && prevOutput[0]?.json ? prevOutput[0].json : null;

  const nodeOutputsByName = {};
  nodes.forEach((n) => {
    const out = nodeRunStatus[n.id]?.output;
    if (Array.isArray(out)) nodeOutputsByName[n.data.name] = out;
  });

  const exprContext = {
    currentJson: prevFirstItem || parsedSample,
    nodeOutputsByName,
  };

  function setParam(key, value) {
    updateNodeData(selectedNode.id, (d) => ({
      params: { ...(d.params || {}), [key]: value },
    }));
  }

  function copyWebhookUrl(path) {
    const origin = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const fullUrl = `${origin}${path}`;
    navigator.clipboard.writeText(fullUrl);
    addToast({ type: 'success', title: 'Copied URL', message: fullUrl });
  }

  async function handleListenForTestEvent() {
    if (!workflow?._id) return;
    setListening(true);
    setTestEventData(null);
    if (pollRef.current) clearInterval(pollRef.current);

    try {
      await api.post(`/webhooks/workflows/${workflow._id}/listen`);
      addToast({ type: 'info', title: 'Listening', message: 'Send a request to the Test URL now.' });

      let attempts = 0;
      pollRef.current = setInterval(async () => {
        attempts += 1;
        try {
          const res = await api.post(`/webhooks/workflows/${workflow._id}/register`);
          const evt = res.data.webhooks?.test?.lastTestEvent;
          if (evt) {
            clearInterval(pollRef.current);
            setListening(false);
            setTestEventData(evt);
            addToast({ type: 'success', title: 'Test event received' });
          } else if (attempts >= 20) {
            clearInterval(pollRef.current);
            setListening(false);
          }
        } catch {
          clearInterval(pollRef.current);
          setListening(false);
        }
      }, 1500);
    } catch (err) {
      setListening(false);
      addToast({ type: 'error', title: 'Listen failed', message: getApiErrorMessage(err) });
    }
  }

  async function handleTestSingleNode() {
    setTesting(true);
    setTestOutput(null);
    try {
      const res = await api.post(`/nodes/${selectedNode.data.nodeType}/execute`, {
        params,
        items: [{ json: exprContext.currentJson }],
        nodeOutputsByName,
      });
      setTestOutput(res.data);
      addToast({
        type: 'success',
        title: 'Node test succeeded',
        message: `${selectedNode.data.name} (${res.data.durationMs}ms)`,
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Node execution failed');
      setTestOutput({ status: 'error', error: msg });
      addToast({ type: 'error', title: 'Node test failed', message: msg });
    } finally {
      setTesting(false);
    }
  }

  return (
    <aside className="flex w-80 shrink-0 flex-col border-l border-border bg-surface">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-content-primary">
            {def?.label || selectedNode.data.nodeType}
          </p>
          <p className="truncate font-mono text-[10px] text-content-muted">{selectedNode.id}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={deleteSelected}
            title="Delete node"
            className="rounded p-1.5 text-content-muted hover:bg-error/10 hover:text-error"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectNode(null)}
            title="Close panel"
            className="rounded p-1.5 text-content-muted hover:bg-elevated hover:text-content-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable form */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Node Name */}
        <div>
          <label className="block text-[11px] font-medium text-content-secondary mb-1">
            Node Name
          </label>
          <input
            type="text"
            value={selectedNode.data.name}
            onChange={(e) =>
              updateNodeData(selectedNode.id, () => ({ name: e.target.value }))
            }
            className="w-full rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        {/* Webhook URLs & Listen for Test Event */}
        {isWebhookTrigger && webhooks && (
          <div className="rounded-lg border border-border bg-elevated/50 p-3 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-warning">
              Webhook Endpoints
            </p>
            <div>
              <label className="block text-[10px] text-content-muted mb-1">Test URL</label>
              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={webhooks.test?.url || ''}
                  className="flex-1 rounded border border-border bg-app px-2 py-1 font-mono text-[10px] text-content-secondary"
                />
                <button
                  type="button"
                  onClick={() => copyWebhookUrl(webhooks.test?.url)}
                  title="Copy Test URL"
                  className="rounded border border-border bg-surface p-1.5 text-content-secondary hover:text-content-primary"
                >
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[10px] text-content-muted mb-1">Production URL</label>
              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={webhooks.production?.url || ''}
                  className="flex-1 rounded border border-border bg-app px-2 py-1 font-mono text-[10px] text-content-secondary"
                />
                <button
                  type="button"
                  onClick={() => copyWebhookUrl(webhooks.production?.url)}
                  title="Copy Production URL"
                  className="rounded border border-border bg-surface p-1.5 text-content-secondary hover:text-content-primary"
                >
                  <Copy className="h-3 w-3" />
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={handleListenForTestEvent}
              disabled={listening}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-warning/50 bg-warning/10 px-3 py-1.5 text-xs font-medium text-warning hover:bg-warning/20 disabled:opacity-70"
            >
              {listening ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radio className="h-3.5 w-3.5" />}
              {listening ? 'Waiting for test call...' : 'Listen for test event'}
            </button>
            {testEventData && (
              <pre className="max-h-32 overflow-auto rounded border border-border bg-app p-2 font-mono text-[10px] text-content-secondary">
                {JSON.stringify(testEventData, null, 2)}
              </pre>
            )}
          </div>
        )}

        {/* Dynamic Fields from paramsSchema */}
        {schema.map((field) => {
          const val = params[field.name] ?? field.default ?? '';
          const strVal = typeof val === 'object' ? JSON.stringify(val, null, 2) : String(val);

          return (
            <div key={field.name} className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-content-secondary">
                  {field.label}
                  {field.required && <span className="text-error ml-0.5">*</span>}
                </label>
                {field.supportsExpressions && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-accent">
                    <Sparkles className="h-2.5 w-2.5" /> Expr
                  </span>
                )}
              </div>

              {field.type === 'select' ? (
                <select
                  value={val}
                  onChange={(e) => setParam(field.name, e.target.value)}
                  className="w-full rounded-lg border border-border bg-elevated px-3 py-1.5 text-xs text-content-primary focus:border-primary focus:outline-none"
                >
                  {(field.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : field.type === 'boolean' ? (
                <label className="flex items-center gap-2 text-xs text-content-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => setParam(field.name, e.target.checked)}
                    className="rounded border-border bg-elevated text-primary focus:ring-primary"
                  />
                  <span>Enabled</span>
                </label>
              ) : field.type === 'json' || field.type === 'textarea' ? (
                <textarea
                  rows={4}
                  value={strVal}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (field.type === 'json') {
                      try {
                        setParam(field.name, JSON.parse(raw));
                      } catch {
                        setParam(field.name, raw);
                      }
                    } else {
                      setParam(field.name, raw);
                    }
                  }}
                  placeholder={field.placeholder}
                  className="w-full rounded-lg border border-border bg-elevated px-3 py-2 font-mono text-[11px] text-content-primary focus:border-primary focus:outline-none"
                />
              ) : (
                <input
                  type={field.type === 'number' ? 'number' : 'text'}
                  value={val}
                  onChange={(e) =>
                    setParam(
                      field.name,
                      field.type === 'number' ? Number(e.target.value) : e.target.value
                    )
                  }
                  placeholder={field.placeholder}
                  className="w-full rounded-lg border border-border bg-elevated px-3 py-1.5 font-mono text-xs text-content-primary focus:border-primary focus:outline-none"
                />
              )}

              {/* Live Expression Preview */}
              {field.supportsExpressions && hasExpression(strVal) && (
                <div className="rounded border border-accent/30 bg-elevated/80 px-2.5 py-1.5 font-mono text-[10px] text-accent break-all">
                  Preview: {String(previewExpression(strVal, exprContext))}
                </div>
              )}

              {field.description && (
                <p className="text-[10px] text-content-muted">{field.description}</p>
              )}
            </div>
          );
        })}

        {/* Execution Options */}
        <div className="border-t border-border pt-3 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
            Execution Options
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-content-secondary mb-1">Retries</label>
              <input
                type="number"
                min={0}
                max={5}
                value={params._retryCount ?? 0}
                onChange={(e) => setParam('_retryCount', Number(e.target.value))}
                className="w-full rounded border border-border bg-elevated px-2 py-1 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] text-content-secondary mb-1">Timeout (ms)</label>
              <input
                type="number"
                min={500}
                step={500}
                value={params._timeoutMs ?? 30000}
                onChange={(e) => setParam('_timeoutMs', Number(e.target.value))}
                className="w-full rounded border border-border bg-elevated px-2 py-1 text-xs"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-content-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(params._continueOnFail)}
              onChange={(e) => setParam('_continueOnFail', e.target.checked)}
              className="rounded border-border bg-elevated text-primary"
            />
            <span>Continue on fail</span>
          </label>
        </div>

        {/* Single Node Test */}
        <div className="border-t border-border pt-3 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-content-muted">
            Test Single Node
          </p>
          <textarea
            rows={2}
            value={sampleJson}
            onChange={(e) => setSampleJson(e.target.value)}
            aria-label="Sample input JSON"
            className="w-full rounded-lg border border-border bg-elevated px-2.5 py-1.5 font-mono text-[10px] text-content-primary"
          />
          <button
            type="button"
            onClick={handleTestSingleNode}
            disabled={testing}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-primary/50 bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary hover:text-white transition-colors disabled:opacity-60"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Execute This Node
          </button>

          {testOutput && (
            <pre className="max-h-40 overflow-auto rounded-lg border border-border bg-app p-2.5 font-mono text-[10px] text-content-secondary">
              {JSON.stringify(testOutput, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </aside>
  );
}
