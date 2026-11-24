import type { NetworkResourceLog, PrivacyProfile, RoutingMode, TlsMetadata } from './types';

export const BUILTIN_PAGES: Record<string, { title: string; html: string }> = {
  'nova://start': {
    title: 'Nova Browser — Start',
    html: `<!doctype html>
<html>
<head>
  <title>Nova Browser — Start</title>
  <style>
    body { background-color: #ffffff; color: #141413; max-width: 820px; margin: 0 auto; padding: 40px 36px; }
    .kicker { font-size: 13px; color: #5f5f5a; margin-bottom: 8px; }
    h1 { font-size: 34px; color: #141413; margin-top: 0; margin-bottom: 14px; }
    .lead { font-size: 17px; color: #44443f; margin-bottom: 28px; }
    .grid { display: flex; flex-direction: row; gap: 16px; margin-bottom: 28px; }
    .card { background-color: #f7f7f5; border: 1px solid #e2e2df; border-radius: 8px; padding: 18px 20px; }
    .card h3 { margin-top: 0; margin-bottom: 6px; font-size: 16px; color: #141413; }
    .card p { font-size: 14px; color: #555550; margin-bottom: 10px; }
    .links-box { background-color: #f7f7f5; border: 1px solid #e2e2df; border-radius: 8px; padding: 20px 24px; margin-bottom: 24px; }
    .links-box h2 { margin-top: 0; font-size: 18px; margin-bottom: 12px; }
    .note { font-size: 13px; color: #5f5f5a; border-top: 1px solid #e2e2df; padding-top: 16px; margin-top: 24px; }
  </style>
</head>
<body>
  <p class="kicker">Nova Engine Shell · Independent Rendering Surface · Zero Persistent History</p>
  <h1>Private by architecture, built from scratch.</h1>
  <p class="lead">Everything you are reading right now was tokenized by Nova HTML, constructed into a Nova DOM tree, cascaded by Nova CSS, laid out by Nova Layout, and rasterized onto this native Canvas surface by Nova Graphics.</p>

  <div class="grid">
    <div class="card">
      <h3>Real HTTPS Pipeline</h3>
      <p>Enter any public HTTP or HTTPS URL in the address bar. Nova verifies TLS certificates strictly and blocks private network leaks.</p>
      <a href="https://example.com">Load https://example.com</a>
    </div>
    <div class="card">
      <h3>Engine Render Test</h3>
      <p>Inspect headings, box models, inline formatting, lists, code blocks, flexbox rows, and embedded SVG imagery in Nova Acid Test.</p>
      <a href="nova://acid-test">Open nova://acid-test</a>
    </div>
  </div>

  <div class="links-box">
    <h2>Quick Navigation Targets</h2>
    <ul>
      <li><a href="https://example.com">https://example.com</a> — Minimal IANA HTTPS reference document (real TLS fetch)</li>
      <li><a href="https://info.cern.ch/hypertext/WWW/TheProject.html">https://info.cern.ch/hypertext/WWW/TheProject.html</a> — The first website on the World Wide Web</li>
      <li><a href="nova://acid-test">nova://acid-test</a> — Nova CSS Cascade, Box Model, Flexbox &amp; Typography test suite</li>
      <li><a href="nova://privacy">nova://privacy</a> — Zero-History, Fail-Closed Routing &amp; Leak Guard specification</li>
      <li><a href="nova://architecture">nova://architecture</a> — Rendering pipeline &amp; Rust/Flutter monorepo overview</li>
    </ul>
  </div>

  <p class="note">Zero persistent history is active. Navigation stacks live strictly in volatile memory and are destroyed on session purge or shutdown. Open the Inspector panel in the top bar to inspect this document's live DOM, Computed Styles, Layout Boxes, and Display List.</p>
</body>
</html>`,
  },

  'nova://acid-test': {
    title: 'Nova Engine — CSS & Layout Verification',
    html: `<!doctype html>
<html>
<head>
  <title>Nova Engine — CSS & Layout Verification</title>
  <style>
    body { background-color: #ffffff; color: #141413; max-width: 820px; margin: 0 auto; padding: 36px; }
    h1 { font-size: 30px; margin-bottom: 10px; }
    .subtitle { color: #5f5f5a; font-size: 15px; margin-bottom: 24px; }
    .row { display: flex; flex-direction: row; gap: 14px; margin-bottom: 22px; }
    .box { padding: 16px; border: 1px solid #d4d4d0; border-radius: 6px; background-color: #f7f7f5; }
    .accent-box { padding: 16px; border: 1px solid #0f4c81; border-radius: 6px; background-color: #eef4fa; color: #0b3961; }
    #specificity-target { color: #15803d; font-weight: 700; }
    .specificity-class { color: #b91c1c; }
    pre { background-color: #15181c; color: #e6edf3; border: 1px solid #262b33; }
  </style>
</head>
<body>
  <h1>Nova Rendering Pipeline Verification</h1>
  <p class="subtitle">Verifying HTML5 malformed tag recovery, CSS specificity cascade, box-model spacing, flexbox layout, inline links, and canvas rasterization.</p>

  <div class="row">
    <div class="box">
      <h3>1. CSS Specificity</h3>
      <p id="specificity-target" class="specificity-class">ID selector (#specificity-target) overrides class selector and renders in verified forest green.</p>
    </div>
    <div class="accent-box">
      <h3>2. Box Model &amp; Borders</h3>
      <p>Padding (16px), hairline border (1px solid #0f4c81), border-radius (6px), and flex row distribution.</p>
    </div>
  </div>

  <h2>3. Malformed HTML Recovery &amp; Entities</h2>
  <p>This paragraph has an implicit close before the next heading, verifying Nova HTML stack recovery &amp; entity decoding: &laquo; &copy; 2026 Nova Engine &mdash; 2 &lt; 5 &amp; 5 &gt; 2 &raquo;.
  <h3>4. Preformatted Code &amp; Pipeline Trace</h3>
  <pre>URL Validation -> Nova Network (TLS 1.3) -> Nova HTML Tokenizer
  -> Nova DOM Tree -> Nova CSS Cascade -> Nova Layout Box Model
  -> Nova Graphics Display List -> Native Canvas Rasterizer</pre>

  <blockquote>"Do not delegate website rendering to Chromium, Blink, Gecko, WebKit, or WebView. Render websites through Nova's own pipeline."</blockquote>

  <p>Navigation check: <a href="nova://start">Return to nova://start</a> or <a href="https://example.com">Fetch https://example.com</a>.</p>
</body>
</html>`,
  },

  'nova://privacy': {
    title: 'Nova Privacy & Zero-History Architecture',
    html: `<!doctype html>
<html>
<head>
  <title>Nova Privacy & Zero-History Architecture</title>
  <style>
    body { background-color: #ffffff; color: #141413; max-width: 820px; margin: 0 auto; padding: 36px; }
    .banner { background-color: #f0f7f2; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px 20px; margin-bottom: 24px; color: #14532d; }
    h1 { font-size: 30px; margin-bottom: 12px; }
  </style>
</head>
<body>
  <h1>Zero Persistent History &amp; Fail-Closed Routing</h1>
  <div class="banner">
    <strong>Verified Session Invariant:</strong> Nova stores navigation stacks exclusively in volatile RAM. Zero visited URLs, search queries, or DNS records are written to disk or browser storage.
  </div>
  <h2>What Nova Never Persists</h2>
  <ul>
    <li>Browsing history, recently visited URLs, or URL autocomplete records.</li>
    <li>Search history or telemetry analytics.</li>
    <li>Destination connection logs or DNS lookup logs.</li>
    <li>Automatic URL-based session restoration after shutdown.</li>
  </ul>
  <h2>Fail-Closed Routing Modes</h2>
  <p>In <strong>Encrypted Standard</strong> mode, Nova enforces strict TLS certificate validation and blocks known tracking domains before DNS resolution. In <strong>Custom VPN</strong> and <strong>Tor</strong> modes, Nova operates strictly fail-closed: if no verified tunnel or Tor SOCKS5/Arti circuit is active, Nova blocks all outbound navigation rather than silently falling back to direct internet connections.</p>
  <p><a href="nova://start">Back to Nova Start</a></p>
</body>
</html>`,
  },

  'nova://architecture': {
    title: 'Nova Browser — System Architecture',
    html: `<!doctype html>
<html>
<head>
  <title>Nova Browser — System Architecture</title>
  <style>
    body { background-color: #ffffff; color: #141413; max-width: 820px; margin: 0 auto; padding: 36px; }
    .layer { background-color: #f7f7f5; border: 1px solid #e2e2df; border-radius: 6px; padding: 14px 18px; margin-bottom: 12px; }
    .layer h3 { margin: 0 0 4px 0; font-size: 16px; }
    .layer p { margin: 0; font-size: 14px; color: #52524d; }
  </style>
</head>
<body>
  <h1>Nova Browser Monorepo Architecture</h1>
  <p>Nova separates the cross-platform browser shell from its independent Rust rendering engine through an opaque-handle FFI bridge.</p>
  <div class="layer">
    <h3>1. engine/nova-core &amp; engine/nova-network</h3>
    <p>Browser lifecycle, navigation coordinator, rustls TLS 1.3 networking, encrypted DNS, leak guard, and fail-closed routing policy.</p>
  </div>
  <div class="layer">
    <h3>2. engine/nova-html, nova-dom &amp; nova-css</h3>
    <p>HTML5 tokenization and tree construction, live DOM tree with mutation invalidation, CSS specificity cascade, and computed style resolution.</p>
  </div>
  <div class="layer">
    <h3>3. engine/nova-layout &amp; engine/nova-graphics</h3>
    <p>CSS box model, block/inline/flexbox geometry, display list emission, and hardware-accelerated wgpu / native surface compositing.</p>
  </div>
  <div class="layer">
    <h3>4. engine/nova-security &amp; engine/nova-storage</h3>
    <p>Same-origin enforcement, process isolation boundaries, memory-only navigation state, and Argon2id + AES-256-GCM encrypted user data.</p>
  </div>
  <p>Inspect the real Rust crates, Flutter UI modules, CI workflows, and Project Status report using the <strong>Repository</strong> view in the left rail, or <a href="nova://start">return to Start</a>.</p>
</body>
</html>`,
  },
};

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

