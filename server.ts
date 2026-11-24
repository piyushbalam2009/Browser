import express from 'express';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { TLSSocket } from 'node:tls';

const PORT = 3000;
const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB strict resource limit
const REQUEST_TIMEOUT_MS = 10_000;

const TRACKER_DOMAINS = new Set([
  'doubleclick.net',
  'googlesyndication.com',
  'google-analytics.com',
  'googletagmanager.com',
  'connect.facebook.net',
  'facebook.net',
  'ads.twitter.com',
  'analytics.twitter.com',
  'adservice.google.com',
  'scorecardresearch.com',
  'quantserve.com',
  'outbrain.com',
  'taboola.com',
  'hotjar.com',
  'mixpanel.com',
  'segment.io',
  'amplitude.com',
  'criteo.com',
  'adnxs.com',
  'pubmatic.com',
]);

function isTrackerHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (TRACKER_DOMAINS.has(lower)) return true;
  for (const domain of TRACKER_DOMAINS) {
    if (lower.endsWith('.' + domain)) return true;
  }
  return false;
}

function isPrivateOrRestrictedIPv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 unspecified
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrRestrictedIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) return isPrivateOrRestrictedIPv4(mapped);
  }
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // link-local fe80::/10
  }
  if (lower.startsWith('ff')) return true; // multicast
  return false;
}

function isPrivateOrRestrictedIP(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isPrivateOrRestrictedIPv4(ip);
  if (kind === 6) return isPrivateOrRestrictedIPv6(ip);
  return true;
}

interface ValidatedTarget {
  url: URL;
  resolvedAddress: string;
  family: 4 | 6;
}

async function validateAndResolveTarget(rawUrl: string): Promise<ValidatedTarget> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw { code: 'INVALID_URL', status: 400, message: 'Malformed URL syntax.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw {
      code: 'SCHEME_BLOCKED',
      status: 403,
      message: `Protocol "${parsed.protocol}" is blocked by Nova Network policy. Only http: and https: are permitted.`,
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw {
      code: 'LOCAL_NETWORK_BLOCKED',
      status: 403,
      message: 'Unapproved local network host blocked by Nova Leak Guard.',
    };
  }

  if (net.isIP(host)) {
    if (isPrivateOrRestrictedIP(host)) {
      throw {
        code: 'PRIVATE_IP_BLOCKED',
        status: 403,
        message: 'Direct access to loopback, private, or link-local IP ranges is blocked by Nova Network policy.',
      };
    }
    return {
      url: parsed,
      resolvedAddress: host,
      family: net.isIP(host) === 6 ? 6 : 4,
    };
  }

  let records: dns.LookupAddress[];
  try {
    records = await dns.promises.lookup(host, { all: true });
  } catch {
    throw {
      code: 'DNS_RESOLUTION_FAILED',
      status: 502,
      message: `Unable to resolve host "${host}".`,
    };
  }

  if (!records || records.length === 0) {
    throw {
      code: 'DNS_NO_RECORDS',
      status: 502,
      message: `No DNS records returned for "${host}".`,
    };
  }

  for (const rec of records) {
    if (isPrivateOrRestrictedIP(rec.address)) {
      throw {
        code: 'PRIVATE_IP_BLOCKED',
        status: 403,
        message: 'Host resolved to a restricted private, loopback, or link-local network address.',
      };
    }
  }

  const preferred = records.find((r) => r.family === 4) ?? records[0];
  return {
    url: parsed,
    resolvedAddress: preferred.address,
    family: preferred.family === 6 ? 6 : 4,
  };
}

interface TlsMetadata {
  encrypted: boolean;
  protocol: string | null;
  cipher: string | null;
  subjectCN: string | null;
  issuerO: string | null;
  validTo: string | null;
  authorized: boolean;
}

interface FetchResult {
  finalUrl: string;
  status: number;
  statusText: string;
  contentType: string;
  headers: Record<string, string>;
  body: string;
  isBase64: boolean;
  byteLength: number;
  redirectCount: number;
  durationMs: number;
  tls: TlsMetadata;
}

