import type {
  ComputedStyle,
  DomNode,
  FindMatch,
  HitRegion,
  LayoutBox,
  Rect,
  TextLineBox,
} from './types';
import { getAttribute } from './nova-dom';

export type TextMeasureFn = (
  text: string,
  fontSize: number,
  fontWeight: number,
  fontStyle: 'normal' | 'italic',
  fontFamily: string
) => number;

/**
 * Deterministic fallback text width estimator used in headless/Node unit tests
 * when a browser Canvas2DContext is not attached.
 */
export const fallbackMeasureText: TextMeasureFn = (
  text,
  fontSize,
  fontWeight,
  _fontStyle,
  fontFamily
) => {
  const isMono = fontFamily.toLowerCase().includes('mono');
  const ratio = isMono ? 0.6 : fontWeight >= 600 ? 0.56 : 0.52;
  return text.length * fontSize * ratio;
};

interface InlineSpan {
  text: string;
  style: ComputedStyle;
  href?: string;
  domNodeId: number;
}

function isBlockLike(style: ComputedStyle, tagName?: string): boolean {
  if (tagName === 'img' || tagName === 'hr') return true;
  return (
    style.display === 'block' ||
    style.display === 'flex' ||
    style.display === 'list-item'
  );
}

function resolveUrlSafe(raw: string, baseUrl: string): string {
  try {
    if (raw.startsWith('nova://')) return raw;
    return new URL(raw, baseUrl).toString();
  } catch {
    return raw;
  }
}

function collectInlineSpans(
  node: DomNode,
  stylesByNode: Map<number, ComputedStyle>,
  baseUrl: string,
  inheritedHref?: string
): InlineSpan[] {
  const spans: InlineSpan[] = [];

  if (node.type === 'text') {
    const style = stylesByNode.get(node.id);
    if (!style || style.display === 'none') return spans;
    const raw = node.text ?? '';
    const text = style.whiteSpace === 'pre' ? raw : raw.replace(/\s+/g, ' ');
    if (text.length > 0) {
      spans.push({
        text,
        style,
        href: inheritedHref,
        domNodeId: node.id,
      });
    }
    return spans;
  }

  if (node.type === 'element') {
    const style = stylesByNode.get(node.id);
    if (!style || style.display === 'none') return spans;
    if (node.tagName === 'br') {
      spans.push({
        text: '\n',
        style,
        href: inheritedHref,
        domNodeId: node.id,
      });
      return spans;
    }
    const rawHref = node.tagName === 'a' ? getAttribute(node, 'href') : undefined;
    const nextHref = rawHref ? resolveUrlSafe(rawHref, baseUrl) : inheritedHref;

    for (const child of node.children) {
      spans.push(...collectInlineSpans(child, stylesByNode, baseUrl, nextHref));
    }
  }

  return spans;
}