export function isTrackerDomain(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (TRACKER_DOMAINS.has(lower)) return true;
  for (const domain of TRACKER_DOMAINS) {
    if (lower.endsWith('.' + domain)) return true;
  }
  return false;
}

export interface NormalizedNavigationTarget {
  ok: true;
  url: string;
  isLocal: boolean;
  origin: string;
}

export interface RejectedNavigationTarget {
  ok: false;
  code: string;
  message: string;
}

/**
 * Validates and normalizes user input from the Address Bar or link clicks.
 * Enforces scheme restrictions and blocks dangerous schemes (javascript:, file:, data:).
 */
export function validateAndNormalizeUrl(
  rawInput: string,
  searchEngineTemplate = 'https://duckduckgo.com/html/?q={query}'
): NormalizedNavigationTarget | RejectedNavigationTarget {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, code: 'EMPTY_URL', message: 'Enter a URL or search query.' };
  }

  // Internal nova:// pages
  if (trimmed.toLowerCase().startsWith('nova://')) {
    const lower = trimmed.toLowerCase();
    if (BUILTIN_PAGES[lower]) {
      return { ok: true, url: lower, isLocal: true, origin: 'nova://internal' };
    }
    return {
      ok: false,
      code: 'UNKNOWN_INTERNAL_PAGE',
      message: `Unknown Nova internal address "${trimmed}". Try nova://start, nova://acid-test, nova://privacy, or nova://architecture.`,
    };
  }

  // Explicitly block dangerous schemes
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return {
        ok: false,
        code: 'SCHEME_BLOCKED',
        message: `Scheme "${scheme}:" is prohibited by Nova Security Policy.`,
      };
    }
  }

  // Detect search query vs URL
  let candidate = trimmed;
  if (!schemeMatch) {
    const looksLikeHost =
      !trimmed.includes(' ') &&
      (trimmed.includes('.') || trimmed.startsWith('localhost'));
    if (looksLikeHost) {
      candidate = `https://${trimmed}`;
    } else {
      candidate = searchEngineTemplate.replace('{query}', encodeURIComponent(trimmed));
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, code: 'INVALID_URL', message: `Malformed URL: "${trimmed}".` };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      code: 'SCHEME_BLOCKED',
      message: `Protocol "${parsed.protocol}" is blocked.`,
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.')
  ) {
    return {
      ok: false,
      code: 'LOCAL_NETWORK_BLOCKED',
      message: `Unapproved local or private network address "${host}" blocked by Nova Leak Guard.`,
    };
  }

  return {
    ok: true,
    url: parsed.toString(),
    isLocal: false,
    origin: parsed.origin,
  };
}

