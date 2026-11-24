import React from 'react';
import { Lock, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { PrivacyProfile, RoutingMode } from '../engine/types';

interface PrivacyRoutingViewProps {
  routingMode: RoutingMode;
  privacyProfile: PrivacyProfile;
  blockedTrackersCount: number;
  onChangeRoutingMode: (mode: RoutingMode) => void;
  onChangePrivacyProfile: (profile: PrivacyProfile) => void;
  onTestNavigation: (url: string) => void;
}

export const PrivacyRoutingView: React.FC<PrivacyRoutingViewProps> = ({
  routingMode,
  privacyProfile,
  blockedTrackersCount,
  onChangeRoutingMode,
  onChangePrivacyProfile,
  onTestNavigation,
}) => {
  const routingModes: Array<{
    id: RoutingMode;
    title: string;
    availability: string;
    description: string;
    details: string;
  }> = [
    {
      id: 'standard',
      title: 'Encrypted Standard',
      availability: 'Active',
      description:
        'Strict TLS certificate validation, SSRF private-network blocking, tracker domain filtering, and zero persistent DNS/connection logs.',
      details: 'rejectUnauthorized: true · Referrer-Policy: no-referrer · DNT: 1',
    },
    {
      id: 'vpn',
      title: 'Custom VPN (Fail-Closed)',
      availability: 'Tunnel Disconnected · Kill-Switch Enforced',
      description:
        'Requires a verified WireGuard or system VPN tunnel interface. Because no VPN interface is connected in this container, outbound browsing is strictly blocked.',
      details: 'Zero clearnet bypass · IPv4/IPv6 leak guard active',
    },
    {
      id: 'tor',
      title: 'Tor Routing (Fail-Closed)',
      availability: 'No Local Tor Daemon · Direct Fallback Blocked',
      description:
        'Routes eligible browser traffic exclusively through a maintained Tor/Arti circuit. Never fakes Tor and refuses to fall back to normal internet routing.',
      details: 'No direct DNS · No direct destination sockets · Fail-closed verified',
    },
  ];

  const profiles: Array<{
    id: PrivacyProfile;
    title: string;
    summary: string;
  }> = [
    {
      id: 'standard',
      title: 'Standard Privacy Profile',
      summary: 'Blocks third-party trackers, enforces strict TLS certificate verification, and disables persistent history.',
    },
    {
      id: 'strict',
      title: 'Strict Privacy Profile',
      summary: 'Enforces HTTPS-only (rejects plain HTTP), strict tracker filtering, and coherent anti-fingerprinting posture.',
    },
    {
      id: 'tor',
      title: 'Tor Coherent Profile',
      summary: 'Uniform profile aligned with Tor fail-closed transport; refuses inconsistent per-API fingerprint randomization.',
    },
  ];

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#F7F7F5] dark:bg-[#0E1012] p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E2E2DF] dark:border-[#262B33]">
          <div>
            <p className="text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-1">
              Nova Network Policy · Leak Guard
            </p>
            <h1
              className="text-2xl font-semibold text-[#141413] dark:text-[#F2F4F7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Privacy &amp; Network Routing
            </h1>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#5F5F5A] dark:text-[#949BA6]">
            <span>
              Blocked trackers this session:{' '}
              <strong className="font-mono tabular-nums text-[#141413] dark:text-[#F2F4F7]">
                {blockedTrackersCount}
              </strong>
            </span>
          </div>
        </div>

        {/* Routing Modes */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2
              className="text-base font-semibold text-[#141413] dark:text-[#F2F4F7]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Unified Routing Mode
            </h2>
            <button
              type="button"
              onClick={() => onTestNavigation('https://example.com')}
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#0F4C81] text-white hover:bg-[#0C3D68] transition-colors whitespace-nowrap"
            >
              Test Active Policy (example.com)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {routingModes.map((m) => {
              const selected = routingMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeRoutingMode(m.id)}
                  aria-pressed={selected}
                  className={`text-left p-5 rounded-xl border transition-colors bg-white dark:bg-[#15181C] ${
                    selected
                      ? 'border-[#0F4C81] dark:border-[#4D94D4] ring-1 ring-[#0F4C81] dark:ring-[#4D94D4]'
                      : 'border-[#E2E2DF] dark:border-[#262B33] hover:border-[#BDBDB8] dark:hover:border-[#3A414D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-semibold text-[#141413] dark:text-[#F2F4F7]">
                      {m.title}
                    </span>
                    {m.id === 'standard' ? (
                      <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0" />
                    )}
                  </div>
                  <p
                    className={`text-xs font-medium mb-2.5 ${
                      m.id === 'standard'
                        ? 'text-[#15803D] dark:text-[#4ADE80]'
                        : 'text-[#B91C1C] dark:text-[#F87171]'
                    }`}
                  >
                    {m.availability}
                  </p>
                  <p className="text-xs text-[#52524D] dark:text-[#949BA6] leading-relaxed mb-3">
                    {m.description}
                  </p>
                  <p className="text-[11px] font-mono text-[#787872] dark:text-[#7D8590]">
                    {m.details}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Coherent Privacy Profiles */}
        <section>
          <h2
            className="text-base font-semibold text-[#141413] dark:text-[#F2F4F7] mb-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Coherent Privacy Profiles
          </h2>
          <p className="text-xs text-[#5F5F5A] dark:text-[#949BA6] mb-4">
            Nova avoids independent per-API randomization because inconsistent entropy increases fingerprint uniqueness.
          </p>

          <div className="bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] rounded-xl divide-y divide-[#EFEFED] dark:divide-[#232830]">
            {profiles.map((p) => {
              const selected = privacyProfile === p.id;
              return (
                <div
                  key={p.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4"
                >
                  <div>
                    <div className="text-sm font-medium text-[#141413] dark:text-[#F2F4F7]">
                      {p.title}
                    </div>
                    <div className="text-xs text-[#5F5F5A] dark:text-[#949BA6] mt-0.5">
                      {p.summary}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChangePrivacyProfile(p.id)}
                    aria-pressed={selected}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-[#141413] dark:bg-[#F2F4F7] text-white dark:text-[#141413]'
                        : 'border border-[#E2E2DF] dark:border-[#262B33] text-[#141413] dark:text-[#F2F4F7] hover:bg-[#F7F7F5] dark:hover:bg-[#1C2026]'
                    }`}
                  >
                    {selected ? 'Active Profile' : 'Select Profile'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Live Leak Guard Verification Actions */}
        <section className="pt-2">
          <h2
            className="text-base font-semibold text-[#141413] dark:text-[#F2F4F7] mb-3"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Interactive Security &amp; Leak Guard Checks
          </h2>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onTestNavigation('http://127.0.0.1:8080/internal')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] text-[#141413] dark:text-[#F2F4F7] hover:bg-[#EFEFED] dark:hover:bg-[#1C2026]"
            >
              <Lock className="w-3.5 h-3.5 text-[#5F5F5A]" />
              Verify Loopback Block (127.0.0.1)
            </button>
            <button
              type="button"
              onClick={() => onTestNavigation('https://www.google-analytics.com/collect')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] text-[#141413] dark:text-[#F2F4F7] hover:bg-[#EFEFED] dark:hover:bg-[#1C2026]"
            >
              <Shield className="w-3.5 h-3.5 text-[#5F5F5A]" />
              Verify Tracker Block (google-analytics.com)
            </button>
            <button
              type="button"
              onClick={() => onTestNavigation('javascript:alert(1)')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white dark:bg-[#15181C] border border-[#E2E2DF] dark:border-[#262B33] text-[#141413] dark:text-[#F2F4F7] hover:bg-[#EFEFED] dark:hover:bg-[#1C2026]"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#5F5F5A]" />
              Verify Dangerous Scheme Block (javascript:)
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
