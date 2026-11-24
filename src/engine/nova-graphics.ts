import type { DisplayCommand, FindMatch, HitRegion, LayoutBox, Rect } from './types';

function formatCanvasFont(
  fontStyle: 'normal' | 'italic',
  fontWeight: number,
  fontSize: number,
  fontFamily: string
): string {
  const stylePrefix = fontStyle === 'italic' ? 'italic ' : '';
  return `${stylePrefix}${fontWeight} ${fontSize}px ${fontFamily}`;
}

/**
 * Traverses the Nova Layout Tree in paint order and emits a flat Display List
 * of GPU/Canvas rasterization primitives.
 */
export function buildDisplayList(root: LayoutBox): DisplayCommand[] {
  const commands: DisplayCommand[] = [];

  const paintBox = (box: LayoutBox) => {
    const { style, borderRect } = box;

    // 1. Background fill
    if (
      style.backgroundColor &&
      style.backgroundColor !== 'transparent' &&
      borderRect.width > 0 &&
      borderRect.height > 0
    ) {
      commands.push({
        kind: 'FillRect',
        rect: borderRect,
        color: style.backgroundColor,
        radius: style.borderRadius,
        opacity: style.opacity,
      });
    }

    // 2. Borders
    const bw = style.borderWidth;
    if (style.borderColor && style.borderColor !== 'transparent') {
      if (bw.top > 0 && bw.top === bw.right && bw.top === bw.bottom && bw.top === bw.left) {
        commands.push({
          kind: 'StrokeRect',
          rect: borderRect,
          color: style.borderColor,
          lineWidth: bw.top,
          radius: style.borderRadius,
        });
      } else {
        if (bw.top > 0) {
          commands.push({
            kind: 'DrawLine',
            x1: borderRect.x,
            y1: borderRect.y,
            x2: borderRect.x + borderRect.width,
            y2: borderRect.y,
            color: style.borderColor,
            lineWidth: bw.top,
          });
        }
        if (bw.bottom > 0) {
          commands.push({
            kind: 'DrawLine',
            x1: borderRect.x,
            y1: borderRect.y + borderRect.height,
            x2: borderRect.x + borderRect.width,
            y2: borderRect.y + borderRect.height,
            color: style.borderColor,
            lineWidth: bw.bottom,
          });
        }
      }
    }

    // 3. Images
    if (box.tagName === 'img' && box.imageSrc !== undefined) {
      commands.push({
        kind: 'DrawImage',
        rect: box.contentRect,
        src: box.imageSrc,
        alt: box.imageAlt ?? 'Image',
      });
    }

    // 4. Inline text lines & underlines
    for (const line of box.textLines) {
      commands.push({
        kind: 'DrawText',
        text: line.text,
        x: line.x,
        y: line.baselineY,
        color: line.color,
        font: formatCanvasFont(line.fontStyle, line.fontWeight, line.fontSize, line.fontFamily),
        fontSize: line.fontSize,
      });
      if (line.underline) {
        commands.push({
          kind: 'DrawLine',
          x1: line.x,
          y1: line.baselineY + 2.5,
          x2: line.x + line.width,
          y2: line.baselineY + 2.5,
          color: line.color,
          lineWidth: 1,
        });
      }
    }

    // 5. Child layout boxes
    for (const child of box.children) {
      paintBox(child);
    }
  };

  paintBox(root);
  return commands;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  radius = 0
): void {
  const r = Math.min(radius, rect.width / 2, rect.height / 2);
  ctx.beginPath();
  if (r <= 0) {
    ctx.rect(rect.x, rect.y, rect.width, rect.height);
    return;
  }
  ctx.moveTo(rect.x + r, rect.y);
  ctx.lineTo(rect.x + rect.width - r, rect.y);
  ctx.quadraticCurveTo(rect.x + rect.width, rect.y, rect.x + rect.width, rect.y + r);
  ctx.lineTo(rect.x + rect.width, rect.y + rect.height - r);
  ctx.quadraticCurveTo(
    rect.x + rect.width,
    rect.y + rect.height,
    rect.x + rect.width - r,
    rect.y + rect.height
  );
  ctx.lineTo(rect.x + r, rect.y + rect.height);
  ctx.quadraticCurveTo(rect.x, rect.y + rect.height, rect.x, rect.y + rect.height - r);
  ctx.lineTo(rect.x, rect.y + r);
  ctx.quadraticCurveTo(rect.x, rect.y, rect.x + r, rect.y);
  ctx.closePath();
}

export interface RasterizeOptions {
  scrollY: number;
  zoom: number;
  viewportWidth: number;
  viewportHeight: number;
  hoveredLink: HitRegion | null;
  findMatches: FindMatch[];
  activeMatchIndex: number;
  loadedImages: Map<string, HTMLImageElement>;
  pageBackground?: string;
}

