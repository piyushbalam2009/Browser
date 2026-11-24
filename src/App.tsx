import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Clock,
  Code2,
  FolderGit2,
  Globe,
  Lock,
  Pin,
  Plus,
  RotateCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import type {
  BrowserBookmark,
  NavigationError,
  RenderedDocument,
  RoutingMode,
} from './engine/types';
import { executeNavigationPipeline, reflowRenderedDocument } from './engine/nova-core';
import {
  auditZeroHistoryPersistence,
  DEFAULT_USER_BOOKMARKS,
  MemoryNavigationStack,
} from './engine/nova-storage';
import { NovaCanvasViewport } from './components/NovaCanvasViewport';
import { EngineInspector } from './components/EngineInspector';
import { PrivacyRoutingView } from './components/PrivacyRoutingView';
import { ZeroHistoryView } from './components/ZeroHistoryView';
import { BookmarksView } from './components/BookmarksView';
import { RepositoryView } from './components/RepositoryView';
import { SettingsView, type BrowserSettings } from './components/SettingsView';

type RailSection = 'browser' | 'bookmarks' | 'history' | 'privacy' | 'repo' | 'settings';
type WorkspaceName = 'Default' | 'Research' | 'Audit';

interface BrowserTabState {
  id: string;
  workspace: WorkspaceName;
  pinned: boolean;
  addressInput: string;
  doc: RenderedDocument | null;
  loading: boolean;
  error: NavigationError | null;
  stack: MemoryNavigationStack;
}

function createInitialTab(id: string, workspace: WorkspaceName, initialUrl: string): BrowserTabState {
  return {
    id,
    workspace,
    pinned: false,
    addressInput: initialUrl,
    doc: null,
    loading: false,
    error: null,
    stack: new MemoryNavigationStack(),
  };
}

