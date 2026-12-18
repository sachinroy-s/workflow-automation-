const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

export function getByPath(obj, pathStr) {
  if (obj === null || obj === undefined) return undefined;
  if (!pathStr || pathStr.trim() === '') return obj;

  const normalized = pathStr.replace(/\[(\d+)\]/g, '.$1');
  const segments = normalized.split('.').filter(Boolean);

  let current = obj;
  for (const seg of segments) {
    if (FORBIDDEN.has(seg) || current === null || current === undefined) return undefined;
    if (typeof current === 'object' && Object.prototype.hasOwnProperty.call(current, seg)) {
      current = current[seg];
    } else if (Array.isArray(current)) {
      const idx = Number(seg);
      current = Number.isInteger(idx) && idx >= 0 && idx < current.length ? current[idx] : undefined;
    } else {
      return undefined;
    }
  }
  return current;
}

const EXPR_REGEX = /\{\{\s*([^}]+?)\s*\}\}/g;
const FULL_EXPR_REGEX = /^\{\{\s*([^}]+?)\s*\}\}$/;

export function evaluateExpression(expr, { currentJson = {}, nodeOutputsByName = {} } = {}) {
  const trimmed = expr.trim();
  if (trimmed === '$json') return currentJson;
  if (trimmed.startsWith('$json.')) return getByPath(currentJson, trimmed.slice(6));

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

export function previewExpression(value, context) {
  if (typeof value !== 'string') return value;

  const fullMatch = value.match(FULL_EXPR_REGEX);
  if (fullMatch) {
    return evaluateExpression(fullMatch[1], context);
  }

  return value.replace(EXPR_REGEX, (_m, body) => {
    const res = evaluateExpression(body, context);
    if (res === undefined || res === null) return '';
    if (typeof res === 'object') return JSON.stringify(res);
    return String(res);
  });
}

export function hasExpression(value) {
  return typeof value === 'string' && /\{\{\s*[^}]+\s*\}\}/.test(value);
}