function performSingleRequest(
  target: ValidatedTarget,
  acceptHeader: string
): Promise<{
  statusCode: number;
  statusMessage: string;
  headers: http.IncomingHttpHeaders;
  bodyBuffer: Buffer;
  tls: TlsMetadata;
}> {
  return new Promise((resolve, reject) => {
    const isHttps = target.url.protocol === 'https:';
    const lib = isHttps ? https : http;

    const reqOptions: https.RequestOptions = {
      protocol: target.url.protocol,
      hostname: target.url.hostname,
      port: target.url.port ? Number(target.url.port) : isHttps ? 443 : 80,
      path: `${target.url.pathname}${target.url.search}`,
      method: 'GET',
      timeout: REQUEST_TIMEOUT_MS,
      // Pin the validated DNS IP to prevent DNS rebinding TOCTOU (supports Node 22 opts.all)
      lookup: (_hostname, opts, cb) => {
        if (opts && typeof opts === 'object' && 'all' in opts && opts.all) {
          (cb as unknown as (err: null, addrs: Array<{ address: string; family: number }>) => void)(
            null,
            [{ address: target.resolvedAddress, family: target.family }]
          );
          return;
        }
        cb(null, target.resolvedAddress, target.family);
      },
      headers: {
        'User-Agent': 'NovaBrowser/0.1 (NovaEngine; Privacy-First)',
        Accept: acceptHeader,
        'Accept-Encoding': 'gzip, deflate, br',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referrer-Policy': 'no-referrer',
        DNT: '1',
      },
      // Security requirement: NEVER disable TLS certificate verification
      ...(isHttps ? { rejectUnauthorized: true, minVersion: 'TLSv1.2', servername: target.url.hostname } : {}),
    };

    const req = lib.request(reqOptions, (res) => {
      let tlsInfo: TlsMetadata = {
        encrypted: false,
        protocol: null,
        cipher: null,
        subjectCN: null,
        issuerO: null,
        validTo: null,
        authorized: false,
      };

      if (isHttps && res.socket && 'getProtocol' in res.socket) {
        const tlsSock = res.socket as TLSSocket;
        const cert = tlsSock.getPeerCertificate();
        const cipher = tlsSock.getCipher();
        const subjectCNRaw = cert?.subject?.CN;
        const issuerRaw = cert?.issuer?.O ?? cert?.issuer?.CN;
        tlsInfo = {
          encrypted: true,
          protocol: tlsSock.getProtocol() ?? null,
          cipher: cipher ? cipher.name : null,
          subjectCN: Array.isArray(subjectCNRaw) ? (subjectCNRaw[0] ?? null) : (subjectCNRaw ?? null),
          issuerO: Array.isArray(issuerRaw) ? (issuerRaw[0] ?? null) : (issuerRaw ?? null),
          validTo: cert?.valid_to ?? null,
          authorized: tlsSock.authorized,
        };
      }

      const chunks: Buffer[] = [];
      let total = 0;

      res.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BODY_BYTES) {
          req.destroy();
          reject({
            code: 'RESPONSE_TOO_LARGE',
            status: 413,
            message: `Response exceeded Nova's ${MAX_BODY_BYTES / (1024 * 1024)} MB safety limit.`,
          });
          return;
        }
        chunks.push(chunk);
      });

      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase();

        const finish = (err: Error | null, decoded?: Buffer) => {
          if (err || !decoded) {
            reject({
              code: 'CONTENT_DECODE_ERROR',
              status: 502,
              message: 'Failed to decode compressed HTTP response.',
            });
            return;
          }
          resolve({
            statusCode: res.statusCode ?? 0,
            statusMessage: res.statusMessage ?? '',
            headers: res.headers,
            bodyBuffer: decoded,
            tls: tlsInfo,
          });
        };

        if (encoding === 'gzip') {
          zlib.gunzip(raw, finish);
        } else if (encoding === 'deflate') {
          zlib.inflate(raw, finish);
        } else if (encoding === 'br') {
          zlib.brotliDecompress(raw, finish);
        } else {
          finish(null, raw);
        }
      });

      res.on('error', () => {
        reject({
          code: 'STREAM_ERROR',
          status: 502,
          message: 'Network stream interrupted while reading response.',
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject({
        code: 'NETWORK_TIMEOUT',
        status: 504,
        message: 'Connection timed out after 10 seconds.',
      });
    });

    req.on('error', (err: NodeJS.ErrnoException) => {
      const msg = err?.message ?? 'Network request failed.';
      if (
        err?.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
        err?.code === 'CERT_HAS_EXPIRED' ||
        err?.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
        err?.code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
        msg.toLowerCase().includes('certificate')
      ) {
        reject({
          code: 'TLS_CERTIFICATE_INVALID',
          status: 526,
          message: `TLS certificate verification failed (${err?.code ?? 'CERT_ERROR'}). Nova refuses insecure certificate bypass.`,
        });
        return;
      }
      reject({
        code: 'NETWORK_ERROR',
        status: 502,
        message: `Network connection error: ${err?.code ?? 'ECONNFAILED'}.`,
      });
    });

    req.end();
  });
}

