import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { DomNode, LayoutBox, RenderedDocument } from '../engine/types';

interface EngineInspectorProps {
  doc: RenderedDocument | null;
  onClose: () => void;
}

type InspectorTab = 'dom' | 'styles' | 'layout' | 'display' | 'network';

function DomTreeBranch({
  node,
  depth,
  selectedId,
  onSelect,
}: {
  node: DomNode;
  depth: number;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  if (node.type === 'text') {
    const snippet = (node.text ?? '').replace(/\s+/g, ' ').trim();
    if (!snippet) return null;
    return (
      <div
        style={{ paddingLeft: `${depth * 14}px` }}
        className="py-0.5 text-xs font-mono text-[#5F5F5A] dark:text-[#949BA6] truncate"
      >
        "{snippet.slice(0, 72)}{snippet.length > 72 ? '…' : ''}"
      </div>
    );
  }

  const isSelected = selectedId === node.id;
  const attrSummary = node.attributes
    ? Object.entries(node.attributes)
        .slice(0, 3)
        .map(([k, v]) => `${k}="${v.slice(0, 28)}"`)
        .join(' ')
    : '';

  return (
    <div>
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        style={{ paddingLeft: `${depth * 14}px` }}
        className={`w-full text-left py-0.5 pr-2 text-xs font-mono truncate transition-colors ${
          isSelected
            ? 'bg-[#0F4C81]/10 text-[#0F4C81] dark:bg-[#4D94D4]/15 dark:text-[#7BB4E8]'
            : 'text-[#141413] dark:text-[#E2E6EC] hover:bg-[#F1F1EE] dark:hover:bg-[#1C2026]'
        }`}
      >
        {node.type === 'document'
          ? '#document'
          : `<${node.tagName}${attrSummary ? ' ' + attrSummary : ''}>`}
      </button>
      {node.children.map((child) => (
        <DomTreeBranch
          key={child.id}
          node={child}
          depth={depth + 1}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

function flattenLayoutBoxes(box: LayoutBox, out: LayoutBox[] = []): LayoutBox[] {
  out.push(box);
  for (const child of box.children) {
    flattenLayoutBoxes(child, out);
  }
  return out;
}

export const EngineInspector: React.FC<EngineInspectorProps> = ({ doc, onClose }) => {
  const [tab, setTab] = useState<InspectorTab>('dom');
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'dom', label: 'DOM' },
    { id: 'styles', label: 'Styles' },
    { id: 'layout', label: 'Layout' },
    { id: 'display', label: 'Display List' },
    { id: 'network', label: 'Network' },
  ];

  const activeNodeId = selectedNodeId ?? doc?.layoutRoot.domNodeId ?? null;
  const activeStyle = activeNodeId !== null && doc ? doc.stylesByNode.get(activeNodeId) : null;
  const flatBoxes = doc ? flattenLayoutBoxes(doc.layoutRoot) : [];

  return (
    <aside
      aria-label="Nova Engine Inspector"
      className="w-full lg:w-[400px] xl:w-[440px] shrink-0 h-full flex flex-col border-l border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#15181C]"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#E2E2DF] dark:border-[#262B33]">
        <span
          className="text-xs font-semibold text-[#141413] dark:text-[#F2F4F7]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Engine Pipeline Inspector
        </span>
        <button
          type="button"
          aria-label="Close Engine Inspector"
          onClick={onClose}
          className="p-1 text-[#5F5F5A] hover:text-[#141413] dark:text-[#949BA6] dark:hover:text-white rounded"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Pipeline timing strip (real measured metrics from the current page render) */}
      {doc && (
        <div className="grid grid-cols-5 border-b border-[#E2E2DF] dark:border-[#262B33] bg-white dark:bg-[#121417] text-center">
          <div className="py-2 px-1 border-r border-[#E2E2DF] dark:border-[#262B33]">
            <div className="text-[11px] text-[#5F5F5A] dark:text-[#949BA6]">Net</div>
            <div className="text-xs font-mono tabular-nums font-medium text-[#141413] dark:text-[#F2F4F7]">
              {doc.metrics.networkMs}ms
            </div>
          </div>
          <div className="py-2 px-1 border-r border-[#E2E2DF] dark:border-[#262B33]">
            <div className="text-[11px] text-[#5F5F5A] dark:text-[#949BA6]">HTML</div>
            <div className="text-xs font-mono tabular-nums font-medium text-[#141413] dark:text-[#F2F4F7]">
              {doc.metrics.htmlParseMs}ms
            </div>
          </div>
          <div className="py-2 px-1 border-r border-[#E2E2DF] dark:border-[#262B33]">
            <div className="text-[11px] text-[#5F5F5A] dark:text-[#949BA6]">CSS</div>
            <div className="text-xs font-mono tabular-nums font-medium text-[#141413] dark:text-[#F2F4F7]">
              {doc.metrics.styleComputeMs}ms
            </div>
          </div>
          <div className="py-2 px-1 border-r border-[#E2E2DF] dark:border-[#262B33]">
            <div className="text-[11px] text-[#5F5F5A] dark:text-[#949BA6]">Layout</div>
            <div className="text-xs font-mono tabular-nums font-medium text-[#141413] dark:text-[#F2F4F7]">
              {doc.metrics.layoutMs}ms
            </div>
          </div>
          <div className="py-2 px-1">
            <div className="text-[11px] text-[#5F5F5A] dark:text-[#949BA6]">Paint</div>
            <div className="text-xs font-mono tabular-nums font-medium text-[#141413] dark:text-[#F2F4F7]">
              {doc.metrics.paintMs}ms
            </div>
          </div>
        </div>
      )}

      {/* Segmented Inspector Tabs */}
      <div
        role="tablist"
        aria-label="Inspector stages"
        className="flex items-center gap-1 px-3 py-2 border-b border-[#E2E2DF] dark:border-[#262B33] overflow-x-auto"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-white dark:bg-[#232830] text-[#141413] dark:text-[#F2F4F7] shadow-xs'
                : 'text-[#5F5F5A] dark:text-[#949BA6] hover:text-[#141413] dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-3">
        {!doc ? (
          <p className="text-xs text-[#5F5F5A] dark:text-[#949BA6] p-2">
            Navigate to a page to inspect live Nova Engine stages.
          </p>
        ) : tab === 'dom' ? (
          <div>
            <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-2">
              {doc.metrics.domNodeCount} DOM nodes · Click a node to inspect computed style
            </div>
            <div className="bg-white dark:bg-[#0E1012] border border-[#E2E2DF] dark:border-[#262B33] rounded-lg p-2 overflow-x-auto">
              <DomTreeBranch
                node={doc.document}
                depth={0}
                selectedId={activeNodeId}
                onSelect={(id) => {
                  setSelectedNodeId(id);
                }}
              />
            </div>
          </div>
        ) : tab === 'styles' ? (
          <div className="space-y-3">
            <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
              {doc.stylesheets.length} stylesheets · {doc.metrics.cssRuleCount} rules · Node #{activeNodeId}
            </div>
            {activeStyle && (
              <div className="bg-white dark:bg-[#0E1012] border border-[#E2E2DF] dark:border-[#262B33] rounded-lg divide-y divide-[#EFEFED] dark:divide-[#1F242C]">
                {[
                  ['display', activeStyle.display],
                  ['color', activeStyle.color],
                  ['background-color', activeStyle.backgroundColor],
                  ['font-size', `${activeStyle.fontSize}px`],
                  ['font-weight', String(activeStyle.fontWeight)],
                  ['font-family', activeStyle.fontFamily],
                  ['line-height', String(activeStyle.lineHeight)],
                  ['text-align', activeStyle.textAlign],
                  [
                    'margin',
                    `${activeStyle.margin.top} ${activeStyle.margin.right} ${activeStyle.margin.bottom} ${activeStyle.margin.left}px`,
                  ],
                  [
                    'padding',
                    `${activeStyle.padding.top} ${activeStyle.padding.right} ${activeStyle.padding.bottom} ${activeStyle.padding.left}px`,
                  ],
                  ['border-radius', `${activeStyle.borderRadius}px`],
                ].map(([prop, val]) => (
                  <div
                    key={prop}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-mono"
                  >
                    <span className="text-[#5F5F5A] dark:text-[#949BA6]">{prop}</span>
                    <span className="text-[#141413] dark:text-[#F2F4F7] truncate max-w-[200px]">
                      {val}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === 'layout' ? (
          <div className="space-y-2">
            <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
              {doc.metrics.layoutBoxCount} layout boxes · {doc.hitRegions.length} clickable link hit-regions · Content height {Math.round(doc.contentHeight)}px
            </div>
            <div className="bg-white dark:bg-[#0E1012] border border-[#E2E2DF] dark:border-[#262B33] rounded-lg divide-y divide-[#EFEFED] dark:divide-[#1F242C]">
              {flatBoxes.slice(0, 60).map((b) => (
                <div key={b.id} className="px-3 py-1.5 text-xs font-mono flex items-center justify-between gap-2">
                  <span className="text-[#141413] dark:text-[#E2E6EC] truncate">
                    &lt;{b.tagName}&gt; ({b.style.display})
                  </span>
                  <span className="text-[#5F5F5A] dark:text-[#949BA6] tabular-nums shrink-0">
                    {Math.round(b.borderRect.x)},{Math.round(b.borderRect.y)} ·{' '}
                    {Math.round(b.borderRect.width)}×{Math.round(b.borderRect.height)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : tab === 'display' ? (
          <div className="space-y-2">
            <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
              {doc.metrics.displayCommandCount} Display List primitives rasterized to Canvas
            </div>
            <div className="bg-white dark:bg-[#0E1012] border border-[#E2E2DF] dark:border-[#262B33] rounded-lg divide-y divide-[#EFEFED] dark:divide-[#1F242C]">
              {doc.displayList.slice(0, 80).map((cmd, idx) => (
                <div key={idx} className="px-3 py-1.5 text-xs font-mono text-[#141413] dark:text-[#D5DBE3] truncate">
                  <span className="text-[#0F4C81] dark:text-[#6AAAE6] font-medium mr-2">
                    {cmd.kind}
                  </span>
                  {cmd.kind === 'DrawText' && (
                    <span>
                      ({Math.round(cmd.x)}, {Math.round(cmd.y)}) "{cmd.text.slice(0, 34)}"
                    </span>
                  )}
                  {(cmd.kind === 'FillRect' || cmd.kind === 'StrokeRect') && (
                    <span>
                      {Math.round(cmd.rect.x)},{Math.round(cmd.rect.y)} {Math.round(cmd.rect.width)}×
                      {Math.round(cmd.rect.height)} {cmd.color}
                    </span>
                  )}
                  {cmd.kind === 'DrawLine' && (
                    <span>
                      ({Math.round(cmd.x1)},{Math.round(cmd.y1)})→({Math.round(cmd.x2)},{Math.round(cmd.y2)})
                    </span>
                  )}
                  {cmd.kind === 'DrawImage' && (
                    <span>
                      {Math.round(cmd.rect.width)}×{Math.round(cmd.rect.height)} {cmd.alt}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
              {doc.resources.length} network transactions · {doc.tls.protocol ?? 'Plain'}
            </div>
            <div className="bg-white dark:bg-[#0E1012] border border-[#E2E2DF] dark:border-[#262B33] rounded-lg divide-y divide-[#EFEFED] dark:divide-[#1F242C]">
              {doc.resources.map((res) => (
                <div key={res.id} className="px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="font-mono font-medium text-[#141413] dark:text-[#F2F4F7] uppercase">
                      {res.kind} · {res.status || res.outcome}
                    </span>
                    <span className="font-mono tabular-nums text-[#5F5F5A] dark:text-[#949BA6]">
                      {(res.bytes / 1024).toFixed(1)} KB · {res.durationMs}ms
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#5F5F5A] dark:text-[#949BA6] truncate">
                    {res.url}
                  </div>
                  {res.reason && (
                    <div className="text-[11px] text-[#B91C1C] dark:text-[#F87171] mt-0.5">
                      {res.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
