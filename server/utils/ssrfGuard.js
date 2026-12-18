const net = require('net');
const dns = require('dns').promises;
const AppError = require('../utils/AppError');

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
]);

/**
 * Checks if an IPv4 or IPv6 address is loopback, private, link-local, or reserved.
 */
function isPrivateOrReservedIP(ip) {
  if (!ip) return true;

  // Strip IPv6-mapped IPv4 prefix if present
  const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    return false;
  }

  if (net.isIPv6(normalized)) {
    const lower = normalized.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // fc00::/7 ULA
    if (lower.startsWith('fe80')) return true; // fe80::/10 link-local
    return false;
  }

  return true;
}

/**
 * Validates an external URL against SSRF rules (protocol, hostname, and resolved IP).
 */
async function assertSafeUrl(rawUrl, { skipDns = false } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError(400, 'INVALID_URL', `Invalid URL: ${rawUrl}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError(400, 'SSRF_BLOCKED', 'Only http and https URLs are permitted');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new AppError(403, 'SSRF_BLOCKED', `Blocked internal hostname: ${hostname}`);
  }

  if (net.isIP(hostname) && isPrivateOrReservedIP(hostname)) {
    throw new AppError(403, 'SSRF_BLOCKED', `Blocked private/reserved IP address: ${hostname}`);
  }

  if (!skipDns && !net.isIP(hostname)) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      for (const addr of addresses) {
        if (isPrivateOrReservedIP(addr.address)) {
          throw new AppError(403, 'SSRF_BLOCKED', `Hostname ${hostname} resolved to a blocked IP`);
        }
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(400, 'DNS_RESOLUTION_FAILED', `Could not resolve hostname: ${hostname}`);
    }
  }

  return parsed.toString();
}

module.exports = { isPrivateOrReservedIP, assertSafeUrl };
