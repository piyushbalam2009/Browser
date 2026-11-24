import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import type { BrowserBookmark } from '../engine/types';

interface BookmarksViewProps {
  bookmarks: BrowserBookmark[];
  onOpenBookmark: (url: string) => void;
  onAddBookmark: (bookmark: Omit<BrowserBookmark, 'id' | 'createdAt'>) => void;
  onDeleteBookmark: (id: string) => void;
}

export const BookmarksView: React.FC<BookmarksViewProps> = ({
  bookmarks,
  onOpenBookmark,
  onAddBookmark,
  onDeleteBookmark,
}) => {
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('All');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [folder, setFolder] = useState('Reference');
  const [formError, setFormError] = useState<string | null>(null);

  const folders = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const b of bookmarks) set.add(b.folder);
    return Array.from(set);
  }, [bookmarks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (folderFilter !== 'All' && b.folder !== folderFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.url.toLowerCase().includes(q) ||
        b.folder.toLowerCase().includes(q)
      );
    });
  }, [bookmarks, folderFilter, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanUrl = url.trim();
    if (!cleanTitle || !cleanUrl) {
      setFormError('Both title and URL are required.');
      return;
    }
    if (
      !cleanUrl.startsWith('https://') &&
      !cleanUrl.startsWith('http://') &&
      !cleanUrl.startsWith('nova://')
    ) {
      setFormError('URL must begin with https://, http://, or nova://.');
      return;
    }
    setFormError(null);
    onAddBookmark({
      title: cleanTitle,
      url: cleanUrl,
      folder: folder.trim() || 'General',
    });
    setTitle('');
    setUrl('');
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(bookmarks, null, 2)], {
      type: 'application/json',
    });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = 'nova-bookmarks.json';
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#F7F7F5] dark:bg-[#0E1012] p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E2DF] dark:border-[#262B33]">
          <div>
            <p className="text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-1">
              User-Created Saved Items · Separate from Zero-History
            </p>
            <h1
              className="text-2xl font-semibold text-[#141413] dark:text-[#F2F4F7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Bookmarks
            </h1>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-white dark:bg-[#15181C] text-[#141413] dark:text-[#F2F4F7] hover:bg-[#EFEFED] dark:hover:bg-[#1C2026] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>

        {/* Add Bookmark Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl p-5"
        >
          <h2
            className="text-sm font-semibold text-[#141413] dark:text-[#F2F4F7] mb-3"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Save Manual Bookmark
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label htmlFor="bm-title" className="block text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-1">
                Title
              </label>
              <input
                id="bm-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. MDN Web Docs"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#0E1012] text-[#141413] dark:text-[#F2F4F7] focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div className="md:col-span-5">
              <label htmlFor="bm-url" className="block text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-1">
                URL
              </label>
              <input
                id="bm-url"
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#0E1012] text-[#141413] dark:text-[#F2F4F7] focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="bm-folder" className="block text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-1">
                Folder
              </label>
              <input
                id="bm-folder"
                type="text"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="Reference"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#0E1012] text-[#141413] dark:text-[#F2F4F7] focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-[#B91C1C] dark:text-[#F87171] mt-2">
              {formError}
            </p>
          )}
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#0F4C81] text-white hover:bg-[#0C3D68] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Bookmark
            </button>
          </div>
        </form>

        {/* Search & Folder Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EFEFED] dark:bg-[#15181C] rounded-lg overflow-x-auto">
            {folders.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolderFilter(f)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  folderFilter === f
                    ? 'bg-white dark:bg-[#232830] text-[#141413] dark:text-[#F2F4F7] shadow-xs'
                    : 'text-[#5F5F5A] dark:text-[#949BA6] hover:text-[#141413] dark:hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#787872] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter bookmarks..."
              aria-label="Filter bookmarks"
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-white dark:bg-[#15181C] text-[#141413] dark:text-[#F2F4F7] focus:outline-none focus:border-[#0F4C81] w-full sm:w-56"
            />
          </div>
        </div>

        {/* Bookmark List */}
        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl p-8 text-center">
            <p className="text-sm text-[#5F5F5A] dark:text-[#949BA6]">
              No bookmarks match the current filter.
            </p>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl divide-y divide-[#EFEFED] dark:divide-[#232830]">
            {filtered.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-[#F7F7F5]/60 dark:hover:bg-[#1C2026]/60 transition-colors"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenBookmark(b.url)}
                    className="text-sm font-medium text-[#141413] dark:text-[#F2F4F7] hover:text-[#0F4C81] dark:hover:text-[#6AAAE6] text-left truncate block"
                  >
                    {b.title}
                  </button>
                  <div className="flex items-center gap-2 text-xs text-[#5F5F5A] dark:text-[#949BA6] mt-0.5 truncate">
                    <span className="font-mono truncate">{b.url}</span>
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">{b.folder}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums shrink-0">{b.createdAt}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Open bookmark ${b.title}`}
                    onClick={() => onOpenBookmark(b.url)}
                    className="p-2 text-[#5F5F5A] hover:text-[#0F4C81] dark:text-[#949BA6] dark:hover:text-white rounded-lg"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete bookmark ${b.title}`}
                    onClick={() => onDeleteBookmark(b.id)}
                    className="p-2 text-[#5F5F5A] hover:text-[#B91C1C] dark:text-[#949BA6] dark:hover:text-[#F87171] rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
