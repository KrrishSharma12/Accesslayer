import dns from 'node:dns/promises';
import net from 'node:net';

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(clean)) return isPrivateIpv4(clean);
  if (net.isIPv6(clean)) {
    if (clean === '::1' || clean === '::') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // ULA
    if (clean.startsWith('fe80')) return true; // link-local
    if (clean.startsWith('::ffff:')) {
      return isPrivateIpv4(clean.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

export async function validateScanTargetUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }

  const allowDemo = (process.env.ALLOW_DEMO_SITE_SCAN || 'true').toLowerCase() === 'true';
  const demoOrigin = process.env.DEMO_SITE_ORIGIN || 'http://localhost:4000';
  const normalizedOrigin = parsed.origin.toLowerCase();

  if (
    allowDemo &&
    (normalizedOrigin === demoOrigin.toLowerCase() ||
      normalizedOrigin === 'http://localhost:4000' ||
      normalizedOrigin === 'http://127.0.0.1:4000')
  ) {
    return parsed;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Scanning private or localhost addresses is blocked for SSRF protection.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Scanning private IP addresses is blocked.');
    }
    return parsed;
  }

  try {
    const lookups = await dns.lookup(host, { all: true });
    if (lookups.length === 0 || lookups.some((entry) => isPrivateIp(entry.address))) {
      throw new Error('Target hostname resolved to a private or reserved IP address.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('private')) {
      throw err;
    }
    throw new Error(`Could not resolve target hostname "${host}".`);
  }

  return parsed;
}
