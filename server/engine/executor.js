const env = require('../config/env');
const { getNode } = require('../nodes/registry');
const { validateGraph } = require('./graphValidator');
const { resolveExpressions } = require('./expressionResolver');

const MAX_OUTPUT_BYTES = 100 * 1024; // 100KB limit per node output/input stored in MongoDB

function truncateForStorage(data) {
  if (data === null || data === undefined) return data;
  try {
    const jsonStr = JSON.stringify(data);
    const bytes = Buffer.byteLength(jsonStr, 'utf8');
    if (bytes <= MAX_OUTPUT_BYTES) {
      return data;
    }
    return {
      _truncated: true,
      originalBytes: bytes,
      preview: jsonStr.slice(0, 2000) + '... [truncated > 100KB]',
    };
  } catch {
    return { _truncated: true, preview: '[Unserializable data]' };
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithTimeout(fn, timeoutMs, signal) {
  let timer;
  try {
    return await Promise.race([
      fn(signal),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Node execution timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Executes a workflow graph topologically, storing per-node results
 * and supporting timeouts, retries with exponential backoff, and continue-on-fail.
 */
async function executeWorkflow({
  workflow,
  execution,
  triggerItems = null,
  credentialsById = {},
  onNodeEvent = null,
  isCancelled = () => false,
}) {
  const { orderedNodes, incomingMap } = validateGraph(workflow.nodes, workflow.connections);

  const maxWorkflowMs = workflow.settings?.timeout || env.WORKFLOW_MAX_EXECUTION_MS;
  const workflowStartTime = Date.now();

  const nodeOutputsById = new Map();
  const nodeOutputsByName = {};
  const nodeResults = [];
  const aiUsage = {
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
    aiCalls: 0,
  };

  if (execution) {
    execution.status = 'running';
    execution.startedAt = new Date();
    await execution.save();
  }

  let workflowFailed = false;
  let workflowError = null;

  for (const node of orderedNodes) {
    if (isCancelled()) {
      if (execution) {
        execution.status = 'cancelled';
        execution.finishedAt = new Date();
        execution.nodeResults = nodeResults;
        await execution.save();
      }
      return { status: 'cancelled', nodeResults };
    }

    const elapsedWorkflowMs = Date.now() - workflowStartTime;
    if (elapsedWorkflowMs > maxWorkflowMs) {
      workflowFailed = true;
      workflowError = `Workflow exceeded max execution time (${maxWorkflowMs}ms)`;
      break;
    }

    const plugin = getNode(node.type);
    if (!plugin) {
      workflowFailed = true;
      workflowError = `Unknown node type: ${node.type}`;
      break;
    }

    // Sticky notes or non-executable nodes are skipped cleanly
    if (plugin.category === 'notes') {
      continue;
    }

    // Gather input items from incoming connections (matching port)
    const incomingConns = incomingMap.get(node.id) || [];
    let inputItems = [];

    if (plugin.category === 'triggers') {
      inputItems = Array.isArray(triggerItems) ? triggerItems : [];
    } else if (incomingConns.length > 0) {
      let hasActiveSource = false;
      for (const conn of incomingConns) {
        const sourcePortOutputs = nodeOutputsById.get(conn.from);
        if (!sourcePortOutputs) continue;
        const portItems = sourcePortOutputs[conn.fromPort || 'main'];
        if (Array.isArray(portItems) && portItems.length > 0) {
          hasActiveSource = true;
          inputItems.push(...portItems);
        } else if (Array.isArray(portItems) && portItems.length === 0) {
          // Source ran, but produced 0 items on this port (e.g. inactive IF branch)
        }
      }

      // Skip node if all incoming branches produced no items
      if (!hasActiveSource) {
        nodeResults.push({
          nodeId: node.id,
          nodeName: node.name,
          nodeType: node.type,
          status: 'skipped',
          input: [],
          output: [],
          error: null,
          durationMs: 0,
          startedAt: new Date(),
          finishedAt: new Date(),
        });
        continue;
      }
    }

    const nodeStart = Date.now();
    const startedAt = new Date();
    if (onNodeEvent) {
      onNodeEvent({ type: 'node:started', nodeId: node.id, nodeName: node.name, status: 'running' });
    }

    const perNodeTimeout = Number(node.params?._timeoutMs) || env.NODE_EXECUTION_TIMEOUT_MS;
    const retryCount = Math.min(Number(node.params?._retryCount) || 0, 5);
    const retryDelayMs = Number(node.params?._retryDelayMs) || 500;
    const continueOnFail = Boolean(node.params?._continueOnFail);

    const context = {
      workflowId: workflow._id?.toString(),
      executionId: execution?._id?.toString(),
      nodeId: node.id,
      nodeName: node.name,
      recordAiUsage: (usage) => {
        if (!usage) return;
        aiUsage.promptTokens += usage.promptTokens || 0;
        aiUsage.completionTokens += usage.completionTokens || 0;
        aiUsage.totalTokens += usage.totalTokens || 0;
        aiUsage.estimatedCostUsd = Number(
          (aiUsage.estimatedCostUsd + (usage.estimatedCostUsd || 0)).toFixed(6)
        );
        aiUsage.aiCalls += 1;
      },
      resolveItemParams: (paramsObj, item) =>
        resolveExpressions(paramsObj, {
          currentJson: item?.json || {},
          nodeOutputsByName,
        }),
    };

    const credentialId = node.params?.credentialId;
    const credentials = credentialId ? credentialsById[credentialId] || null : null;

    let attempt = 0;
    let rawOutput = null;
    let nodeErr = null;

    while (attempt <= retryCount) {
      const controller = new AbortController();
      try {
        context.signal = controller.signal;
        rawOutput = await runWithTimeout(
          () =>
            plugin.execute({
              params: node.params || {},
              items: inputItems,
              credentials,
              context,
            }),
          perNodeTimeout,
          controller.signal
        );
        nodeErr = null;
        break;
      } catch (err) {
        controller.abort();
        nodeErr = err;
        attempt += 1;
        if (attempt <= retryCount) {
          await sleep(retryDelayMs * Math.pow(2, attempt - 1));
        }
      }
    }

    const durationMs = Date.now() - nodeStart;
    const finishedAt = new Date();

    if (nodeErr) {
      const errMessage = nodeErr.message || 'Node execution failed';
      const resultEntry = {
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        status: 'failed',
        input: truncateForStorage(inputItems),
        output: null,
        error: errMessage,
        durationMs,
        startedAt,
        finishedAt,
      };
      nodeResults.push(resultEntry);

      if (onNodeEvent) {
        onNodeEvent({
          type: 'node:failed',
          nodeId: node.id,
          nodeName: node.name,
          status: 'failed',
          error: errMessage,
          durationMs,
        });
      }

      if (continueOnFail) {
        const fallback = [{ json: { error: errMessage } }];
        nodeOutputsById.set(node.id, { main: fallback });
        nodeOutputsByName[node.name] = fallback;
        continue;
      }

      workflowFailed = true;
      workflowError = `Node "${node.name}" failed: ${errMessage}`;
      break;
    }

    // Normalize output: either array of items (default 'main' port) or { portName: items[] }
    let portOutputs;
    let mainItems;
    if (Array.isArray(rawOutput)) {
      portOutputs = { main: rawOutput };
      mainItems = rawOutput;
    } else if (rawOutput && typeof rawOutput === 'object') {
      portOutputs = rawOutput;
      mainItems = rawOutput.main || Object.values(rawOutput).flat();
    } else {
      portOutputs = { main: [] };
      mainItems = [];
    }

    nodeOutputsById.set(node.id, portOutputs);
    nodeOutputsByName[node.name] = mainItems;

    const resultEntry = {
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      status: 'success',
      input: truncateForStorage(inputItems),
      output: truncateForStorage(Array.isArray(rawOutput) ? rawOutput : portOutputs),
      error: null,
      durationMs,
      startedAt,
      finishedAt,
    };
    nodeResults.push(resultEntry);

    if (onNodeEvent) {
      onNodeEvent({
        type: 'node:finished',
        nodeId: node.id,
        nodeName: node.name,
        status: 'success',
        itemCount: mainItems.length,
        durationMs,
      });
    }
  }

  const finalStatus = workflowFailed ? 'failed' : 'success';

  if (execution) {
    execution.status = finalStatus;
    execution.finishedAt = new Date();
    execution.nodeResults = nodeResults;
    execution.aiUsage = aiUsage;
    execution.error = workflowError;
    await execution.save();
  }

  return {
    status: finalStatus,
    error: workflowError,
    nodeResults,
    aiUsage,
  };
}

module.exports = {
  executeWorkflow,
  truncateForStorage,
  MAX_OUTPUT_BYTES,
};
