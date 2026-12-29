# Portable Browser Runtime, Optional Private Models & Zero-Cost Self-Hosting Guide

**Package:** `@agenticvaradhi/agent-runtime` (re-exported via `@agenticvaradhi/sdk`)

AgenticVaradhi is engineered as a **100% portable, zero-backend browser-first platform**. A clean browser session can execute the full governed procurement walkthrough, workflow studio, isolated simulation, governed improvement, and business intelligence center without purchasing API credits or provisioning paid servers.

---

## 1. Portable Browser Runtime Guarantees

Use `inspectBrowserRuntimePortability()` to verify runtime readiness:
- **WebCrypto (`SubtleCrypto`):** Required for ECDSA P-256 capability leases and SHA-256 digests (automatically available on `https://` and loopback `localhost`/`127.0.0.1`).
- **Offline & PWA Support:** Installable manifest + bounded offline queue (`OfflineTaskQueueManager`) + offline draft persistence (`LocalStorageVersionPersistence`). Authoritative promotion remains fail-closed while offline.
- **Zero Bundled Secrets:** No API keys or credentials are ever embedded in `VITE_*` variables or production bundles.

---

## 2. Optional Private Models & Transparent Fallback (`executePortableInference`)

| Mode | Privacy / Egress | Cost | Behavior on Failure |
| :--- | :--- | :---: | :--- |
| **Deterministic Local (Default)** | Zero external egress | \$0 | Always available, even offline. |
| **Private Local Ollama (`127.0.0.1:11434`)** | Local loopback only (confidential-safe) | \$0 | Probed via `probePrivateOllama()`; falls back transparently to deterministic execution if unreachable. |
| **Visitor BYOK OpenRouter (`:free`)** | Remote inference (blocked for `confidential`/`restricted` data) | \$0 (`:free` enforced when `zeroCostOnly: true`) | Reports `HTTP 429` honestly (`providerStatus: "rate_limited_429"`) and falls back transparently without false model-success claims. |

---

## 3. Zero-Cost Static HTTPS Self-Hosting Architecture

Deploy each application independently as a static site (e.g. Cloudflare Pages, Vercel, or Netlify free tier) using build-time environment variables:

```bash
# Origin A — AgenticVaradhi Workbench
VITE_WORKBENCH_ORIGIN=https://workbench.your-domain.example \
VITE_PEER_ORIGIN=https://service.your-domain.example \
VITE_PARTNER_ORIGIN=https://partner.your-domain.example \
npm run build:workbench

# Origin B — Trust Verification Service
VITE_WORKBENCH_ORIGIN=https://workbench.your-domain.example \
VITE_SERVICE_AGENT_ORIGIN=https://service.your-domain.example \
npm run build:service-agent

# Origin C — Independent Partner Demo
VITE_WORKBENCH_ORIGIN=https://workbench.your-domain.example \
npm run build:partner-demo
```

Static CORS header rules (`Access-Control-Allow-Origin: *` for `/agent-manifest.json`, `/*.network.json`, and `/links.json`) are pre-packaged in `apps/workbench/public/_headers` and `apps/service-agent/public/_headers`, and can be generated dynamically via `generatePublicDeploymentConfig(origins)`.
