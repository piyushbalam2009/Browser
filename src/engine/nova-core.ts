import type {
  CssStylesheet,
  NetworkResourceLog,
  PrivacyProfile,
  RenderedDocument,
  RoutingMode,
} from './types';
import { countDomNodes } from './nova-dom';
import { parseHtml } from './nova-html';
import { computeDocumentStyles, parseStylesheet } from './nova-css';
import { buildDisplayList } from './nova-graphics';
import { computeLayout, fallbackMeasureText, type TextMeasureFn } from './nova-layout';
import {
  fetchViaNovaNetwork,
  isTrackerDomain,
  validateAndNormalizeUrl,
} from './nova-network';

export interface RenderPipelineOptions {
  viewportWidth: number;
  routingMode: RoutingMode;
  privacyProfile: PrivacyProfile;
  searchEngineTemplate?: string;
  measureText?: TextMeasureFn;
  signal?: AbortSignal;
}

/**
 * Executes the complete Nova Browser rendering pipeline end-to-end:
 * URL Validation -> Nova Network -> Nova HTML -> Nova DOM -> Subresource CSS/Images
 * -> Nova CSS Cascade -> Nova Layout -> Nova Graphics Display List.
 */
export async function executeNavigationPipeline(
  rawUrl: string,
  options: RenderPipelineOptions
): Promise<RenderedDocument> {
  const normalized = validateAndNormalizeUrl(rawUrl, options.searchEngineTemplate);
  if (!normalized.ok) {
    throw {
      code: normalized.code,
      title: 'Navigation Blocked',
      message: normalized.message,
      url: rawUrl,
    };
  }

  const resources: NetworkResourceLog[] = [];
  const images = new Map<string, string>();
  const measure = options.measureText ?? fallbackMeasureText;

  // Stage 1: Fetch main document through Nova Network
  const netStart = performance.now();
  let mainPayload;
  try {
    mainPayload = await fetchViaNovaNetwork(normalized.url, {
      routingMode: options.routingMode,
      privacyProfile: options.privacyProfile,
      resourceKind: 'document',
      signal: options.signal,
    });
  } catch (err: unknown) {
    const e = err as { code?: string; message?: string; failClosed?: boolean; name?: string };
    if (e?.name === 'AbortError') {
      throw {
        code: 'ABORTED',
        title: 'Navigation Stopped',
        message: 'Navigation was cancelled by user.',
        url: normalized.url,
      };
    }
    throw {
      code: e?.code ?? 'NETWORK_ERROR',
      title: e?.failClosed ? 'Fail-Closed Routing Guard' : 'Unable to Load Page',
      message: e?.message ?? 'The network request could not be completed.',
      url: normalized.url,
      failClosed: Boolean(e?.failClosed),
    };
  }
  const networkMs = Math.round(performance.now() - netStart);
  resources.push(mainPayload.log);

  // If plain text or JSON, wrap cleanly in a safe preformatted HTML view
  let htmlSource = mainPayload.body;
  if (!mainPayload.contentType.toLowerCase().includes('html')) {
    const escaped = mainPayload.body
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    htmlSource = `<!doctype html><html><head><title>${mainPayload.finalUrl}</title></head><body><h3>${mainPayload.contentType}</h3><pre>${escaped}</pre></body></html>`;
  }

  // Stage 2: HTML Tokenization & Nova DOM Construction
  const htmlStart = performance.now();
  const parsed = parseHtml(htmlSource);
  const htmlParseMs = Math.max(0.1, Number((performance.now() - htmlStart).toFixed(2)));

  // Stage 3: Author Stylesheets (<style> + external <link rel="stylesheet">)
  const authorSheets: CssStylesheet[] = [];
  let ruleOrder = 1000;

  parsed.inlineStyles.forEach((cssText, idx) => {
    const sheet = parseStylesheet(cssText, `inline-style-${idx + 1}`, 'author', ruleOrder);
    authorSheets.push(sheet);
    ruleOrder += sheet.rules.length + 1;
  });

  // Fetch up to 4 external stylesheets (non-blocking fail-safe)
  if (!normalized.isLocal) {
    const uniqueCss = Array.from(new Set(parsed.externalStylesheets)).slice(0, 4);
    for (const href of uniqueCss) {
      let resolvedCss: string;
      try {
        resolvedCss = new URL(href, mainPayload.finalUrl).toString();
      } catch {
        continue;
      }
      const cssHost = new URL(resolvedCss).hostname;
      if (isTrackerDomain(cssHost)) {
        resources.push({
          id: `trk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: resolvedCss,
          kind: 'stylesheet',
          status: 451,
          outcome: 'blocked_tracker',
          reason: `Tracker host ${cssHost} blocked`,
          bytes: 0,
          durationMs: 0,
        });
        continue;
      }
      try {
        const cssRes = await fetchViaNovaNetwork(resolvedCss, {
          routingMode: options.routingMode,
          privacyProfile: options.privacyProfile,
          resourceKind: 'stylesheet',
          signal: options.signal,
        });
        resources.push(cssRes.log);
        const sheet = parseStylesheet(cssRes.body, resolvedCss, 'author', ruleOrder);
        authorSheets.push(sheet);
        ruleOrder += sheet.rules.length + 1;
      } catch {
        resources.push({
          id: `fail-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: resolvedCss,
          kind: 'stylesheet',
          status: 0,
          outcome: 'failed',
          reason: 'Stylesheet fetch skipped',
          bytes: 0,
          durationMs: 0,
        });
      }
    }

    // Fetch up to 6 images safely through Nova Network
    const uniqueImgs = Array.from(new Set(parsed.imageUrls)).slice(0, 6);
    for (const imgSrc of uniqueImgs) {
      let resolvedImg: string;
      try {
        resolvedImg = new URL(imgSrc, mainPayload.finalUrl).toString();
      } catch {
        continue;
      }
      const imgHost = new URL(resolvedImg).hostname;
      if (isTrackerDomain(imgHost)) {
        resources.push({
          id: `trk-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: resolvedImg,
          kind: 'image',
          status: 451,
          outcome: 'blocked_tracker',
          reason: `Tracker pixel ${imgHost} blocked`,
          bytes: 0,
          durationMs: 0,
        });
        continue;
      }
      try {
        const imgRes = await fetchViaNovaNetwork(resolvedImg, {
          routingMode: options.routingMode,
          privacyProfile: options.privacyProfile,
          resourceKind: 'image',
          signal: options.signal,
        });
        resources.push(imgRes.log);
        const mime = imgRes.contentType.split(';')[0].trim() || 'image/png';
        const dataUri = imgRes.isBase64
          ? `data:${mime};base64,${imgRes.body}`
          : `data:${mime};charset=utf-8,${encodeURIComponent(imgRes.body)}`;
        images.set(resolvedImg, dataUri);
      } catch {
        resources.push({
          id: `fail-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: resolvedImg,
          kind: 'image',
          status: 0,
          outcome: 'failed',
          reason: 'Image fetch skipped',
          bytes: 0,
          durationMs: 0,
        });
      }
    }
  }

  // Stage 4: Style Computation (UA + Author cascade + Inheritance)
  const styleStart = performance.now();
  const { stylesByNode, allStylesheets } = computeDocumentStyles(
    parsed.document,
    authorSheets,
    options.viewportWidth
  );
  const styleComputeMs = Math.max(0.1, Number((performance.now() - styleStart).toFixed(2)));

  // Stage 5: Layout Tree & Box Model Geometry
  const layoutStart = performance.now();
  const layout = computeLayout(
    parsed.document,
    stylesByNode,
    options.viewportWidth,
    mainPayload.finalUrl,
    measure
  );
  const layoutMs = Math.max(0.1, Number((performance.now() - layoutStart).toFixed(2)));

  // Stage 6: Display List Painting
  const paintStart = performance.now();
  const displayList = buildDisplayList(layout.root);
  const paintMs = Math.max(0.1, Number((performance.now() - paintStart).toFixed(2)));

  const totalRules = allStylesheets.reduce((sum, s) => sum + s.rules.length, 0);

  return {
    url: mainPayload.finalUrl,
    title: parsed.title || mainPayload.finalUrl,
    origin: normalized.origin,
    isLocal: normalized.isLocal,
    statusCode: mainPayload.status,
    contentType: mainPayload.contentType,
    tls: mainPayload.tls,
    document: parsed.document,
    stylesheets: allStylesheets,
    stylesByNode,
    layoutRoot: layout.root,
    displayList,
    hitRegions: layout.hitRegions,
    contentHeight: layout.contentHeight,
    resources,
    images,
    rawHtmlBytes: mainPayload.byteLength,
    metrics: {
      networkMs,
      htmlParseMs,
      styleComputeMs,
      layoutMs,
      paintMs,
      domNodeCount: countDomNodes(parsed.document),
      cssRuleCount: totalRules,
      layoutBoxCount: layout.boxCount,
      displayCommandCount: displayList.length,
    },
  };
}

/**
 * Re-runs Layout + Display List repaint when viewport width changes (resize)
 * without re-fetching network resources.
 */
export function reflowRenderedDocument(
  doc: RenderedDocument,
  newViewportWidth: number,
  measure: TextMeasureFn = fallbackMeasureText
): RenderedDocument {
  const layoutStart = performance.now();
  const layout = computeLayout(
    doc.document,
    doc.stylesByNode,
    newViewportWidth,
    doc.url,
    measure
  );
  const layoutMs = Math.max(0.1, Number((performance.now() - layoutStart).toFixed(2)));

  const paintStart = performance.now();
  const displayList = buildDisplayList(layout.root);
  const paintMs = Math.max(0.1, Number((performance.now() - paintStart).toFixed(2)));

  return {
    ...doc,
    layoutRoot: layout.root,
    displayList,
    hitRegions: layout.hitRegions,
    contentHeight: layout.contentHeight,
    metrics: {
      ...doc.metrics,
      layoutMs,
      paintMs,
      layoutBoxCount: layout.boxCount,
      displayCommandCount: displayList.length,
    },
  };
}