export default function App() {
  const [section, setSection] = useState<RailSection>('browser');
  const [workspace, setWorkspace] = useState<WorkspaceName>('Default');
  const [routingMode, setRoutingMode] = useState<RoutingMode>('standard');
  const [settings, setSettings] = useState<BrowserSettings>({
    theme: 'light',
    homepage: 'nova://start',
    searchEngine: 'https://duckduckgo.com/html/?q={query}',
    defaultZoom: 1,
    privacyProfile: 'standard',
  });

  const [tabs, setTabs] = useState<BrowserTabState[]>(() => [
    createInitialTab('tab-1', 'Default', 'nova://start'),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-1');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [findOpen, setFindOpen] = useState<boolean>(false);
  const [securityPopoverOpen, setSecurityPopoverOpen] = useState<boolean>(false);
  const [bookmarks, setBookmarks] = useState<BrowserBookmark[]>(DEFAULT_USER_BOOKMARKS);
  const [blockedTrackersCount, setBlockedTrackersCount] = useState<number>(0);
  const [lastPurgeTime, setLastPurgeTime] = useState<string | null>(null);

  const viewportWidthRef = useRef<number>(960);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const measureCtxRef = useRef<CanvasRenderingContext2D | null>(null);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  // Create offscreen canvas context for accurate glyph measurement in Nova Layout
  const measureText = useCallback(
    (
      text: string,
      fontSize: number,
      fontWeight: number,
      fontStyle: 'normal' | 'italic',
      fontFamily: string
    ): number => {
      if (!measureCtxRef.current && typeof document !== 'undefined') {
        const c = document.createElement('canvas');
        measureCtxRef.current = c.getContext('2d');
      }
      const ctx = measureCtxRef.current;
      if (!ctx) return text.length * fontSize * 0.54;
      ctx.font = `${fontStyle === 'italic' ? 'italic ' : ''}${fontWeight} ${fontSize}px ${fontFamily}`;
      return ctx.measureText(text).width;
    },
    []
  );

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const workspaceTabs = useMemo(
    () => tabs.filter((t) => t.workspace === workspace),
    [tabs, workspace]
  );

  const navigateTab = useCallback(
    async (
      tabId: string,
      rawUrl: string,
      opts?: { pushHistory?: boolean; overrideRoutingMode?: RoutingMode }
    ) => {
      const pushHistory = opts?.pushHistory !== false;
      const effectiveRouting = opts?.overrideRoutingMode ?? routingMode;

      // Cancel any in-flight navigation for this tab
      const existingAbort = abortControllersRef.current.get(tabId);
      if (existingAbort) existingAbort.abort();
      const controller = new AbortController();
      abortControllersRef.current.set(tabId, controller);

      setTabs((prev) =>
        prev.map((t) =>
          t.id === tabId
            ? { ...t, addressInput: rawUrl, loading: true, error: null }
            : t
        )
      );

      try {
        const rendered = await executeNavigationPipeline(rawUrl, {
          viewportWidth: viewportWidthRef.current,
          routingMode: effectiveRouting,
          privacyProfile: settings.privacyProfile,
          searchEngineTemplate: settings.searchEngine,
          measureText,
          signal: controller.signal,
        });

        const newlyBlocked = rendered.resources.filter(
          (r) => r.outcome === 'blocked_tracker'
        ).length;
        if (newlyBlocked > 0) {
          setBlockedTrackersCount((c) => c + newlyBlocked);
        }

        setTabs((prev) =>
          prev.map((t) => {
            if (t.id !== tabId) return t;
            if (pushHistory) {
              t.stack.push(rendered.url);
            }
            return {
              ...t,
              addressInput: rendered.url,
              doc: rendered,
              loading: false,
              error: null,
            };
          })
        );
      } catch (err: unknown) {
        const navErr = err as NavigationError;
        if (navErr?.code === 'TRACKER_BLOCKED') {
          setBlockedTrackersCount((c) => c + 1);
        }
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId
              ? {
                  ...t,
                  loading: false,
                  error:
                    navErr?.code === 'ABORTED'
                      ? null
                      : {
                          code: navErr?.code ?? 'NAVIGATION_ERROR',
                          title: navErr?.title ?? 'Navigation Error',
                          message:
                            navErr?.message ?? 'Unable to load the requested page.',
                          url: navErr?.url ?? rawUrl,
                          failClosed: navErr?.failClosed,
                        },
                }
              : t
          )
        );
      } finally {
        if (abortControllersRef.current.get(tabId) === controller) {
          abortControllersRef.current.delete(tabId);
        }
      }
    },
    [measureText, routingMode, settings.privacyProfile, settings.searchEngine]
  );

  // Initial boot navigation for tab-1
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    navigateTab('tab-1', 'nova://start', { pushHistory: true });
  }, [navigateTab]);

  // Reflow active rendered document when viewport width changes
  const handleViewportWidthChange = useCallback(
    (newWidth: number) => {
      if (Math.abs(newWidth - viewportWidthRef.current) < 6) return;
      viewportWidthRef.current = newWidth;
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId || !t.doc) return t;
          return {
            ...t,
            doc: reflowRenderedDocument(t.doc, newWidth, measureText),
          };
        })
      );
    },
    [activeTabId, measureText]
  );

  const handleStop = () => {
    const ctrl = abortControllersRef.current.get(activeTab.id);
    if (ctrl) ctrl.abort();
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, loading: false } : t))
    );
  };

  const handleBack = () => {
    const prevUrl = activeTab.stack.back();
    if (prevUrl) {
      navigateTab(activeTab.id, prevUrl, { pushHistory: false });
    }
  };

  const handleForward = () => {
    const nextUrl = activeTab.stack.forward();
    if (nextUrl) {
      navigateTab(activeTab.id, nextUrl, { pushHistory: false });
    }
  };

  const handleReload = () => {
    const target = activeTab.doc?.url ?? activeTab.addressInput;
    if (target) {
      navigateTab(activeTab.id, target, { pushHistory: false });
    }
  };

  const handleNewTab = (targetWorkspace: WorkspaceName = workspace, url = settings.homepage) => {
    const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextTab = createInitialTab(id, targetWorkspace, url);
    setTabs((prev) => [...prev, nextTab]);
    setActiveTabId(id);
    setSection('browser');
    setTimeout(() => navigateTab(id, url, { pushHistory: true }), 0);
  };

  const handleCloseTab = (tabId: string) => {
    const targetTab = tabs.find((t) => t.id === tabId);
    if (targetTab) {
      targetTab.stack.purge();
    }
    const ctrl = abortControllersRef.current.get(tabId);
    if (ctrl) ctrl.abort();

    const remaining = tabs.filter((t) => t.id !== tabId);
    if (remaining.length === 0) {
      const fresh = createInitialTab(`tab-${Date.now()}`, workspace, settings.homepage);
      setTabs([fresh]);
      setActiveTabId(fresh.id);
      setTimeout(() => navigateTab(fresh.id, settings.homepage, { pushHistory: true }), 0);
      return;
    }

    setTabs(remaining);
    if (activeTabId === tabId) {
      const sameWs = remaining.find((t) => t.workspace === workspace);
      setActiveTabId((sameWs ?? remaining[0]).id);
    }
  };

  const handleSwitchWorkspace = (ws: WorkspaceName) => {
    setWorkspace(ws);
    const existing = tabs.find((t) => t.workspace === ws);
    if (existing) {
      setActiveTabId(existing.id);
    } else {
      handleNewTab(ws, settings.homepage);
    }
  };

  const handlePurgeSession = () => {
    tabs.forEach((t) => t.stack.purge());
    setBlockedTrackersCount(0);
    setLastPurgeTime(new Date().toLocaleTimeString());
    const fresh = createInitialTab(`tab-${Date.now()}`, workspace, 'nova://start');
    setTabs([fresh]);
    setActiveTabId(fresh.id);
    setTimeout(() => navigateTab(fresh.id, 'nova://start', { pushHistory: true }), 0);
  };

  const isCurrentPageBookmarked = Boolean(
    activeTab.doc && bookmarks.some((b) => b.url === activeTab.doc?.url)
  );

  const handleToggleCurrentBookmark = () => {
    if (!activeTab.doc) return;
    const url = activeTab.doc.url;
    if (isCurrentPageBookmarked) {
      setBookmarks((prev) => prev.filter((b) => b.url !== url));
    } else {
      setBookmarks((prev) => [
        {
          id: `bm-${Date.now()}`,
          title: activeTab.doc?.title || url,
          url,
          folder: 'Saved',
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...prev,
      ]);
    }
  };

  const totalVolatileDepth = tabs.reduce((sum, t) => sum + t.stack.depth(), 0);
  const zeroHistoryAudit = auditZeroHistoryPersistence(totalVolatileDepth);

  const railItems: Array<{
    id: RailSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'browser', label: 'Browser', icon: Globe },
    { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
    { id: 'history', label: 'Zero-History', icon: Clock },
    { id: 'privacy', label: 'Privacy & Routing', icon: Shield },
    { id: 'repo', label: 'Repository', icon: FolderGit2 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const isFailClosedMode = routingMode === 'tor' || routingMode === 'vpn';

  return (
    <div className="h-screen w-screen flex flex-col md:flex-row overflow-hidden bg-[#F7F7F5] dark:bg-[#0E1012] text-[#141413] dark:text-[#F2F4F7]">
      {/* Desktop Left Vertical Navigation Rail (Original Nova Shell) */}
      <nav
        aria-label="Nova primary navigation"
        className="hidden md:flex flex-col items-center w-14 shrink-0 py-3 border-r border-[#E2E2DF] dark:border-[#262B33] bg-[#EFEFED] dark:bg-[#15181C] select-none"
      >
        {/* Minimal Geometric Brand Monogram */}
        <button
          type="button"
          onClick={() => {
            setSection('browser');
            navigateTab(activeTab.id, 'nova://start', { pushHistory: true });
          }}
          aria-label="Nova Browser Start"
          title="Nova Browser"
          className="w-9 h-9 rounded-lg bg-[#141413] dark:bg-[#F2F4F7] text-white dark:text-[#141413] flex items-center justify-center font-bold text-sm mb-5 hover:opacity-90 transition-opacity"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          N
        </button>

        <div className="flex-1 flex flex-col items-center gap-1.5">
          {railItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                onClick={() => setSection(item.id)}
                className={`relative w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#232830] text-[#0F4C81] dark:text-[#6AAAE6] shadow-xs'
                    : 'text-[#5F5F5A] dark:text-[#949BA6] hover:text-[#141413] dark:hover:text-white hover:bg-white/60 dark:hover:bg-[#1C2026]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
              </button>
            );
          })}
        </div>

        {/* Routing Mode Indicator Button */}
        <button
          type="button"
          onClick={() => setSection('privacy')}
          aria-label={`Routing mode: ${routingMode}`}
          title={`Routing mode: ${routingMode}`}
          className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
            isFailClosedMode
              ? 'text-[#B91C1C] dark:text-[#F87171] bg-[#FEE2E2]/60 dark:bg-[#7F1D1D]/30'
              : 'text-[#15803D] dark:text-[#4ADE80] hover:bg-white/60 dark:hover:bg-[#1C2026]'
          }`}
        >
          {isFailClosedMode ? <ShieldAlert className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
        </button>
      </nav>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Command & Address Bar */}
        <header className="shrink-0 border-b border-[#E2E2DF] dark:border-[#262B33] bg-white dark:bg-[#15181C]">
          {/* Primary Row: Nav controls + Unified Address Bar + Primary Action */}
          <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 h-12">
            {/* Navigation Controls */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label="Go Back"
                disabled={!activeTab.stack.canGoBack()}
                onClick={handleBack}
                className="p-2 rounded-lg text-[#141413] dark:text-[#F2F4F7] hover:bg-[#F7F7F5] dark:hover:bg-[#1C2026] disabled:opacity-35 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Go Forward"
                disabled={!activeTab.stack.canGoForward()}
                onClick={handleForward}
                className="p-2 rounded-lg text-[#141413] dark:text-[#F2F4F7] hover:bg-[#F7F7F5] dark:hover:bg-[#1C2026] disabled:opacity-35 transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
              {activeTab.loading ? (
                <button
                  type="button"
                  aria-label="Stop Loading"
                  onClick={handleStop}
                  className="p-2 rounded-lg text-[#B91C1C] hover:bg-[#F7F7F5] dark:hover:bg-[#1C2026] transition-colors"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Reload Page"
                  onClick={handleReload}
                  className="p-2 rounded-lg text-[#141413] dark:text-[#F2F4F7] hover:bg-[#F7F7F5] dark:hover:bg-[#1C2026] transition-colors"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Unified Address Bar with Real Security Indicator */}
            <div className="relative flex-1 min-w-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSection('browser');
                  navigateTab(activeTab.id, activeTab.addressInput, { pushHistory: true });
                }}
                className="flex items-center h-9 rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#0E1012] focus-within:border-[#0F4C81] dark:focus-within:border-[#4D94D4] focus-within:bg-white dark:focus-within:bg-[#121417] transition-colors px-2 gap-2"
              >
                <button
                  type="button"
                  aria-label="Connection Security Details"
                  onClick={() => setSecurityPopoverOpen((o) => !o)}
                  className={`flex items-center gap-1 text-[11px] font-mono px-1.5 py-0.5 rounded shrink-0 transition-colors ${
                    activeTab.error?.failClosed || isFailClosedMode
                      ? 'text-[#B91C1C] dark:text-[#F87171]'
                      : activeTab.error
                        ? 'text-[#B45309] dark:text-[#FBBF24]'
                        : activeTab.doc?.tls.encrypted
                          ? 'text-[#15803D] dark:text-[#4ADE80]'
                          : 'text-[#5F5F5A] dark:text-[#949BA6]'
                  }`}
                >
                  {activeTab.error?.failClosed || isFailClosedMode ? (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isFailClosedMode
                      ? routingMode.toUpperCase()
                      : activeTab.error?.failClosed
                        ? 'BLOCKED'
                        : activeTab.error
                          ? 'ERR'
                          : activeTab.doc?.isLocal
                            ? 'LOCAL'
                            : activeTab.doc?.tls.encrypted
                              ? 'TLS'
                              : 'HTTP'}
                  </span>
                </button>

                <input
                  type="text"
                  aria-label="Address bar URL"
                  value={activeTab.addressInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.id === activeTab.id ? { ...t, addressInput: val } : t
                      )
                    );
                  }}
                  placeholder="Enter HTTPS URL or nova:// address"
                  spellCheck={false}
                  autoComplete="off"
                  className="flex-1 min-w-0 bg-transparent text-xs font-mono text-[#141413] dark:text-[#F2F4F7] placeholder:text-[#787872] focus:outline-none"
                />

                <button
                  type="button"
                  aria-label="Find in page"
                  onClick={() => {
                    setSection('browser');
                    setFindOpen((o) => !o);
                  }}
                  className="hidden sm:flex p-1 text-[#5F5F5A] hover:text-[#141413] dark:text-[#949BA6] dark:hover:text-white shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  aria-label={isCurrentPageBookmarked ? 'Remove bookmark' : 'Bookmark current page'}
                  onClick={handleToggleCurrentBookmark}
                  className="p-1 text-[#5F5F5A] hover:text-[#0F4C81] dark:text-[#949BA6] dark:hover:text-[#6AAAE6] shrink-0"
                >
                  {isCurrentPageBookmarked ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-[#0F4C81] dark:text-[#6AAAE6]" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" />
                  )}
                </button>
              </form>

              {/* Real TLS / Security Popover */}
              {securityPopoverOpen && (
                <div className="absolute left-0 top-11 z-30 w-80 bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl p-4 shadow-md text-xs">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-[#141413] dark:text-[#F2F4F7]">
                      Connection Security
                    </span>
                    <button
                      type="button"
                      aria-label="Close security details"
                      onClick={() => setSecurityPopoverOpen(false)}
                      className="text-[#5F5F5A] hover:text-[#141413] dark:text-[#949BA6]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <dl className="space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5F5F5A] dark:text-[#949BA6]">Routing</dt>
                      <dd className="text-[#141413] dark:text-[#F2F4F7]">{routingMode}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5F5F5A] dark:text-[#949BA6]">Protocol</dt>
                      <dd className="text-[#141413] dark:text-[#F2F4F7]">
                        {activeTab.doc?.tls.protocol ?? 'N/A'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5F5F5A] dark:text-[#949BA6]">Cipher</dt>
                      <dd className="text-[#141413] dark:text-[#F2F4F7] truncate max-w-[165px]">
                        {activeTab.doc?.tls.cipher ?? 'N/A'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5F5F5A] dark:text-[#949BA6]">Issuer</dt>
                      <dd className="text-[#141413] dark:text-[#F2F4F7] truncate max-w-[165px]">
                        {activeTab.doc?.tls.issuerO ?? 'N/A'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#5F5F5A] dark:text-[#949BA6]">History Saved</dt>
                      <dd className="text-[#15803D] dark:text-[#4ADE80]">0 bytes (RAM only)</dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>

            {/* Primary Action: Engine Pipeline Inspector Toggle */}
            <button
              type="button"
              aria-pressed={inspectorOpen}
              onClick={() => {
                setSection('browser');
                setInspectorOpen((o) => !o);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                inspectorOpen
                  ? 'bg-[#0F4C81] text-white'
                  : 'border border-[#E2E2DF] dark:border-[#262B33] text-[#141413] dark:text-[#F2F4F7] hover:bg-[#F7F7F5] dark:hover:bg-[#1C2026]'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Inspector</span>
            </button>
          </div>

          {/* Secondary Compact Strip: Workspaces + Architectural Typographic Tab Bar */}
          {section === 'browser' && (
            <div className="flex items-center gap-2 px-3 sm:px-4 h-9 border-t border-[#EFEFED] dark:border-[#20242B] bg-[#F7F7F5] dark:bg-[#121417] overflow-x-auto">
              {/* Workspace Selector */}
              <select
                aria-label="Active workspace"
                value={workspace}
                onChange={(e) => handleSwitchWorkspace(e.target.value as WorkspaceName)}
                className="text-xs font-medium bg-transparent text-[#5F5F5A] dark:text-[#949BA6] pr-2 border-r border-[#E2E2DF] dark:border-[#262B33] focus:outline-none shrink-0"
              >
                <option value="Default">Default</option>
                <option value="Research">Research</option>
                <option value="Audit">Audit</option>
              </select>

              {/* Tabs */}
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto" role="tablist" aria-label="Browser tabs">
                {workspaceTabs.map((t) => {
                  const isActive = t.id === activeTab.id;
                  const label = t.doc?.title || t.addressInput || 'New Tab';
                  return (
                    <div
                      key={t.id}
                      className={`group flex items-center gap-1.5 pl-2.5 pr-1.5 h-7 rounded-md text-xs max-w-[200px] shrink-0 transition-colors ${
                        isActive
                          ? 'bg-white dark:bg-[#1C2026] text-[#141413] dark:text-[#F2F4F7] border border-[#E2E2DF] dark:border-[#2B313B]'
                          : 'text-[#5F5F5A] dark:text-[#949BA6] hover:bg-white/60 dark:hover:bg-[#181C22]'
                      }`}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTabId(t.id)}
                        className="truncate text-left flex-1 focus:outline-none"
                      >
                        {t.pinned ? '• ' : ''}
                        {label}
                      </button>
                      <button
                        type="button"
                        aria-label={t.pinned ? `Unpin tab ${label}` : `Pin tab ${label}`}
                        onClick={() =>
                          setTabs((prev) =>
                            prev.map((item) =>
                              item.id === t.id ? { ...item, pinned: !item.pinned } : item
                            )
                          )
                        }
                        className="opacity-0 group-hover:opacity-100 p-0.5 text-[#787872] hover:text-[#141413] dark:hover:text-white"
                      >
                        <Pin className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Close tab ${label}`}
                        onClick={() => handleCloseTab(t.id)}
                        className="p-0.5 text-[#787872] hover:text-[#141413] dark:hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}

                <button
                  type="button"
                  aria-label="Open new tab"
                  onClick={() => handleNewTab(workspace)}
                  className="p-1.5 rounded-md text-[#5F5F5A] hover:text-[#141413] dark:text-[#949BA6] dark:hover:text-white hover:bg-white/70 dark:hover:bg-[#1C2026] shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Main Content Surface */}
        <main className="flex-1 flex min-h-0 overflow-hidden">
          {section === 'browser' && (
            <>
              <NovaCanvasViewport
                doc={activeTab.doc}
                loading={activeTab.loading}
                error={activeTab.error}
                zoom={settings.defaultZoom}
                findOpen={findOpen}
                onCloseFind={() => setFindOpen(false)}
                onNavigate={(url) => navigateTab(activeTab.id, url, { pushHistory: true })}
                onViewportWidthChange={handleViewportWidthChange}
                onSwitchToStandardRouting={() => {
                  setRoutingMode('standard');
                  navigateTab(activeTab.id, activeTab.addressInput, {
                    pushHistory: false,
                    overrideRoutingMode: 'standard',
                  });
                }}
                onRetry={handleReload}
              />
              {inspectorOpen && (
                <EngineInspector
                  doc={activeTab.doc}
                  onClose={() => setInspectorOpen(false)}
                />
              )}
            </>
          )}

          {section === 'bookmarks' && (
            <BookmarksView
              bookmarks={bookmarks}
              onOpenBookmark={(url) => {
                setSection('browser');
                navigateTab(activeTab.id, url, { pushHistory: true });
              }}
              onAddBookmark={(bm) =>
                setBookmarks((prev) => [
                  {
                    ...bm,
                    id: `bm-${Date.now()}`,
                    createdAt: new Date().toISOString().slice(0, 10),
                  },
                  ...prev,
                ])
              }
              onDeleteBookmark={(id) =>
                setBookmarks((prev) => prev.filter((b) => b.id !== id))
              }
            />
          )}

          {section === 'history' && (
            <ZeroHistoryView
              audit={zeroHistoryAudit}
              lastPurgeTime={lastPurgeTime}
              onPurgeSession={handlePurgeSession}
            />
          )}

          {section === 'privacy' && (
            <PrivacyRoutingView
              routingMode={routingMode}
              privacyProfile={settings.privacyProfile}
              blockedTrackersCount={blockedTrackersCount}
              onChangeRoutingMode={setRoutingMode}
              onChangePrivacyProfile={(profile) =>
                setSettings((s) => ({ ...s, privacyProfile: profile }))
              }
              onTestNavigation={(url) => {
                setSection('browser');
                navigateTab(activeTab.id, url, { pushHistory: true });
              }}
            />
          )}

          {section === 'repo' && <RepositoryView />}

          {section === 'settings' && (
            <SettingsView settings={settings} onUpdateSettings={setSettings} />
          )}
        </main>

        {/* Mobile Bottom Navigation Bar (<= 15% mobile viewport cap, 52px) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden shrink-0 h-13 border-t border-[#E2E2DF] dark:border-[#262B33] bg-white dark:bg-[#15181C] flex items-center justify-around px-1"
        >
          {railItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => setSection(item.id)}
                className={`flex flex-col items-center justify-center min-w-[44px] h-11 rounded-lg transition-colors ${
                  active
                    ? 'text-[#0F4C81] dark:text-[#6AAAE6]'
                    : 'text-[#5F5F5A] dark:text-[#949BA6]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] mt-0.5 leading-none">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
