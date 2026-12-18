const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Safely traverses an object path like "user.items[0].name" without eval.
 */
function getByPath(obj, pathStr) {
  if (obj === null || obj === undefined) return undefined;
  if (!pathStr || pathStr.trim() === '') return obj;

  // Convert bracket notation like items[0] into dot segments: items.0
  const normalized = pathStr.replace(/\[(\d+)\]/g, '.$1');
  const segments = normalized.split('.').filter(Boolean);

  let current = obj;
  for (const segment of segments) {
    if (FORBIDDEN_KEYS.has(segment)) {
      return undefined;
    }
    if (current === null || current === undefined) {
      return undefined;
    }
    if (typeof current === 'object' && Object.prototype.hasOwnProperty.call(current, segment)) {
      current = current[segment];
    } else if (Array.isArray(current)) {
      const idx = Number(segment);
      current = Number.isInteger(idx) && idx >= 0 && idx < current.length ? current[idx] : undefined;
    } else {
      return undefined;
    }
  }
  return current;
}

const EXPRESSION_REGEX = /\{\{\s*([^}]+?)\s*\}\}/g;
const FULL_EXPRESSION_REGEX = /^\{\{\s*([^}]+?)\s*\}\}$/;

/**
 * Evaluates a single expression body (without {{ }}).
 * Supported forms:
 *   $json
 *   $json.field.nested
 *   $node["Node Name"].json
 *   $node["Node Name"].json.field.nested
 */
function evaluateSingleExpression(expr, { currentJson = {}, nodeOutputsByName = {} } = {}) {
  const trimmed = expr.trim();

  if (trimmed === '$json') {
    return currentJson;
  }

  if (trimmed.startsWith('$json.')) {
    return getByPath(currentJson, trimmed.slice(6));
  }

  // Match $node["Node Name"].json or $node['Node Name'].json with optional .path
  const nodeMatch = trimmed.match(/^\$node\[(?:"([^"]+)"|'([^']+)')\]\.json(?:\.(.*))?$/);
  if (nodeMatch) {
    const nodeName = nodeMatch[1] || nodeMatch[2];
    const subPath = nodeMatch[3] || '';
    const targetItems = nodeOutputsByName[nodeName];
    const targetJson = Array.isArray(targetItems) && targetItems.length > 0 ? targetItems[0]?.json : {};
    return subPath ? getByPath(targetJson, subPath) : targetJson;
  }

  return undefined;
}

/**
 * Resolves all {{ ... }} expressions in a string, array, or object.
 */
function resolveExpressions(value, context) {
  if (typeof value === 'string') {
    const fullMatch = value.match(FULL_EXPRESSION_REGEX);
    if (fullMatch) {
      return evaluateSingleExpression(fullMatch[1], context);
    }

    return value.replace(EXPRESSION_REGEX, (_match, exprBody) => {
      const resolved = evaluateSingleExpression(exprBody, context);
      if (resolved === undefined || resolved === null) return '';
      if (typeof resolved === 'object') return JSON.stringify(resolved);
      return String(resolved);
    });
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveExpressions(item, context));
  }

  if (value && typeof value === 'object') {
    const result = {};
    for (const [k, v] of Object.entries(value)) {
      if (!FORBIDDEN_KEYS.has(k)) {
        result[k] = resolveExpressions(v, context);
      }
    }
    return result;
  }

  return value;
}

module.exports = {
  getByPath,
  evaluateSingleExpression,
  resolveExpressions,
};
