# Nova Browser — Project Status Report

Last Updated: 2026-11-23

Status Legend: `NOT STARTED` | `IN PROGRESS` | `IMPLEMENTED` | `TESTED` | `VERIFIED` | `BLOCKED`

> **Environment Disclosure:** This workspace container provides Node.js v22, TypeScript (`tsx`), Express, React/Vite, and headless Chromium (`playwright-cli`). Native Rust (`rustc`, `cargo`) and Flutter (`flutter`, `dart`) toolchains are **not installed** in this container image. Therefore:
> - All Rust crates (`nova-browser/engine/*`) and Flutter UI files (`nova-browser/apps/browser-ui/*`) are honestly marked `IMPLEMENTED` / `BLOCKED (awaiting host Rust/Flutter toolchain)` — never falsely marked `TESTED` or `VERIFIED`.
> - The live **Nova Engine Shell** (`server.ts` + `src/engine/*` + `src/App.tsx`) implements the exact same custom-engine pipeline (real TLS HTTPS fetch, custom HTML5 tokenizer, DOM, CSS specificity cascade, Layout box model, Display List, and Canvas rasterizer with zero `<iframe>` delegation) and is actively **TESTED** (`node:test`) and **VERIFIED** in a live browser.

| Feature / Subsystem | Status | Locations | Verification & Limitations |
| :--- | :--- | :--- | :--- |
| Monorepo Workspace & Build Config | IMPLEMENTED | `nova-browser/Cargo.toml`, `CMakeLists.txt`, `rust-toolchain.toml` | Cargo/CMake configured; native build requires Rust 1.81+ host. |
| Nova Core (Rust Crate) | BLOCKED (Toolchain) | `nova-browser/engine/nova-core/src/lib.rs` | Public `NovaEngine` API implemented; awaiting `cargo test` on build host. |
| Nova Network & Leak Guard (Rust) | BLOCKED (Toolchain) | `nova-browser/engine/nova-network/src/*` | Fail-closed Tor/VPN policy & private IP guard written; awaiting `cargo test`. |
| Nova HTML / DOM / CSS / Layout / Graphics (Rust) | BLOCKED (Toolchain) | `nova-browser/engine/nova-{html,dom,css,layout,graphics}/src/lib.rs` | Vertical slice implemented; wgpu GPU backend integration pending Milestone 5. |
| Nova Storage Zero-History (Rust) | BLOCKED (Toolchain) | `nova-browser/engine/nova-storage/src/lib.rs` | `zeroize`-backed `MemoryNavigationStore` implemented. |
| Flutter-Rust Opaque Handle Bridge | IMPLEMENTED | `nova-browser/bridges/flutter-rust/src/lib.rs`, `apps/browser-ui/lib/platform/engine_bridge.dart` | Handle registry & Dart contract defined; `dart:ffi` codegen pending Flutter SDK host. |
| Live Nova Network Service (TLS + SSRF Guard) | VERIFIED | `server.ts`, `src/engine/nova-network.ts` | Real HTTPS requests with `rejectUnauthorized: true`, DNS-pinned SSRF guard, redirect cap, tracker blocking, fail-closed Tor/VPN enforcement. |
| Live Nova HTML5 Tokenizer & Tree Builder | VERIFIED | `src/engine/nova-html.ts`, `src/engine/nova.test.ts` | Custom state-machine tokenizer + malformed tag recovery + entity decoding. Verified via `node:test`. |
| Live Nova DOM & Selector Engine | VERIFIED | `src/engine/nova-dom.ts`, `src/engine/nova.test.ts` | Custom DOM tree, mutations, `querySelector`/`querySelectorAll` (`tag`, `#id`, `.class`, `[attr]`, `>`). Verified via `node:test`. |
| Live Nova CSS Cascade & Computed Style | VERIFIED | `src/engine/nova-css.ts`, `src/engine/nova.test.ts` | UA + author stylesheets, specificity `[a,b,c]`, inheritance, inline styles. Verified via `node:test`. |
| Live Nova Layout & Canvas Rasterizer | VERIFIED | `src/engine/nova-layout.ts`, `src/engine/nova-graphics.ts` | Box model, block/inline flow, word wrapping, flex row, link hit-testing, Find-in-Page highlights, direct Canvas 2D compositing (zero `<iframe>`). |
| Zero-History Memory Stack & Audit | VERIFIED | `src/engine/nova-storage.ts`, `src/engine/nova.test.ts` | Volatile RAM stack only; verified 0 persistent history records & instant session purge. |
| Standalone V8 JavaScript Runtime (`nova-script`) | NOT STARTED | Planned: `nova-browser/engine/nova-script/` | Scheduled for Milestone 4. No untrusted JS execution enabled in M1-M3 shell. |
| Live Tor / WireGuard Daemon Transport | BLOCKED (Container) | `server.ts`, `src/engine/nova-network.ts` | Enforces strict **fail-closed** block when selected (never fakes Tor or falls back to clearnet). |
| OS Multiprocess Sandboxing (Win/Linux/macOS/Android/iOS) | NOT STARTED | Planned: `nova-browser/platform/` | Scheduled for Milestones 8-9. iOS requires Apple BrowserEngineKit entitlement eligibility. |
