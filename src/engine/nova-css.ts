import type {
  BoxEdges,
  ComputedStyle,
  CssDeclaration,
  CssRule,
  CssStylesheet,
  DomNode,
} from './types';
import { getAttribute, indexNodesById, matchesSelector } from './nova-dom';

export const USER_AGENT_CSS = `
html, body { display: block; margin: 0; padding: 0; color: #1a1a18; background-color: #ffffff; font-family: "DM Sans", sans-serif; font-size: 16px; line-height: 1.6; }
body { padding: 28px 36px; }
head, title, meta, link, style, script, noscript, template { display: none; }
div, section, article, main, header, footer, nav, aside, figure, figcaption, form, fieldset, blockquote { display: block; }
h1 { display: block; font-size: 32px; font-weight: 700; line-height: 1.25; margin-top: 8px; margin-bottom: 16px; font-family: "Plus Jakarta Sans", sans-serif; }
h2 { display: block; font-size: 24px; font-weight: 700; line-height: 1.3; margin-top: 24px; margin-bottom: 12px; font-family: "Plus Jakarta Sans", sans-serif; }
h3 { display: block; font-size: 19px; font-weight: 600; line-height: 1.35; margin-top: 20px; margin-bottom: 10px; font-family: "Plus Jakarta Sans", sans-serif; }
h4 { display: block; font-size: 16px; font-weight: 600; line-height: 1.4; margin-top: 16px; margin-bottom: 8px; }
p { display: block; margin-top: 0; margin-bottom: 14px; }
a { display: inline; color: #0f4c81; text-decoration: underline; }
strong, b { display: inline; font-weight: 700; }
em, i { display: inline; font-style: italic; }
code, pre, kbd, samp { font-family: "JetBrains Mono", monospace; }
code { display: inline; font-size: 14px; background-color: #f1f1ee; padding: 2px 5px; border-radius: 4px; }
pre { display: block; white-space: pre; font-size: 13px; background-color: #f4f4f1; padding: 14px 16px; margin-top: 12px; margin-bottom: 16px; border: 1px solid #e2e2df; border-radius: 6px; }
ul, ol { display: block; margin-top: 8px; margin-bottom: 16px; padding-left: 24px; }
li { display: list-item; margin-bottom: 6px; }
blockquote { display: block; margin-top: 14px; margin-bottom: 14px; padding: 12px 18px; background-color: #f7f7f5; border: 1px solid #e2e2df; border-radius: 6px; color: #454540; }
hr { display: block; height: 1px; background-color: #e2e2df; margin-top: 20px; margin-bottom: 20px; }
img { display: block; margin-top: 12px; margin-bottom: 12px; }
span, small, label, abbr, cite, time { display: inline; }
small { font-size: 13px; color: #5f5f5a; }
button { display: inline-block; padding: 8px 14px; background-color: #141413; color: #ffffff; border-radius: 6px; font-size: 14px; font-weight: 600; }
table { display: block; margin-top: 12px; margin-bottom: 16px; }
tr { display: flex; flex-direction: row; gap: 12px; border-bottom: 1px solid #e2e2df; padding: 8px 0; }
th { display: block; font-weight: 700; width: 180px; }
td { display: block; width: 180px; }
`;

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

export function parseDeclarations(block: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  const parts = block.split(';');
  for (const raw of parts) {
    const idx = raw.indexOf(':');
    if (idx === -1) continue;
    const property = raw.slice(0, idx).trim().toLowerCase();
    let value = raw.slice(idx + 1).trim();
    if (!property || !value) continue;
    let important = false;
    if (value.toLowerCase().endsWith('!important')) {
      important = true;
      value = value.slice(0, -10).trim();
    }
    declarations.push({ property, value, important });
  }
  return declarations;
}

/**
 * Custom CSS stylesheet parser handling rule lists, comments, and simple @media blocks.
 */
