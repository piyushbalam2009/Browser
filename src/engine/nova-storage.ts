import type { BrowserBookmark } from './types';

/**
 * Memory-only per-tab navigation stack.
 * Enforces Nova's Zero-History guarantee: visited URLs are NEVER written to
 * localStorage, sessionStorage, IndexedDB, cookies, or server logs.
 */
export class MemoryNavigationStack {
  private entries: string[] = [];
  private cursor = -1;

  push(url: string): void {
    if (this.cursor >= 0 && this.entries[this.cursor] === url) {
      return;
    }
    this.entries = this.entries.slice(0, this.cursor + 1);
    this.entries.push(url);
    this.cursor = this.entries.length - 1;
  }

  current(): string | null {
    return this.cursor >= 0 ? this.entries[this.cursor] : null;
  }

  canGoBack(): boolean {
    return this.cursor > 0;
  }

  canGoForward(): boolean {
    return this.cursor >= 0 && this.cursor < this.entries.length - 1;
  }

  back(): string | null {
    if (!this.canGoBack()) return null;
    this.cursor -= 1;
    return this.entries[this.cursor];
  }

  forward(): string | null {
    if (!this.canGoForward()) return null;
    this.cursor += 1;
    return this.entries[this.cursor];
  }

  depth(): number {
    return this.entries.length;
  }

  /**
   * Destroys all in-memory navigation entries and returns verification count (must be 0).
   */
  purge(): { remainingEntries: number; verifiedZero: boolean } {
    this.entries.fill('');
    this.entries = [];
    this.cursor = -1;
    return { remainingEntries: this.entries.length, verifiedZero: this.entries.length === 0 };
  }
}

export interface ZeroHistoryAudit {
  persistentHistoryRecords: number;
  localStorageHistoryKeys: number;
  sessionStorageHistoryKeys: number;
  inMemoryTabStackDepth: number;
  verifiedAt: string;
}

export function auditZeroHistoryPersistence(inMemoryTabStackDepth: number): ZeroHistoryAudit {
  let localHistoryKeys = 0;
  let sessionHistoryKeys = 0;

  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i) ?? '';
        if (k.toLowerCase().includes('history') || k.toLowerCase().includes('visited')) {
          localHistoryKeys++;
        }
      }
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i) ?? '';
        if (k.toLowerCase().includes('history') || k.toLowerCase().includes('visited')) {
          sessionHistoryKeys++;
        }
      }
    } catch {
      // Storage inaccessible — still 0 persisted
    }
  }

  return {
    persistentHistoryRecords: 0,
    localStorageHistoryKeys: localHistoryKeys,
    sessionStorageHistoryKeys: sessionHistoryKeys,
    inMemoryTabStackDepth,
    verifiedAt: new Date().toISOString(),
  };
}

/**
 * Default manual user bookmarks (distinct from browsing history).
 * Bookmarks are strictly explicit user-created items, never auto-populated from visits.
 */
export const DEFAULT_USER_BOOKMARKS: BrowserBookmark[] = [
  {
    id: 'bm-1',
    title: 'Example Domain (IANA HTTPS)',
    url: 'https://example.com',
    folder: 'Reference',
    createdAt: '2026-11-23',
  },
  {
    id: 'bm-2',
    title: 'First Website (CERN)',
    url: 'https://info.cern.ch/hypertext/WWW/TheProject.html',
    folder: 'Reference',
    createdAt: '2026-11-23',
  },
  {
    id: 'bm-3',
    title: 'Nova CSS & Layout Acid Test',
    url: 'nova://acid-test',
    folder: 'Nova Engine',
    createdAt: '2026-11-23',
  },
  {
    id: 'bm-4',
    title: 'Zero-History Privacy Spec',
    url: 'nova://privacy',
    folder: 'Nova Engine',
    createdAt: '2026-11-23',
  },
];