function layoutInlineSpans(
  spans: InlineSpan[],
  startX: number,
  startY: number,
  maxWidth: number,
  textAlign: 'left' | 'center' | 'right',
  measure: TextMeasureFn
): { lines: TextLineBox[]; totalHeight: number } {
  const safeMaxWidth = Math.max(80, maxWidth);
  const rows: Array<{ items: TextLineBox[]; lineHeight: number; totalWidth: number }> = [];

  let currentRow: TextLineBox[] = [];
  let cursorX = 0;
  let currentLineHeight = 20;

  const pushRow = () => {
    if (currentRow.length === 0) return;
    // Trim trailing spaces on the last segment of a row
    const last = currentRow[currentRow.length - 1];
    if (last && last.text.endsWith(' ')) {
      const trimmed = last.text.trimEnd();
      last.text = trimmed;
      last.width = measure(
        trimmed,
        last.fontSize,
        last.fontWeight,
        last.fontStyle,
        last.fontFamily
      );
    }
    const totalWidth = currentRow.reduce((acc, item) => Math.max(acc, item.x + item.width), 0);
    rows.push({ items: currentRow, lineHeight: currentLineHeight, totalWidth });
    currentRow = [];
    cursorX = 0;
    currentLineHeight = 20;
  };

  for (const span of spans) {
    const lineHeight = Math.round(span.style.fontSize * span.style.lineHeight);

    if (span.style.whiteSpace === 'pre') {
      const preLines = span.text.split('\n');
      preLines.forEach((lineStr, idx) => {
        if (idx > 0) pushRow();
        if (lineStr.length > 0) {
          const w = measure(
            lineStr,
            span.style.fontSize,
            span.style.fontWeight,
            span.style.fontStyle,
            span.style.fontFamily
          );
          currentLineHeight = Math.max(currentLineHeight, lineHeight);
          currentRow.push({
            text: lineStr,
            x: cursorX,
            y: 0,
            width: w,
            height: lineHeight,
            baselineY: 0,
            color: span.style.color,
            fontSize: span.style.fontSize,
            fontWeight: span.style.fontWeight,
            fontStyle: span.style.fontStyle,
            fontFamily: span.style.fontFamily,
            underline: span.style.textDecoration === 'underline' || Boolean(span.href),
            href: span.href,
            domNodeId: span.domNodeId,
          });
          cursorX += w;
        }
      });
      continue;
    }

    if (span.text === '\n') {
      pushRow();
      continue;
    }

    // Tokenize into words preserving single spaces
    const words = span.text.match(/\S+\s*|\s+/g) ?? [];
    for (const rawWord of words) {
      let word = rawWord;
      if (cursorX === 0 && /^\s+$/.test(word)) continue;
      if (cursorX === 0) word = word.trimStart();
      if (!word) continue;

      const wordWidth = measure(
        word,
        span.style.fontSize,
        span.style.fontWeight,
        span.style.fontStyle,
        span.style.fontFamily
      );

      if (cursorX > 0 && cursorX + wordWidth > safeMaxWidth) {
        pushRow();
        word = word.trimStart();
        if (!word) continue;
      }

      const finalWidth = measure(
        word,
        span.style.fontSize,
        span.style.fontWeight,
        span.style.fontStyle,
        span.style.fontFamily
      );

      currentLineHeight = Math.max(currentLineHeight, lineHeight);

      // Merge adjacent words with identical style + href for cleaner display list
      const prev = currentRow[currentRow.length - 1];
      if (
        prev &&
        prev.href === span.href &&
        prev.color === span.style.color &&
        prev.fontSize === span.style.fontSize &&
        prev.fontWeight === span.style.fontWeight &&
        prev.fontStyle === span.style.fontStyle &&
        prev.fontFamily === span.style.fontFamily &&
        prev.underline === (span.style.textDecoration === 'underline' || Boolean(span.href))
      ) {
        prev.text += word;
        prev.width += finalWidth;
      } else {
        currentRow.push({
          text: word,
          x: cursorX,
          y: 0,
          width: finalWidth,
          height: lineHeight,
          baselineY: 0,
          color: span.style.color,
          fontSize: span.style.fontSize,
          fontWeight: span.style.fontWeight,
          fontStyle: span.style.fontStyle,
          fontFamily: span.style.fontFamily,
          underline: span.style.textDecoration === 'underline' || Boolean(span.href),
          href: span.href,
          domNodeId: span.domNodeId,
        });
      }
      cursorX += finalWidth;
    }
  }

  pushRow();

  const allLines: TextLineBox[] = [];
  let offsetY = 0;

  for (const row of rows) {
    let alignOffset = 0;
    if (textAlign === 'center') {
      alignOffset = Math.max(0, (safeMaxWidth - row.totalWidth) / 2);
    } else if (textAlign === 'right') {
      alignOffset = Math.max(0, safeMaxWidth - row.totalWidth);
    }

    for (const item of row.items) {
      allLines.push({
        ...item,
        x: startX + alignOffset + item.x,
        y: startY + offsetY,
        height: row.lineHeight,
        baselineY: startY + offsetY + Math.round(row.lineHeight * 0.78),
      });
    }
    offsetY += row.lineHeight;
  }

  return { lines: allLines, totalHeight: offsetY };
}

