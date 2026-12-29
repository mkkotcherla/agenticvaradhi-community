# AgenticVaradhi Mobile PWA, Offline-Aware Execution & Capacitor Architecture (OAW-07C)

## 1. Installable Responsive PWA
- `apps/workbench/public/manifest.webmanifest` + `icon.svg` + `sw.js` make AgenticVaradhi installable as a standalone responsive PWA across mobile and desktop browsers.
- `sw.js` caches static shell assets only and **strictly excludes** model router requests, `/api/*` endpoints, and cross-origin authorization calls.
- Touch-friendly controls (`min-h-[44px]`) and zero horizontal overflow verified down to `320px`.

## 2. Offline Security Boundaries (Honest Disclosure)
- **Browser-local offline queues (`OfflineTaskQueueManager`) do NOT provide globally consistent revocation or authoritative replay protection.**
- Every queued checkpoint carries `leaseExpiresAtMs`, `contextExpiresAtMs`, and an `idempotencyKey`.
- On reconnect, `synchronizeOnReconnect()` **refuses** to execute expired (`rejected-expired`) or revoked (`rejected-revoked`) authorizations and requires fresh consent/lease issuance before committing state.

## 3. Future Native Mobile (Capacitor / Android / iOS) Adapter Blueprint
- Because `@agenticvaradhi/mobile-context` and `@agenticvaradhi/context-engine` share a single versioned contract (`CrossDeviceContextAdapter` + `agenticvaradhi.mobile-context/v1`), future Capacitor, Android Kotlin, or iOS Swift wrappers can implement the exact same adapter interface without rewriting business logic, policy engines, or security contracts.
- Native app-store publication and paid developer accounts are intentionally deferred to keep competition development 100% zero-cost.