async function fetchWithPolicy(
  initialUrl: string,
  options: {
    routingMode: string;
    blockTrackers: boolean;
    resourceKind: 'document' | 'stylesheet' | 'image';
  }
): Promise<FetchResult> {
  const startedAt = Date.now();

  // Fail-closed routing enforcement: never silently fall back to direct network
  if (options.routingMode === 'tor') {
    throw {
      code: 'TOR_FAIL_CLOSED',
      status: 503,
      message:
        'Tor routing is fail-closed: no local Tor daemon (SOCKS5 127.0.0.1:9050 / Arti circuit) is active in this runtime. Direct fallback is strictly prohibited.',
    };
  }
  if (options.routingMode === 'vpn') {
    throw {
      code: 'VPN_FAIL_CLOSED',
      status: 503,
      message:
        'Custom VPN kill-switch active: no verified WireGuard/VPN tunnel interface is connected in this runtime. Direct traffic bypass is blocked.',
    };
  }

  let currentUrl = initialUrl;
  let redirectCount = 0;

  const acceptHeader =
    options.resourceKind === 'stylesheet'
      ? 'text/css,*/*;q=0.1'
      : options.resourceKind === 'image'
        ? 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,*/*;q=0.5'
        : 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5';

  while (true) {
    const validated = await validateAndResolveTarget(currentUrl);

    if (options.blockTrackers && isTrackerHost(validated.url.hostname)) {
      throw {
        code: 'TRACKER_BLOCKED',
        status: 451,
        message: `Blocked known tracking domain "${validated.url.hostname}" per Nova Privacy Profile.`,
      };
    }

    const res = await performSingleRequest(validated, acceptHeader);

    if (
      res.statusCode >= 300 &&
      res.statusCode < 400 &&
      typeof res.headers.location === 'string'
    ) {
      if (redirectCount >= MAX_REDIRECTS) {
        throw {
          code: 'TOO_MANY_REDIRECTS',
          status: 508,
          message: `Exceeded maximum redirect limit (${MAX_REDIRECTS}).`,
        };
      }
      redirectCount += 1;
      currentUrl = new URL(res.headers.location, validated.url).toString();
      continue;
    }

    const contentType = String(res.headers['content-type'] ?? 'application/octet-stream');
    const isBinaryImage = contentType.toLowerCase().startsWith('image/') && !contentType.toLowerCase().includes('svg');
    const sanitizedHeaders: Record<string, string> = {};
    for (const key of ['content-type', 'cache-control', 'content-security-policy', 'strict-transport-security', 'x-frame-options', 'referrer-policy', 'server']) {
      const val = res.headers[key];
      if (typeof val === 'string') sanitizedHeaders[key] = val;
    }

    return {
      finalUrl: validated.url.toString(),
      status: res.statusCode,
      statusText: res.statusMessage,
      contentType,
      headers: sanitizedHeaders,
      body: isBinaryImage ? res.bodyBuffer.toString('base64') : res.bodyBuffer.toString('utf8'),
      isBase64: isBinaryImage,
      byteLength: res.bodyBuffer.byteLength,
      redirectCount,
      durationMs: Date.now() - startedAt,
      tls: res.tls,
    };
  }
}

// Read-only path-confined file tree helper for /nova-browser monorepo inspection
const NOVA_REPO_ROOT = path.resolve(process.cwd(), 'nova-browser');

interface RepoNode {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size?: number;
  children?: RepoNode[];
}

function buildRepoTree(dir: string, relBase = ''): RepoNode[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  const nodes: RepoNode[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.git') || entry.name === 'target' || entry.name === 'node_modules') {
      continue;
    }
    const full = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: rel,
        kind: 'directory',
        children: buildRepoTree(full, rel),
      });
    } else if (entry.isFile()) {
      const stat = fs.statSync(full);
      nodes.push({
        name: entry.name,
        path: rel,
        kind: 'file',
        size: stat.size,
      });
    }
  }
  return nodes;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Zero-history guarantee: never log request URLs or browsing destinations
  app.post('/api/nova/fetch', async (req, res) => {
    const body = req.body ?? {};
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    const routingMode = typeof body.routingMode === 'string' ? body.routingMode : 'standard';
    const blockTrackers = body.blockTrackers !== false;
    const resourceKind =
      body.resourceKind === 'stylesheet' || body.resourceKind === 'image'
        ? body.resourceKind
        : 'document';

    if (!url || url.length > 2048) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_URL',
        message: 'A valid HTTP or HTTPS URL is required.',
      });
      return;
    }

    try {
      const result = await fetchWithPolicy(url, {
        routingMode,
        blockTrackers,
        resourceKind,
      });
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.json({ ok: true, data: result });
    } catch (err: unknown) {
      const e = err as { code?: string; status?: number; message?: string };
      const status = typeof e?.status === 'number' ? e.status : 502;
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.status(status).json({
        ok: false,
        code: e?.code ?? 'NETWORK_ERROR',
        message: e?.message ?? 'Unable to complete network request.',
      });
    }
  });

  app.get('/api/nova/repo/tree', (_req, res) => {
    const tree = buildRepoTree(NOVA_REPO_ROOT);
    res.json({
      ok: true,
      root: 'nova-browser',
      toolchainStatus: {
        rustcInstalled: false,
        cargoInstalled: false,
        flutterInstalled: false,
        nodeVersion: process.version,
      },
      tree,
    });
  });

  app.get('/api/nova/repo/file', (req, res) => {
    const relPath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!relPath || relPath.includes('\0')) {
      res.status(400).json({ ok: false, message: 'Invalid file path.' });
      return;
    }
    const resolved = path.resolve(NOVA_REPO_ROOT, relPath);
    if (!resolved.startsWith(NOVA_REPO_ROOT + path.sep)) {
      res.status(403).json({ ok: false, message: 'Path escapes repository boundary.' });
      return;
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ ok: false, message: 'File not found.' });
      return;
    }
    const content = fs.readFileSync(resolved, 'utf8');
    res.json({ ok: true, path: relPath, content });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nova Browser host listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