export function parseStylesheet(
  cssText: string,
  source: string,
  origin: 'ua' | 'author',
  startOrder = 0
): CssStylesheet {
  const cleaned = stripCssComments(cssText);
  const rules: CssRule[] = [];
  let order = startOrder;
  let i = 0;
  const len = cleaned.length;

  while (i < len) {
    while (i < len && /\s/.test(cleaned[i])) i++;
    if (i >= len) break;

    // Skip @-rules (like @charset, @import, @keyframes, @media) safely
    if (cleaned[i] === '@') {
      const semi = cleaned.indexOf(';', i);
      const brace = cleaned.indexOf('{', i);
      if (brace === -1 || (semi !== -1 && semi < brace)) {
        i = semi === -1 ? len : semi + 1;
        continue;
      }
      const header = cleaned.slice(i, brace).trim().toLowerCase();
      // Find matching closing brace
      let depth = 1;
      let j = brace + 1;
      while (j < len && depth > 0) {
        if (cleaned[j] === '{') depth++;
        else if (cleaned[j] === '}') depth--;
        j++;
      }
      const inner = cleaned.slice(brace + 1, j - 1);
      // Support @media screen / min-width basic inclusion if not print/dark-only
      if (header.startsWith('@media') && !header.includes('print') && !header.includes('max-width: 600px')) {
        const nested = parseStylesheet(inner, source, origin, order);
        rules.push(...nested.rules);
        order += nested.rules.length;
      }
      i = j;
      continue;
    }

    const openBrace = cleaned.indexOf('{', i);
    if (openBrace === -1) break;
    const closeBrace = cleaned.indexOf('}', openBrace + 1);
    if (closeBrace === -1) break;

    const selectorText = cleaned.slice(i, openBrace).trim();
    const declText = cleaned.slice(openBrace + 1, closeBrace).trim();

    if (selectorText && declText) {
      const selectors = selectorText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const declarations = parseDeclarations(declText);
      if (selectors.length > 0 && declarations.length > 0) {
        rules.push({ selectors, declarations, origin, order: order++ });
      }
    }

    i = closeBrace + 1;
  }

  return { source, origin, rules };
}

/**
 * Calculates CSS selector specificity tuple [ids, classes/attrs, tags].
 */
export function calculateSpecificity(selector: string): [number, number, number] {
  const withoutPseudo = selector.replace(/::?[a-zA-Z0-9_-]+(\([^)]*\))?/g, '');
  const ids = (withoutPseudo.match(/#[a-zA-Z0-9_-]+/g) ?? []).length;
  const classes = (withoutPseudo.match(/\.[a-zA-Z0-9_-]+/g) ?? []).length;
  const attrs = (withoutPseudo.match(/\[[^\]]+\]/g) ?? []).length;
  const cleaned = withoutPseudo
    .replace(/#[a-zA-Z0-9_-]+/g, ' ')
    .replace(/\.[a-zA-Z0-9_-]+/g, ' ')
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/[>+~*]/g, ' ');
  const tags = cleaned
    .trim()
    .split(/\s+/)
    .filter((t) => /^[a-zA-Z][a-zA-Z0-9-]*$/.test(t)).length;

  return [ids, classes + attrs, tags];
}

