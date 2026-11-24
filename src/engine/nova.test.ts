import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateNetworkPolicy,
  isTrackerDomain,
  validateAndNormalizeUrl,
} from './nova-network';
import { decodeHtmlEntities, parseHtml } from './nova-html';
import {
  appendChild,
  createElementNode,
  getTextContent,
  querySelector,
  querySelectorAll,
  removeChild,
} from './nova-dom';
import {
  calculateSpecificity,
  computeDocumentStyles,
  parseStylesheet,
} from './nova-css';
import { computeLayout, findTextInLayout, hitTestLink } from './nova-layout';
import { buildDisplayList } from './nova-graphics';
import { MemoryNavigationStack } from './nova-storage';

test('URL validator blocks dangerous schemes and local/private targets', () => {
  const jsUrl = validateAndNormalizeUrl('javascript:alert(1)');
  assert.equal(jsUrl.ok, false);
  if (!jsUrl.ok) assert.equal(jsUrl.code, 'SCHEME_BLOCKED');

  const fileUrl = validateAndNormalizeUrl('file:///etc/passwd');
  assert.equal(fileUrl.ok, false);

  const localhostUrl = validateAndNormalizeUrl('http://127.0.0.1:8080/admin');
  assert.equal(localhostUrl.ok, false);
  if (!localhostUrl.ok) assert.equal(localhostUrl.code, 'LOCAL_NETWORK_BLOCKED');

  const metadataUrl = validateAndNormalizeUrl('http://169.254.169.254/latest/meta-data/');
  assert.equal(metadataUrl.ok, false);

  const validHttps = validateAndNormalizeUrl('example.com');
  assert.equal(validHttps.ok, true);
  if (validHttps.ok) {
    assert.equal(validHttps.url, 'https://example.com/');
    assert.equal(validHttps.isLocal, false);
  }

  const validInternal = validateAndNormalizeUrl('nova://start');
  assert.equal(validInternal.ok, true);
  if (validInternal.ok) {
    assert.equal(validInternal.isLocal, true);
  }
});

test('Network policy enforces Tor and VPN fail-closed behavior with zero direct fallback', () => {
  const torCheck = evaluateNetworkPolicy('https://example.com', 'tor', 'tor', false);
  assert.equal(torCheck.allowed, false);
  assert.equal(torCheck.failClosed, true);
  assert.equal(torCheck.code, 'TOR_FAIL_CLOSED');

  const vpnCheck = evaluateNetworkPolicy('https://example.com', 'vpn', 'standard', false);
  assert.equal(vpnCheck.allowed, false);
  assert.equal(vpnCheck.failClosed, true);
  assert.equal(vpnCheck.code, 'VPN_FAIL_CLOSED');

  const strictHttp = evaluateNetworkPolicy('http://example.com', 'standard', 'strict', false);
  assert.equal(strictHttp.allowed, false);
  assert.equal(strictHttp.code, 'HTTPS_ONLY_STRICT');

  const trackerBlocked = evaluateNetworkPolicy(
    'https://www.google-analytics.com/analytics.js',
    'standard',
    'standard',
    false
  );
  assert.equal(trackerBlocked.allowed, false);
  assert.equal(trackerBlocked.code, 'TRACKER_BLOCKED');
  assert.equal(isTrackerDomain('sub.doubleclick.net'), true);
  assert.equal(isTrackerDomain('example.com'), false);
});

