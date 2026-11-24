import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  RotateCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  FindMatch,
  HitRegion,
  NavigationError,
  RenderedDocument,
} from '../engine/types';
import { rasterizeDisplayList } from '../engine/nova-graphics';
import { findTextInLayout, hitTestLink } from '../engine/nova-layout';

interface NovaCanvasViewportProps {
  doc: RenderedDocument | null;
  loading: boolean;
  error: NavigationError | null;
  zoom: number;
  findOpen: boolean;
  onCloseFind: () => void;
  onNavigate: (url: string) => void;
  onViewportWidthChange: (width: number) => void;
  onSwitchToStandardRouting?: () => void;
  onRetry: () => void;
}

export const NovaCanvasViewport: React.FC<NovaCanvasViewportProps> = ({
  doc,
  loading,
  error,
  zoom,
  findOpen,
  onCloseFind,
  onNavigate,
  onViewportWidthChange,
  onSwitchToStandardRouting,
  onRetry,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const [viewportSize, setViewportSize] = useState({ width: 960, height: 640 });
  const [scrollY, setScrollY] = useState(0);
  const [hoveredLink, setHoveredLink] = useState<HitRegion | null>(null);
  const [imageVersion, setImageVersion] = useState(0);
  const [findQuery, setFindQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  // Reset scroll when navigating to a new document URL
  useEffect(() => {
    setScrollY(0);
    setHoveredLink(null);
  }, [doc?.url]);

  // Observe container resize and notify Nova Layout engine for reflow
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));
      setViewportSize({ width: w, height: h });
      onViewportWidthChange(Math.floor(w / zoom));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [onViewportWidthChange, zoom]);

  // Decode fetched images into HTMLImageElement cache for Canvas compositing
  useEffect(() => {
    if (!doc) return;
    const map = loadedImagesRef.current;
    let cancelled = false;

    for (const [src, dataUri] of doc.images.entries()) {
      if (map.has(src)) continue;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (!cancelled) setImageVersion((v) => v + 1);
      };
      img.src = dataUri;
      map.set(src, img);
    }

    return () => {
      cancelled = true;
    };
  }, [doc]);

  // Compute Find-in-Page matches from Nova Layout text lines
  const findMatches: FindMatch[] = React.useMemo(() => {
    if (!doc || !findOpen || !findQuery.trim()) return [];
    return findTextInLayout(doc.layoutRoot, findQuery);
  }, [doc, findOpen, findQuery]);

  useEffect(() => {
    setActiveMatchIndex(0);
  }, [findQuery, doc?.url]);

  const maxScrollY = doc
    ? Math.max(0, doc.contentHeight - viewportSize.height / zoom)
    : 0;

  // Scroll active Find-in-Page match into view
  useEffect(() => {
    if (findMatches.length > 0 && findMatches[activeMatchIndex]) {
      const targetY = Math.max(0, findMatches[activeMatchIndex].rect.y - 120);
      setScrollY(Math.min(maxScrollY, targetY));
    }
  }, [activeMatchIndex, findMatches, maxScrollY]);

  // Rasterize Nova Graphics Display List directly onto HTML5 Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !doc) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = viewportSize;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.save();
    ctx.scale(dpr, dpr);

    const bodyBg =
      doc.layoutRoot.style.backgroundColor &&
      doc.layoutRoot.style.backgroundColor !== 'transparent'
        ? doc.layoutRoot.style.backgroundColor
        : '#FFFFFF';

    rasterizeDisplayList(ctx, doc.displayList, {
      scrollY,
      zoom,
      viewportWidth: width,
      viewportHeight: height,
      hoveredLink,
      findMatches,
      activeMatchIndex,
      loadedImages: loadedImagesRef.current,
      pageBackground: bodyBg,
    });

    ctx.restore();
  }, [doc, viewportSize, scrollY, zoom, hoveredLink, findMatches, activeMatchIndex, imageVersion]);

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    e.preventDefault();
    setScrollY((prev) => Math.max(0, Math.min(maxScrollY, prev + e.deltaY / zoom)));
  };

  const getDocumentPoint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom + scrollY;
    return { x, y };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    const { x, y } = getDocumentPoint(e);
    const hit = hitTestLink(doc.hitRegions, x, y);
    if (hit?.href !== hoveredLink?.href || hit?.domNodeId !== hoveredLink?.domNodeId) {
      setHoveredLink(hit);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    const { x, y } = getDocumentPoint(e);
    const hit = hitTestLink(doc.hitRegions, x, y);
    if (hit) {
      onNavigate(hit.href);
    }
  };

  const scrollProgress = maxScrollY > 0 ? scrollY / maxScrollY : 0;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full overflow-hidden bg-white dark:bg-[#121417]"
      data-testid="nova-viewport-container"
    >
      {/* Top hairline progress indicator during active network fetch */}
      {loading && (
        <div
          role="progressbar"
          aria-label="Loading page"
          className="absolute top-0 left-0 right-0 h-0.5 bg-[#0F4C81]/20 z-20 overflow-hidden"
        >
          <div className="h-full w-1/3 bg-[#0F4C81] dark:bg-[#4D94D4] animate-pulse" />
        </div>
      )}

      {/* Find-in-Page floating bar */}
      {findOpen && (
        <div className="absolute top-3 right-5 z-20 flex items-center gap-2 bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-lg px-3 py-1.5 shadow-sm">
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find in page..."
            aria-label="Find text in page"
            autoFocus
            className="w-44 text-xs bg-transparent text-[#141413] dark:text-[#F2F4F7] placeholder:text-[#787872] focus:outline-none"
          />
          <span className="text-xs font-mono tabular-nums text-[#5F5F5A] dark:text-[#949BA6]">
            {findMatches.length > 0 ? `${activeMatchIndex + 1}/${findMatches.length}` : '0/0'}
          </span>
          <button
            type="button"
            aria-label="Previous find match"
            disabled={findMatches.length === 0}
            onClick={() =>
              setActiveMatchIndex((i) => (i - 1 + findMatches.length) % findMatches.length)
            }
            className="p-1 text-[#5F5F5A] hover:text-[#141413] dark:text-[#949BA6] dark:hover:text-white disabled:opacity-40"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Next find match"
            disabled={findMatches.length === 0}
            onClick={() => setActiveMatchIndex((i) => (i + 1) % findMatches.length)}
            className="p-1 text-[#5F5F5A] hover:text-[#141413] dark:text-[#949BA6] dark:hover:text-white disabled:opacity-40"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Close find bar"
            onClick={() => {
              setFindQuery('');
              onCloseFind();
            }}
            className="p-1 text-[#5F5F5A] hover:text-[#141413] dark:text-[#949BA6] dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error / Fail-Closed Routing Guard View */}
      {error ? (
        <div
          role="alert"
          className="h-full w-full flex items-center justify-center p-8 bg-[#F7F7F5] dark:bg-[#0E1012]"
        >
          <div className="max-w-lg w-full bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl p-7">
            <div className="flex items-center gap-3 mb-3">
              {error.failClosed ? (
                <ShieldAlert className="w-5 h-5 text-[#B91C1C] shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0" />
              )}
              <h2
                className="text-lg font-semibold text-[#141413] dark:text-[#F2F4F7]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {error.title}
              </h2>
            </div>

            <p className="text-xs font-mono text-[#5F5F5A] dark:text-[#949BA6] mb-3 break-all">
              {error.code} · {error.url}
            </p>
            <p className="text-sm text-[#3F3F3A] dark:text-[#C5CCD6] leading-relaxed mb-6">
              {error.message}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {error.failClosed && onSwitchToStandardRouting && (
                <button
                  type="button"
                  onClick={onSwitchToStandardRouting}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C81] text-white hover:bg-[#0C3D68] transition-colors whitespace-nowrap"
                >
                  Switch to Encrypted Standard
                </button>
              )}
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-[#E2E2DF] dark:border-[#262B33] text-[#141413] dark:text-[#F2F4F7] hover:bg-[#F7F7F5] dark:hover:bg-[#1C2026] transition-colors whitespace-nowrap"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => onNavigate('nova://start')}
                className="px-4 py-2 text-xs font-medium rounded-lg text-[#5F5F5A] dark:text-[#949BA6] hover:text-[#141413] dark:hover:text-white transition-colors whitespace-nowrap"
              >
                Return to Start
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Nova Graphics Native Canvas Surface */}
          <canvas
            ref={canvasRef}
            data-testid="nova-canvas-viewport"
            data-rendered-url={doc?.url ?? ''}
            data-display-commands={doc?.displayList.length ?? 0}
            onWheel={handleWheel}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredLink(null)}
            onClick={handleClick}
            className={`block w-full h-full ${hoveredLink ? 'cursor-pointer' : 'cursor-default'}`}
          />

          {/* Subtle vertical scrollbar indicator */}
          {maxScrollY > 12 && (
            <div className="absolute top-2 bottom-2 right-1.5 w-1.5 pointer-events-none">
              <div
                className="w-full rounded-full bg-[#141413]/20 dark:bg-white/20"
                style={{
                  height: `${Math.max(
                    32,
                    ((viewportSize.height / zoom) / (doc?.contentHeight ?? 1)) *
                      (viewportSize.height - 16)
                  )}px`,
                  transform: `translateY(${
                    scrollProgress *
                    (viewportSize.height -
                      16 -
                      Math.max(
                        32,
                        ((viewportSize.height / zoom) / (doc?.contentHeight ?? 1)) *
                          (viewportSize.height - 16)
                      ))
                  }px)`,
                }}
              />
            </div>
          )}

          {/* Quiet link destination preview on hover */}
          {hoveredLink && (
            <div className="absolute bottom-2 left-3 z-10 max-w-md truncate bg-[#141413]/90 text-white text-xs font-mono px-2.5 py-1 rounded pointer-events-none">
              {hoveredLink.href}
            </div>
          )}

          {/* Accessible non-visual semantic mirror for keyboard / assistive navigation of canvas links */}
          {doc && doc.hitRegions.length > 0 && (
            <nav aria-label="Rendered page links" className="sr-only">
              <ul>
                {doc.hitRegions.map((region, idx) => (
                  <li key={`${region.domNodeId}-${idx}`}>
                    <button type="button" onClick={() => onNavigate(region.href)}>
                      {region.label || region.href}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </>
      )}
    </div>
  );
};