function compareSpecificity(a: [number, number, number], b: [number, number, number]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

function parseLengthPx(raw: string, baseFontSize = 16, viewportWidth = 960): number | null {
  const v = raw.trim().toLowerCase();
  if (v === '0') return 0;
  if (v.endsWith('px')) {
    const n = Number.parseFloat(v.slice(0, -2));
    return Number.isFinite(n) ? n : null;
  }
  if (v.endsWith('rem')) {
    const n = Number.parseFloat(v.slice(0, -3));
    return Number.isFinite(n) ? n * 16 : null;
  }
  if (v.endsWith('em')) {
    const n = Number.parseFloat(v.slice(0, -2));
    return Number.isFinite(n) ? n * baseFontSize : null;
  }
  if (v.endsWith('pt')) {
    const n = Number.parseFloat(v.slice(0, -2));
    return Number.isFinite(n) ? n * 1.333 : null;
  }
  if (v.endsWith('%')) {
    const n = Number.parseFloat(v.slice(0, -1));
    return Number.isFinite(n) ? (n / 100) * viewportWidth : null;
  }
  if (v.endsWith('vw')) {
    const n = Number.parseFloat(v.slice(0, -2));
    return Number.isFinite(n) ? (n / 100) * viewportWidth : null;
  }
  const bare = Number.parseFloat(v);
  return Number.isFinite(bare) ? bare : null;
}

function parseBoxShorthand(
  raw: string,
  baseFontSize: number
): { edges: BoxEdges; autoHorizontal: boolean } {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  let autoHorizontal = false;
  const nums = tokens.map((t) => {
    if (t.toLowerCase() === 'auto') {
      autoHorizontal = true;
      return 0;
    }
    return parseLengthPx(t, baseFontSize) ?? 0;
  });

  if (nums.length === 1) {
    return { edges: { top: nums[0], right: nums[0], bottom: nums[0], left: nums[0] }, autoHorizontal };
  }
  if (nums.length === 2) {
    return {
      edges: { top: nums[0], right: nums[1], bottom: nums[0], left: nums[1] },
      autoHorizontal: tokens[1]?.toLowerCase() === 'auto',
    };
  }
  if (nums.length === 3) {
    return {
      edges: { top: nums[0], right: nums[1], bottom: nums[2], left: nums[1] },
      autoHorizontal: tokens[1]?.toLowerCase() === 'auto',
    };
  }
  return {
    edges: {
      top: nums[0] ?? 0,
      right: nums[1] ?? 0,
      bottom: nums[2] ?? 0,
      left: nums[3] ?? 0,
    },
    autoHorizontal:
      tokens[1]?.toLowerCase() === 'auto' && tokens[3]?.toLowerCase() === 'auto',
  };
}

function defaultComputedStyle(parent?: ComputedStyle): ComputedStyle {
  return {
    display: 'inline',
    color: parent?.color ?? '#1a1a18',
    backgroundColor: 'transparent',
    fontSize: parent?.fontSize ?? 16,
    fontWeight: parent?.fontWeight ?? 400,
    fontStyle: parent?.fontStyle ?? 'normal',
    fontFamily: parent?.fontFamily ?? '"DM Sans", sans-serif',
    lineHeight: parent?.lineHeight ?? 1.6,
    textAlign: parent?.textAlign ?? 'left',
    textDecoration: parent?.textDecoration ?? 'none',
    width: 'auto',
    maxWidth: 'none',
    height: 'auto',
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    marginAutoHorizontal: false,
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    borderWidth: { top: 0, right: 0, bottom: 0, left: 0 },
    borderColor: 'transparent',
    borderRadius: 0,
    flexDirection: 'row',
    gap: 0,
    listStyleType: parent?.listStyleType ?? 'disc',
    whiteSpace: parent?.whiteSpace ?? 'normal',
    opacity: 1,
  };
}

function applyDeclaration(
  style: ComputedStyle,
  decl: CssDeclaration,
  viewportWidth: number
): void {
  const { property, value } = decl;
  const lower = value.trim().toLowerCase();

  switch (property) {
    case 'display':
      if (
        lower === 'block' ||
        lower === 'inline' ||
        lower === 'inline-block' ||
        lower === 'flex' ||
        lower === 'list-item' ||
        lower === 'none'
      ) {
        style.display = lower;
      } else if (lower === 'grid') {
        // Basic graceful layout degradation for grid containers into flex/block
        style.display = 'flex';
      }
      break;
    case 'color':
      style.color = value;
      break;
    case 'background':
    case 'background-color': {
      // Extract color token from shorthand if needed
      const colorToken = value.split(/\s+/).find((t) => /^(#|rgb|hsl|[a-z]+$)/i.test(t));
      if (colorToken && colorToken.toLowerCase() !== 'none') {
        style.backgroundColor = colorToken;
      }
      break;
    }
    case 'font-size': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null && px > 4 && px < 140) style.fontSize = px;
      break;
    }
    case 'font-weight': {
      if (lower === 'bold' || lower === 'bolder') style.fontWeight = 700;
      else if (lower === 'normal') style.fontWeight = 400;
      else {
        const n = Number.parseInt(lower, 10);
        if (Number.isFinite(n)) style.fontWeight = n;
      }
      break;
    }
    case 'font-style':
      if (lower === 'italic' || lower === 'oblique') style.fontStyle = 'italic';
      else if (lower === 'normal') style.fontStyle = 'normal';
      break;
    case 'font-family':
      style.fontFamily = value;
      break;
    case 'line-height': {
      const n = Number.parseFloat(lower);
      if (lower.endsWith('px') && Number.isFinite(n)) {
        style.lineHeight = Math.max(1, n / style.fontSize);
      } else if (Number.isFinite(n) && n >= 0.8 && n <= 4) {
        style.lineHeight = n;
      }
      break;
    }
    case 'text-align':
      if (lower === 'left' || lower === 'center' || lower === 'right') {
        style.textAlign = lower;
      }
      break;
    case 'text-decoration':
      style.textDecoration = lower.includes('underline') ? 'underline' : 'none';
      break;
    case 'width':
      if (lower === 'auto') style.width = 'auto';
      else {
        const px = parseLengthPx(value, style.fontSize, viewportWidth);
        if (px !== null && px >= 0) style.width = px;
      }
      break;
    case 'max-width':
      if (lower === 'none') style.maxWidth = 'none';
      else {
        const px = parseLengthPx(value, style.fontSize, viewportWidth);
        if (px !== null && px > 0) style.maxWidth = px;
      }
      break;
    case 'height':
      if (lower === 'auto') style.height = 'auto';
      else {
        const px = parseLengthPx(value, style.fontSize, viewportWidth);
        if (px !== null && px >= 0) style.height = px;
      }
      break;
    case 'margin': {
      const parsed = parseBoxShorthand(value, style.fontSize);
      style.margin = parsed.edges;
      style.marginAutoHorizontal = parsed.autoHorizontal;
      break;
    }
    case 'margin-top': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null) style.margin.top = px;
      break;
    }
    case 'margin-bottom': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null) style.margin.bottom = px;
      break;
    }
    case 'margin-left':
      if (lower === 'auto') style.marginAutoHorizontal = true;
      else {
        const px = parseLengthPx(value, style.fontSize, viewportWidth);
        if (px !== null) style.margin.left = px;
      }
      break;
    case 'margin-right':
      if (lower === 'auto') style.marginAutoHorizontal = true;
      else {
        const px = parseLengthPx(value, style.fontSize, viewportWidth);
        if (px !== null) style.margin.right = px;
      }
      break;
    case 'padding': {
      const parsed = parseBoxShorthand(value, style.fontSize);
      style.padding = parsed.edges;
      break;
    }
    case 'padding-top': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null) style.padding.top = px;
      break;
    }
    case 'padding-bottom': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null) style.padding.bottom = px;
      break;
    }
    case 'padding-left': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null) style.padding.left = px;
      break;
    }
    case 'padding-right': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null) style.padding.right = px;
      break;
    }
    case 'border': {
      if (lower === 'none' || lower === '0') {
        style.borderWidth = { top: 0, right: 0, bottom: 0, left: 0 };
        break;
      }
      const parts = value.split(/\s+/);
      const widthPx = parseLengthPx(parts[0] ?? '1px', style.fontSize) ?? 1;
      const color = parts[2] ?? parts[1] ?? '#d4d4d0';
      style.borderWidth = { top: widthPx, right: widthPx, bottom: widthPx, left: widthPx };
      style.borderColor = color;
      break;
    }
    case 'border-bottom': {
      const parts = value.split(/\s+/);
      const widthPx = parseLengthPx(parts[0] ?? '1px', style.fontSize) ?? 1;
      const color = parts[2] ?? parts[1] ?? '#d4d4d0';
      style.borderWidth.bottom = widthPx;
      style.borderColor = color;
      break;
    }
    case 'border-color':
      style.borderColor = value;
      break;
    case 'border-radius': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null && px >= 0) style.borderRadius = px;
      break;
    }
    case 'flex-direction':
      if (lower === 'column') style.flexDirection = 'column';
      else if (lower === 'row') style.flexDirection = 'row';
      break;
    case 'gap': {
      const px = parseLengthPx(value, style.fontSize, viewportWidth);
      if (px !== null && px >= 0) style.gap = px;
      break;
    }
    case 'white-space':
      if (lower === 'pre' || lower === 'pre-wrap') style.whiteSpace = 'pre';
      else style.whiteSpace = 'normal';
      break;
    case 'opacity': {
      const n = Number.parseFloat(lower);
      if (Number.isFinite(n)) style.opacity = Math.max(0, Math.min(1, n));
      break;
    }
  }
}

