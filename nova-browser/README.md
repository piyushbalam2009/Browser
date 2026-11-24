# Nova Browser

Independent, privacy-first, cross-platform web browser built around an original rendering engine (`Nova Engine`) with zero persistent browsing history, strict TLS verification, and fail-closed routing policies.

## Core Principles
- **Zero Embedded Browser Engines:** Nova never embeds Chromium, Blink, Gecko, WebKit, Electron, CEF, or WebView.
- **Zero Persistent History:** Navigation stacks exist exclusively in volatile RAM and are zeroized on purge or shutdown.
- **Fail-Closed Privacy Routing:** Tor and Custom VPN modes block outbound requests whenever no verified tunnel/circuit exists—never silently falling back to direct internet connections.
- **No AI & No Telemetry:** Zero tracking beacons, zero crash-report URLs, zero built-in AI features.

## Monorepo Layout
- `engine/` — Independent Rust crates (`nova-core`, `nova-network`, `nova-html`, `nova-dom`, `nova-css`, `nova-layout`, `nova-graphics`, `nova-security`, `nova-storage`)
- `bridges/flutter-rust/` — Opaque-handle FFI boundary between Rust engine and Flutter UI
- `apps/browser-ui/` — Original cross-platform Flutter desktop & mobile interface
- `tools/engine-shell/` — Standalone native engine verification shell
- `docs/` — Architecture, Security, Privacy, Routing, Platform Compatibility, and `PROJECT_STATUS.md`

## Build Commands (Native Rust + Flutter Host)
```bash
cd nova-browser
cargo test --workspace
cargo run -p nova-engine-shell
```