/**
 * Nova Graphics Canvas 2D Software/GPU Compositor:
 * Rasterizes the Display List directly onto an HTML5 Canvas rendering surface.
 * Websites are NEVER rendered through an iframe or browser DOM injection.
 */
export function rasterizeDisplayList(
  ctx: CanvasRenderingContext2D,
  commands: DisplayCommand[],
  options: RasterizeOptions
): void {
  const {
    scrollY,
    zoom,
    viewportWidth,
    viewportHeight,
    hoveredLink,
    findMatches,
    activeMatchIndex,
    loadedImages,
    pageBackground = '#FFFFFF',
  } = options;

  ctx.save();
  ctx.fillStyle = pageBackground;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  ctx.scale(zoom, zoom);
  ctx.translate(0, -scrollY);

  const visibleTop = scrollY - 80;
  const visibleBottom = scrollY + viewportHeight / zoom + 80;

  // Draw Find-in-Page highlights underneath text
  for (const m of findMatches) {
    if (m.rect.y + m.rect.height < visibleTop || m.rect.y > visibleBottom) continue;
    ctx.fillStyle =
      m.index === activeMatchIndex ? 'rgba(217, 119, 6, 0.45)' : 'rgba(250, 204, 21, 0.35)';
    ctx.fillRect(m.rect.x - 1, m.rect.y, m.rect.width + 2, m.rect.height);
  }

  // Hover highlight under active link hit-box
  if (hoveredLink) {
    ctx.fillStyle = 'rgba(15, 76, 129, 0.08)';
    drawRoundedRectPath(
      ctx,
      {
        x: hoveredLink.rect.x - 3,
        y: hoveredLink.rect.y,
        width: hoveredLink.rect.width + 6,
        height: hoveredLink.rect.height,
      },
      3
    );
    ctx.fill();
  }

  for (const cmd of commands) {
    if (cmd.kind === 'FillRect') {
      if (cmd.rect.y + cmd.rect.height < visibleTop || cmd.rect.y > visibleBottom) continue;
      ctx.save();
      if (cmd.opacity !== undefined && cmd.opacity < 1) ctx.globalAlpha = cmd.opacity;
      ctx.fillStyle = cmd.color;
      drawRoundedRectPath(ctx, cmd.rect, cmd.radius ?? 0);
      ctx.fill();
      ctx.restore();
    } else if (cmd.kind === 'StrokeRect') {
      if (cmd.rect.y + cmd.rect.height < visibleTop || cmd.rect.y > visibleBottom) continue;
      ctx.save();
      ctx.strokeStyle = cmd.color;
      ctx.lineWidth = cmd.lineWidth;
      drawRoundedRectPath(ctx, cmd.rect, cmd.radius ?? 0);
      ctx.stroke();
      ctx.restore();
    } else if (cmd.kind === 'DrawLine') {
      if (Math.max(cmd.y1, cmd.y2) < visibleTop || Math.min(cmd.y1, cmd.y2) > visibleBottom) {
        continue;
      }
      ctx.save();
      ctx.strokeStyle = cmd.color;
      ctx.lineWidth = cmd.lineWidth;
      ctx.beginPath();
      ctx.moveTo(cmd.x1, cmd.y1);
      ctx.lineTo(cmd.x2, cmd.y2);
      ctx.stroke();
      ctx.restore();
    } else if (cmd.kind === 'DrawText') {
      if (cmd.y + cmd.fontSize < visibleTop || cmd.y - cmd.fontSize * 1.5 > visibleBottom) {
        continue;
      }
      ctx.fillStyle = cmd.color;
      ctx.font = cmd.font;
      ctx.fillText(cmd.text, cmd.x, cmd.y);
    } else if (cmd.kind === 'DrawImage') {
      if (cmd.rect.y + cmd.rect.height < visibleTop || cmd.rect.y > visibleBottom) continue;
      const img = loadedImages.get(cmd.src);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        drawRoundedRectPath(ctx, cmd.rect, 6);
        ctx.clip();
        ctx.drawImage(img, cmd.rect.x, cmd.rect.y, cmd.rect.width, cmd.rect.height);
        ctx.restore();
      } else {
        // Architectural image frame fallback while decoding or when blocked
        ctx.save();
        ctx.fillStyle = '#F2F2EF';
        drawRoundedRectPath(ctx, cmd.rect, 6);
        ctx.fill();
        ctx.strokeStyle = '#D8D8D4';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#5F5F5A';
        ctx.font = '500 13px "DM Sans", sans-serif';
        ctx.fillText(
          `[Image: ${cmd.alt || 'Resource'}]`,
          cmd.rect.x + 14,
          cmd.rect.y + Math.min(28, cmd.rect.height / 2 + 5)
        );
        ctx.restore();
      }
    }
  }

  ctx.restore();
}