export interface LayoutResult {
  root: LayoutBox;
  hitRegions: HitRegion[];
  contentHeight: number;
  boxCount: number;
}

/**
 * Computes full layout geometry for the Nova DOM tree against a target viewport width.
 */
export function computeLayout(
  document: DomNode,
  stylesByNode: Map<number, ComputedStyle>,
  viewportWidth: number,
  baseUrl: string,
  measure: TextMeasureFn = fallbackMeasureText
): LayoutResult {
  let nextBoxId = 1;
  const hitRegions: HitRegion[] = [];

  // Find <body> or <html> or fallback to document
  const findBody = (node: DomNode): DomNode => {
    if (node.type === 'element' && node.tagName === 'body') return node;
    for (const child of node.children) {
      const found = findBody(child);
      if (found.tagName === 'body') return found;
    }
    return node;
  };

  const rootDom = findBody(document);

  const layoutNode = (
    node: DomNode,
    containerX: number,
    containerY: number,
    availableWidth: number,
    inheritedHref?: string
  ): LayoutBox | null => {
    const style = stylesByNode.get(node.id);
    if (!style || style.display === 'none') return null;

    const tagName = node.tagName ?? 'document';
    const rawHref = tagName === 'a' ? getAttribute(node, 'href') : undefined;
    const activeHref = rawHref ? resolveUrlSafe(rawHref, baseUrl) : inheritedHref;

    const marginTop = style.margin.top;
    const marginBottom = style.margin.bottom;
    const marginLeft = style.margin.left;
    const marginRight = style.margin.right;

    const borderTop = style.borderWidth.top;
    const borderRight = style.borderWidth.right;
    const borderBottom = style.borderWidth.bottom;
    const borderLeft = style.borderWidth.left;

    const padTop = style.padding.top;
    const padRight = style.padding.right;
    const padBottom = style.padding.bottom;
    const padLeft = style.padding.left;

    const horizontalChrome = borderLeft + borderRight + padLeft + padRight;

    // Resolve content width
    let outerWidth = Math.max(40, availableWidth - marginLeft - marginRight);
    if (style.width !== 'auto') {
      outerWidth = Math.min(outerWidth, style.width + horizontalChrome);
    }
    if (style.maxWidth !== 'none') {
      outerWidth = Math.min(outerWidth, style.maxWidth + horizontalChrome);
    }

    let boxX = containerX + marginLeft;
    if (style.marginAutoHorizontal && outerWidth < availableWidth) {
      boxX = containerX + Math.round((availableWidth - outerWidth) / 2);
    }
    const boxY = containerY + marginTop;

    const contentX = boxX + borderLeft + padLeft;
    const contentY = boxY + borderTop + padTop;
    const contentWidth = Math.max(20, outerWidth - horizontalChrome);

    const childrenBoxes: LayoutBox[] = [];
    const textLines: TextLineBox[] = [];
    let cursorY = contentY;

    // Special elements: <img> and <hr>
    if (tagName === 'img') {
      const srcAttr = getAttribute(node, 'src') ?? '';
      const resolvedSrc = srcAttr ? resolveUrlSafe(srcAttr, baseUrl) : '';
      const altText = getAttribute(node, 'alt') ?? 'Image';
      const imgW =
        style.width !== 'auto'
          ? Math.min(contentWidth, style.width)
          : Math.min(contentWidth, 420);
      const imgH = style.height !== 'auto' ? style.height : Math.round(imgW * 0.56);

      const contentRect: Rect = { x: contentX, y: contentY, width: imgW, height: imgH };
      const paddingRect: Rect = {
        x: boxX + borderLeft,
        y: boxY + borderTop,
        width: imgW + padLeft + padRight,
        height: imgH + padTop + padBottom,
      };
      const borderRect: Rect = {
        x: boxX,
        y: boxY,
        width: paddingRect.width + borderLeft + borderRight,
        height: paddingRect.height + borderTop + borderBottom,
      };
      const marginRect: Rect = {
        x: boxX - marginLeft,
        y: boxY - marginTop,
        width: borderRect.width + marginLeft + marginRight,
        height: borderRect.height + marginTop + marginBottom,
      };

      if (activeHref) {
        hitRegions.push({ rect: borderRect, href: activeHref, domNodeId: node.id, label: altText });
      }

      return {
        id: nextBoxId++,
        domNodeId: node.id,
        tagName,
        style,
        contentRect,
        paddingRect,
        borderRect,
        marginRect,
        textLines: [],
        href: activeHref,
        imageSrc: resolvedSrc,
        imageAlt: altText,
        children: [],
      };
    }

    if (tagName === 'hr') {
      const h = style.height !== 'auto' ? style.height : 1;
      const rect: Rect = { x: contentX, y: contentY, width: contentWidth, height: h };
      return {
        id: nextBoxId++,
        domNodeId: node.id,
        tagName,
        style,
        contentRect: rect,
        paddingRect: rect,
        borderRect: rect,
        marginRect: {
          x: boxX - marginLeft,
          y: boxY - marginTop,
          width: contentWidth + marginLeft + marginRight,
          height: h + marginTop + marginBottom,
        },
        textLines: [],
        children: [],
      };
    }

    // List bullet prefix for <li>
    const listPrefix: InlineSpan[] =
      style.display === 'list-item'
        ? [
            {
              text: '• ',
              style: { ...style, fontWeight: 700 },
              domNodeId: node.id,
            },
          ]
        : [];

    // Flex row container handling
    if (style.display === 'flex' && style.flexDirection === 'row') {
      const visibleElementChildren = node.children.filter((c) => {
        const cs = stylesByNode.get(c.id);
        return c.type === 'element' && cs && cs.display !== 'none';
      });
      if (visibleElementChildren.length > 0) {
        const gap = style.gap || 12;
        const count = visibleElementChildren.length;
        const itemWidth = Math.max(
          80,
          Math.floor((contentWidth - gap * (count - 1)) / count)
        );
        let maxChildHeight = 0;
        let flexX = contentX;

        for (const child of visibleElementChildren) {
          const childBox = layoutNode(child, flexX, cursorY, itemWidth, activeHref);
          if (childBox) {
            childrenBoxes.push(childBox);
            maxChildHeight = Math.max(maxChildHeight, childBox.marginRect.height);
            flexX += childBox.marginRect.width + gap;
          }
        }
        cursorY += maxChildHeight;
      }
    } else {
      // Standard Block + Inline mixed flow
      let pendingInlines: InlineSpan[] = [...listPrefix];

      const flushInlines = () => {
        if (pendingInlines.length === 0) return;
        const hasVisibleContent = pendingInlines.some((s) => s.text.trim().length > 0 || s.text === '\n');
        if (!hasVisibleContent) {
          pendingInlines = [];
          return;
        }
        const { lines, totalHeight } = layoutInlineSpans(
          pendingInlines,
          contentX,
          cursorY,
          contentWidth,
          style.textAlign,
          measure
        );
        textLines.push(...lines);
        for (const line of lines) {
          if (line.href) {
            hitRegions.push({
              rect: { x: line.x, y: line.y, width: line.width, height: line.height },
              href: line.href,
              domNodeId: line.domNodeId,
              label: line.text.trim(),
            });
          }
        }
        cursorY += totalHeight;
        pendingInlines = [];
      };

      for (const child of node.children) {
        if (child.type === 'text') {
          pendingInlines.push(...collectInlineSpans(child, stylesByNode, baseUrl, activeHref));
          continue;
        }
        if (child.type === 'element') {
          const childStyle = stylesByNode.get(child.id);
          if (!childStyle || childStyle.display === 'none') continue;
          if (isBlockLike(childStyle, child.tagName)) {
            flushInlines();
            const childBox = layoutNode(child, contentX, cursorY, contentWidth, activeHref);
            if (childBox) {
              childrenBoxes.push(childBox);
              cursorY = childBox.marginRect.y + childBox.marginRect.height;
            }
          } else {
            pendingInlines.push(...collectInlineSpans(child, stylesByNode, baseUrl, activeHref));
          }
        }
      }
      flushInlines();
    }

    const computedContentHeight =
      style.height !== 'auto'
        ? Math.max(style.height, cursorY - contentY)
        : Math.max(0, cursorY - contentY);

    const contentRect: Rect = {
      x: contentX,
      y: contentY,
      width: contentWidth,
      height: computedContentHeight,
    };
    const paddingRect: Rect = {
      x: boxX + borderLeft,
      y: boxY + borderTop,
      width: contentWidth + padLeft + padRight,
      height: computedContentHeight + padTop + padBottom,
    };
    const borderRect: Rect = {
      x: boxX,
      y: boxY,
      width: paddingRect.width + borderLeft + borderRight,
      height: paddingRect.height + borderTop + borderBottom,
    };
    const marginRect: Rect = {
      x: boxX - marginLeft,
      y: boxY - marginTop,
      width: borderRect.width + marginLeft + marginRight,
      height: borderRect.height + marginTop + marginBottom,
    };

    return {
      id: nextBoxId++,
      domNodeId: node.id,
      tagName,
      style,
      contentRect,
      paddingRect,
      borderRect,
      marginRect,
      textLines,
      href: activeHref,
      children: childrenBoxes,
    };
  };

  const root =
    layoutNode(rootDom, 0, 0, Math.max(320, viewportWidth)) ??
    ({
      id: 0,
      domNodeId: 0,
      tagName: 'body',
      style: stylesByNode.get(rootDom.id)!,
      contentRect: { x: 0, y: 0, width: viewportWidth, height: 200 },
      paddingRect: { x: 0, y: 0, width: viewportWidth, height: 200 },
      borderRect: { x: 0, y: 0, width: viewportWidth, height: 200 },
      marginRect: { x: 0, y: 0, width: viewportWidth, height: 200 },
      textLines: [],
      children: [],
    } as LayoutBox);

  return {
    root,
    hitRegions,
    contentHeight: Math.max(root.marginRect.height + 64, 480),
    boxCount: nextBoxId - 1,
  };
}

/**
 * Finds text matches across laid-out TextLineBoxes for canvas Find-in-Page highlighting.
 */
export function findTextInLayout(root: LayoutBox, query: string): FindMatch[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const matches: FindMatch[] = [];
  let index = 0;

  const walk = (box: LayoutBox) => {
    for (const line of box.textLines) {
      const lower = line.text.toLowerCase();
      let pos = 0;
      while ((pos = lower.indexOf(q, pos)) !== -1) {
        const charWidth = line.text.length > 0 ? line.width / line.text.length : 8;
        matches.push({
          index: index++,
          text: line.text.slice(pos, pos + q.length),
          rect: {
            x: line.x + pos * charWidth,
            y: line.y + 2,
            width: Math.max(12, q.length * charWidth),
            height: Math.max(14, line.height - 4),
          },
        });
        pos += q.length;
      }
    }
    for (const child of box.children) walk(child);
  };

  walk(root);
  return matches;
}

export function hitTestLink(hitRegions: HitRegion[], x: number, y: number): HitRegion | null {
  for (let i = hitRegions.length - 1; i >= 0; i--) {
    const r = hitRegions[i].rect;
    if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
      return hitRegions[i];
    }
  }
  return null;
}