/**
 * Computes final cascaded & inherited styles for every DOM node.
 */
export function computeDocumentStyles(
  document: DomNode,
  authorStylesheets: CssStylesheet[],
  viewportWidth: number
): { stylesByNode: Map<number, ComputedStyle>; allStylesheets: CssStylesheet[] } {
  const uaSheet = parseStylesheet(USER_AGENT_CSS, 'nova://user-agent.css', 'ua', 0);
  const allStylesheets = [uaSheet, ...authorStylesheets];
  const nodeMap = indexNodesById(document);
  const stylesByNode = new Map<number, ComputedStyle>();

  const walk = (node: DomNode, parentStyle?: ComputedStyle) => {
    const computed = defaultComputedStyle(parentStyle);

    if (node.type === 'element') {
      const matched: Array<{
        originWeight: number;
        specificity: [number, number, number];
        order: number;
        declarations: CssDeclaration[];
      }> = [];

      for (const sheet of allStylesheets) {
        const originWeight = sheet.origin === 'ua' ? 0 : 1;
        for (const rule of sheet.rules) {
          let bestSpec: [number, number, number] | null = null;
          for (const sel of rule.selectors) {
            if (matchesSelector(node, sel, nodeMap)) {
              const spec = calculateSpecificity(sel);
              if (!bestSpec || compareSpecificity(spec, bestSpec) > 0) {
                bestSpec = spec;
              }
            }
          }
          if (bestSpec) {
            matched.push({
              originWeight,
              specificity: bestSpec,
              order: rule.order,
              declarations: rule.declarations,
            });
          }
        }
      }

      matched.sort((a, b) => {
        if (a.originWeight !== b.originWeight) return a.originWeight - b.originWeight;
        const sc = compareSpecificity(a.specificity, b.specificity);
        if (sc !== 0) return sc;
        return a.order - b.order;
      });

      for (const m of matched) {
        for (const decl of m.declarations) {
          applyDeclaration(computed, decl, viewportWidth);
        }
      }

      // Inline style="" attribute (highest author specificity)
      const inlineStyleAttr = getAttribute(node, 'style');
      if (inlineStyleAttr) {
        for (const decl of parseDeclarations(inlineStyleAttr)) {
          applyDeclaration(computed, decl, viewportWidth);
        }
      }

      // Handle HTML width/height attributes on <img>
      if (node.tagName === 'img') {
        const wAttr = getAttribute(node, 'width');
        const hAttr = getAttribute(node, 'height');
        if (wAttr && computed.width === 'auto') {
          const w = Number.parseFloat(wAttr);
          if (Number.isFinite(w) && w > 0) computed.width = w;
        }
        if (hAttr && computed.height === 'auto') {
          const h = Number.parseFloat(hAttr);
          if (Number.isFinite(h) && h > 0) computed.height = h;
        }
      }
    }

    stylesByNode.set(node.id, computed);
    for (const child of node.children) {
      walk(child, computed);
    }
  };

  walk(document);
  return { stylesByNode, allStylesheets };
}