export interface NetworkPolicyCheck {
  allowed: boolean;
  code?: string;
  reason?: string;
  failClosed?: boolean;
}

/**
 * Evaluates Nova Routing Policy + Leak Guard before any network socket is created.
 * Enforces fail-closed behavior for Tor and Custom VPN when no tunnel exists.
 */
export function evaluateNetworkPolicy(
  url: string,
  routingMode: RoutingMode,
  privacyProfile: PrivacyProfile,
  isLocal: boolean
): NetworkPolicyCheck {
  if (isLocal) {
    return { allowed: true };
  }

  if (routingMode === 'tor') {
    return {
      allowed: false,
      code: 'TOR_FAIL_CLOSED',
      failClosed: true,
      reason:
        'Tor routing is fail-closed: no verified local Tor daemon (SOCKS5 / Arti circuit) is connected in this environment. Nova refuses to fall back to direct clearnet routing.',
    };
  }

  if (routingMode === 'vpn') {
    return {
      allowed: false,
      code: 'VPN_FAIL_CLOSED',
      failClosed: true,
      reason:
        'Custom VPN kill-switch engaged: no active WireGuard/VPN tunnel is connected in this runtime. Direct network bypass is blocked.',
    };
  }

  try {
    const parsed = new URL(url);
    if (privacyProfile === 'strict' && parsed.protocol === 'http:') {
      return {
        allowed: false,
        code: 'HTTPS_ONLY_STRICT',
        reason:
          'Strict Privacy Profile blocks unencrypted HTTP connections. Use https:// or switch to Standard profile.',
      };
    }
    if (isTrackerDomain(parsed.hostname)) {
      return {
        allowed: false,
        code: 'TRACKER_BLOCKED',
        reason: `Domain "${parsed.hostname}" is blocked by Nova Tracker Protection.`,
      };
    }
  } catch {
    return { allowed: false, code: 'INVALID_URL', reason: 'Invalid target URL.' };
  }

  return { allowed: true };
}

