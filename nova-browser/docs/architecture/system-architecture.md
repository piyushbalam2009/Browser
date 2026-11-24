# Nova Browser — System Architecture & Rendering Pipeline

## Target Multiprocess Architecture
1. **Browser UI Process** (`apps/browser-ui`): Renders browser chrome only. Never parses untrusted HTML or renders website DOM.
2. **Browser Coordinator Process** (`nova-core`): Owns tab handles, lifecycle, permissions, and IPC routing.
3. **Network Service Process** (`nova-network`): Sole process permitted to open network sockets. Enforces TLS 1.3 (`rustls`), encrypted DNS, tracker blocking, SSRF leak guards, and fail-closed Tor/VPN policies.
4. **Website Renderer Process** (`nova-html`, `nova-dom`, `nova-css`, `nova-layout`): Site-isolated, sandboxed process transforming HTTP bytes into a Display List.
5. **JavaScript Runtime** (`nova-script`, Milestone 4): Standalone V8 isolates bound to Nova DOM with strict memory/CPU quotas.
6. **GPU Compositor Process** (`nova-graphics`): Rasterizes Display Lists via `wgpu` into platform-native surfaces.
7. **Storage Service** (`nova-storage`): Zero-history memory stores + Argon2id/AES-256-GCM encrypted user data (bookmarks, settings).

## Rendering Pipeline
```text
User Navigation -> Nova Core -> URL Validation -> Nova Network (TLS + Leak Guard)
  -> HTTP Response -> Nova HTML Tokenizer & Tree Builder -> Nova DOM Tree
  -> Nova CSS Cascade & Computed Styles -> Nova Layout Tree & Box Model
  -> Nova Graphics Display List -> Rasterization -> Native Surface Compositing
```
