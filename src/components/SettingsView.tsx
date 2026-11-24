import React from 'react';
import type { PrivacyProfile } from '../engine/types';

export interface BrowserSettings {
  theme: 'light' | 'dark';
  homepage: string;
  searchEngine: string;
  defaultZoom: number;
  privacyProfile: PrivacyProfile;
}

interface SettingsViewProps {
  settings: BrowserSettings;
  onUpdateSettings: (next: BrowserSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#F7F7F5] dark:bg-[#0E1012] p-6 md:p-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="pb-6 border-b border-[#E2E2DF] dark:border-[#262B33]">
          <p className="text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-1">
            Nova Preferences · Local Session Configuration
          </p>
          <h1
            className="text-2xl font-semibold text-[#141413] dark:text-[#F2F4F7]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Settings
          </h1>
        </div>

        <div className="bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl divide-y divide-[#EFEFED] dark:divide-[#232830]">
          {/* Theme */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
            <div>
              <div className="text-sm font-medium text-[#141413] dark:text-[#F2F4F7]">
                Appearance Theme
              </div>
              <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
                Switch Nova shell between Light and Dark surfaces.
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#EFEFED] dark:bg-[#0E1012] rounded-lg shrink-0">
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, theme: t })}
                  aria-pressed={settings.theme === t}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                    settings.theme === t
                      ? 'bg-white dark:bg-[#232830] text-[#141413] dark:text-[#F2F4F7] shadow-xs'
                      : 'text-[#5F5F5A] dark:text-[#949BA6]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Homepage */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
            <div>
              <label
                htmlFor="setting-homepage"
                className="text-sm font-medium text-[#141413] dark:text-[#F2F4F7] block"
              >
                New Tab Homepage
              </label>
              <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
                Initial document loaded by Nova Engine when opening a new tab.
              </div>
            </div>
            <select
              id="setting-homepage"
              value={settings.homepage}
              onChange={(e) => onUpdateSettings({ ...settings, homepage: e.target.value })}
              className="px-3 py-1.5 text-xs font-mono rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#0E1012] text-[#141413] dark:text-[#F2F4F7]"
            >
              <option value="nova://start">nova://start</option>
              <option value="nova://acid-test">nova://acid-test</option>
              <option value="nova://privacy">nova://privacy</option>
              <option value="nova://architecture">nova://architecture</option>
            </select>
          </div>

          {/* Search Engine */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
            <div>
              <label
                htmlFor="setting-search"
                className="text-sm font-medium text-[#141413] dark:text-[#F2F4F7] block"
              >
                Address Bar Search Provider
              </label>
              <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
                Used when submitting plain search terms without a hostname.
              </div>
            </div>
            <select
              id="setting-search"
              value={settings.searchEngine}
              onChange={(e) => onUpdateSettings({ ...settings, searchEngine: e.target.value })}
              className="px-3 py-1.5 text-xs rounded-lg border border-[#E2E2DF] dark:border-[#262B33] bg-[#F7F7F5] dark:bg-[#0E1012] text-[#141413] dark:text-[#F2F4F7]"
            >
              <option value="https://duckduckgo.com/html/?q={query}">DuckDuckGo HTML</option>
              <option value="https://lite.duckduckgo.com/lite/?q={query}">DuckDuckGo Lite</option>
              <option value="https://search.brave.com/search?q={query}">Brave Search</option>
            </select>
          </div>

          {/* Default Zoom */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
            <div>
              <label
                htmlFor="setting-zoom"
                className="text-sm font-medium text-[#141413] dark:text-[#F2F4F7] block"
              >
                Default Canvas Zoom ({Math.round(settings.defaultZoom * 100)}%)
              </label>
              <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6]">
                Scales Nova Graphics compositing transform and reflows layout width.
              </div>
            </div>
            <input
              id="setting-zoom"
              type="range"
              min="0.85"
              max="1.3"
              step="0.05"
              value={settings.defaultZoom}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  defaultZoom: Number.parseFloat(e.target.value),
                })
              }
              className="w-36 accent-[#0F4C81]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
