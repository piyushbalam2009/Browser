# Nova Browser — Zero Persistent History & Network Routing Specification

## Zero-History Guarantee
Nova Browser prohibits persistent browsing history across every layer:
- **Never Stored:** Visited URLs, search history, URL autocomplete history, DNS query logs, connection destination logs, or crash-report URLs.
- **Volatile Memory Only:** Back/forward navigation stacks live strictly in process RAM (`MemoryNavigationStore`) and are zeroized (`zeroize`) on tab close, session purge, or engine shutdown.
- **Bookmarks vs. History:** Bookmarks are strictly explicit, user-created records stored separately from navigation state. Visiting a site never creates or updates a bookmark.

## Unified Network Routing Policy
| Mode | Transport | DNS | On Tunnel Failure |
| :--- | :--- | :--- | :--- |
| Encrypted Standard | HTTPS / TLS 1.3 (`rejectUnauthorized: true`) | Encrypted DNS, no persistent log | Standard network error |
| Custom VPN | Verified WireGuard / VPN interface | Forced through VPN tunnel | **Fail-closed (kill-switch blocks all traffic)** |
| Tor | Maintained Tor / Arti circuit | Resolved strictly inside Tor | **Fail-closed (blocks browsing; zero clearnet fallback)** |

## Platform Compatibility Summary
- **Windows / Linux / macOS:** Shared Rust engine + wgpu native surface + Flutter desktop shell.
- **Android:** JNI bridge + native GPU surface + Android VpnService where permitted.
- **iOS:** Independent engine execution requires Apple's `BrowserEngineKit` entitlement and regional eligibility; Nova will never silently substitute `WKWebView` and label it Nova Engine.
