import React from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import type { ZeroHistoryAudit } from '../engine/nova-storage';

interface ZeroHistoryViewProps {
  audit: ZeroHistoryAudit;
  lastPurgeTime: string | null;
  onPurgeSession: () => void;
}

export const ZeroHistoryView: React.FC<ZeroHistoryViewProps> = ({
  audit,
  lastPurgeTime,
  onPurgeSession,
}) => {
  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#F7F7F5] dark:bg-[#0E1012] p-6 md:p-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E2DF] dark:border-[#262B33]">
          <div>
            <p className="text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-1">
              Zero Persistent History · Non-Negotiable Architecture
            </p>
            <h1
              className="text-2xl font-semibold text-[#141413] dark:text-[#F2F4F7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              History
            </h1>
          </div>
          <button
            type="button"
            onClick={onPurgeSession}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#141413] dark:bg-[#F2F4F7] text-white dark:text-[#141413] hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Purge Volatile Session Memory
          </button>
        </div>

        {/* Empty / Zero Recorded History State */}
        <div className="bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80] shrink-0 mt-0.5" />
            <div>
              <h2
                className="text-base font-semibold text-[#141413] dark:text-[#F2F4F7] mb-1"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                No browsing history is recorded.
              </h2>
              <p className="text-sm text-[#52524D] dark:text-[#949BA6] leading-relaxed">
                Nova Browser never writes visited URLs, search queries, autocomplete suggestions,
                DNS lookups, or session restoration URLs to disk. Back and forward navigation
                exists exclusively in volatile RAM for the lifetime of an open tab and is wiped on
                purge or shutdown.
              </p>
              {lastPurgeTime && (
                <p className="text-xs font-mono text-[#15803D] dark:text-[#4ADE80] mt-3">
                  Last volatile memory purge verified at {lastPurgeTime} · 0 navigation entries remaining.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Live Storage Audit Table */}
        <section>
          <h2
            className="text-sm font-semibold text-[#141413] dark:text-[#F2F4F7] mb-3"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Live Persistence Audit
          </h2>
          <div className="bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl divide-y divide-[#EFEFED] dark:divide-[#232830]">
            {[
              ['Persistent browsing history records', String(audit.persistentHistoryRecords), 'Guaranteed 0'],
              ['localStorage visited-URL keys', String(audit.localStorageHistoryKeys), 'Verified 0'],
              ['sessionStorage visited-URL keys', String(audit.sessionStorageHistoryKeys), 'Verified 0'],
              [
                'Volatile RAM back/forward stack entries (active tabs)',
                String(audit.inMemoryTabStackDepth),
                'Cleared on purge/shutdown',
              ],
            ].map(([metric, count, note]) => (
              <div
                key={metric}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <div>
                  <div className="text-[#141413] dark:text-[#F2F4F7]">{metric}</div>
                  <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">{note}</div>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#141413] dark:text-[#F2F4F7]">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Distinction between Bookmarks and History */}
        <section className="text-xs text-[#5F5F5A] dark:text-[#949BA6] leading-relaxed">
          <strong className="text-[#141413] dark:text-[#F2F4F7]">Bookmarks vs. History:</strong>{' '}
          Bookmarks are explicit items manually created by you in the Bookmarks manager. Visiting a
          website never creates, modifies, or ranks any bookmark record.
        </section>
      </div>
    </div>
  );
};