export interface FetchedNetworkPayload {
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
  isBase64: boolean;
  byteLength: number;
  durationMs: number;
  tls: TlsMetadata;
  log: NetworkResourceLog;
}

export async function fetchViaNovaNetwork(
  url: string,
  options: {
    routingMode: RoutingMode;
    privacyProfile: PrivacyProfile;
    resourceKind: 'document' | 'stylesheet' | 'image';
    signal?: AbortSignal;
  }
): Promise<FetchedNetworkPayload> {
  const isLocal = url.startsWith('nova://');
  const policy = evaluateNetworkPolicy(url, options.routingMode, options.privacyProfile, isLocal);

  if (!policy.allowed) {
    throw {
      code: policy.code ?? 'POLICY_BLOCKED',
      message: policy.reason ?? 'Blocked by Nova Network policy.',
      failClosed: policy.failClosed ?? false,
    };
  }

  if (isLocal) {
    const builtin = BUILTIN_PAGES[url];
    if (!builtin) {
      throw { code: 'NOT_FOUND', message: `Internal page ${url} does not exist.` };
    }
    const tls: TlsMetadata = {
      encrypted: true,
      protocol: 'Local Internal',
      cipher: 'In-Memory Bundle',
      subjectCN: 'nova://internal',
      issuerO: 'Nova Engine Built-in',
      validTo: null,
      authorized: true,
    };
    return {
      finalUrl: url,
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: builtin.html,
      isBase64: false,
      byteLength: builtin.html.length,
      durationMs: 1,
      tls,
      log: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        url,
        kind: options.resourceKind,
        status: 200,
        outcome: 'local',
        bytes: builtin.html.length,
        durationMs: 1,
        tls,
      },
    };
  }

  const response = await fetch('/api/nova/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: options.signal,
    body: JSON.stringify({
      url,
      routingMode: options.routingMode,
      blockTrackers: true,
      resourceKind: options.resourceKind,
    }),
  });

  const payload = await response.json();
  if (!payload.ok) {
    throw {
      code: payload.code ?? 'NETWORK_ERROR',
      message: payload.message ?? 'Network request failed.',
      failClosed: payload.code === 'TOR_FAIL_CLOSED' || payload.code === 'VPN_FAIL_CLOSED',
    };
  }

  const data = payload.data;
  return {
    finalUrl: data.finalUrl,
    status: data.status,
    contentType: data.contentType,
    body: data.body,
    isBase64: data.isBase64,
    byteLength: data.byteLength,
    durationMs: data.durationMs,
    tls: data.tls,
    log: {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      url: data.finalUrl,
      kind: options.resourceKind,
      status: data.status,
      outcome: 'loaded',
      bytes: data.byteLength,
      durationMs: data.durationMs,
      tls: data.tls,
    },
  };
}