test('HTML parser recovers from malformed markup, decodes entities, and extracts resources', () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Nova &amp; Friends &mdash; Test</title>
        <link rel="stylesheet" href="/app.css">
        <style>h1 { color: #0f4c81; }</style>
      </head>
      <body>
        <h1>Heading</h1>
        <p>First unclosed paragraph
        <p>Second paragraph with <a href="/about">Link</a> and <img src="/pic.png" alt="Logo"></p>
      </body>
    </html>
  `;
  const parsed = parseHtml(html);
  assert.equal(parsed.title, 'Nova & Friends — Test');
  assert.deepEqual(parsed.externalStylesheets, ['/app.css']);
  assert.deepEqual(parsed.imageUrls, ['/pic.png']);
  assert.equal(parsed.inlineStyles.length, 1);

  const paragraphs = querySelectorAll(parsed.document, 'p');
  assert.equal(paragraphs.length, 2);
  assert.equal(decodeHtmlEntities('&lt;tag&gt; &#65; &#x42;'), '<tag> A B');
});

test('DOM mutation and CSS selector matching (descendant, child, id, class, attr)', () => {
  const parsed = parseHtml(
    `<main id="root"><section class="panel"><a href="https://example.com" data-kind="ext">Go</a></section></main>`
  );
  const link = querySelector(parsed.document, '#root > section.panel a[data-kind="ext"]');
  assert.ok(link);
  assert.equal(getTextContent(link), 'Go');

  const section = querySelector(parsed.document, 'section.panel')!;
  const extra = createElementNode(999, 'span');
  appendChild(section, extra);
  assert.equal(section.children.length, 2);
  assert.equal(removeChild(section, 999), true);
  assert.equal(section.children.length, 1);
});

test('CSS parser, specificity cascade, inheritance, and computed style resolution', () => {
  assert.deepEqual(calculateSpecificity('#hero .title a'), [1, 1, 1]);
  assert.deepEqual(calculateSpecificity('div > p.lead'), [0, 1, 2]);

  const parsed = parseHtml(`
    <html><body>
      <div class="wrap" style="padding: 20px;">
        <p id="target" class="lead">Hello Nova</p>
      </div>
    </body></html>
  `);
  const sheet = parseStylesheet(
    `
      .wrap { color: #333333; }
      #target { color: #15803d; font-size: 22px; }
      p.lead { color: #b91c1c; }
    `,
    'test.css',
    'author',
    100
  );
  const { stylesByNode } = computeDocumentStyles(parsed.document, [sheet], 800);
  const target = querySelector(parsed.document, '#target')!;
  const targetStyle = stylesByNode.get(target.id)!;
  assert.equal(targetStyle.color, '#15803d'); // ID beats class even when declared earlier
  assert.equal(targetStyle.fontSize, 22);

  const wrap = querySelector(parsed.document, '.wrap')!;
  const wrapStyle = stylesByNode.get(wrap.id)!;
  assert.equal(wrapStyle.padding.top, 20);
});

test('Layout engine computes boxes, wraps text, builds Display List, and hit-tests links', () => {
  const parsed = parseHtml(`
    <html><body>
      <h1>Nova Engine</h1>
      <p>Read the <a href="nova://privacy">privacy spec</a> carefully.</p>
    </body></html>
  `);
  const { stylesByNode } = computeDocumentStyles(parsed.document, [], 640);
  const layout = computeLayout(parsed.document, stylesByNode, 640, 'nova://start');

  assert.ok(layout.boxCount >= 3);
  assert.equal(layout.hitRegions.length, 1);
  assert.equal(layout.hitRegions[0].href, 'nova://privacy');

  const r = layout.hitRegions[0].rect;
  const hit = hitTestLink(layout.hitRegions, r.x + 2, r.y + 2);
  assert.ok(hit);
  assert.equal(hit.href, 'nova://privacy');

  const matches = findTextInLayout(layout.root, 'Nova');
  assert.equal(matches.length, 1);

  const displayList = buildDisplayList(layout.root);
  assert.ok(displayList.some((c) => c.kind === 'DrawText' && c.text.includes('Nova Engine')));
  assert.ok(displayList.some((c) => c.kind === 'DrawLine')); // link underline
});

test('MemoryNavigationStack enforces zero-history purge and back/forward navigation', () => {
  const stack = new MemoryNavigationStack();
  stack.push('nova://start');
  stack.push('nova://acid-test');
  stack.push('https://example.com/');

  assert.equal(stack.current(), 'https://example.com/');
  assert.equal(stack.canGoBack(), true);
  assert.equal(stack.canGoForward(), false);

  assert.equal(stack.back(), 'nova://acid-test');
  assert.equal(stack.canGoForward(), true);
  assert.equal(stack.forward(), 'https://example.com/');

  const audit = stack.purge();
  assert.equal(audit.verifiedZero, true);
  assert.equal(audit.remainingEntries, 0);
  assert.equal(stack.current(), null);
  assert.equal(stack.canGoBack(), false);
});
