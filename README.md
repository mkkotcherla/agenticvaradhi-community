# AgenticVaradhi

**The Trusted Bridge for the Open Agentic Web**

AgenticVaradhi is an Apache-2.0 open-source, browser-native platform for discovering, authoring, governing, simulating, and operating autonomous AI agents across independent HTTPS websites implementing the **Open Agentic Web (MVP Profile 0.3)** specification.

- **Live Public Workbench (Origin A):** https://agenticvaradhi.vercel.app/
- **Trust Verification Service (Origin B):** https://agenticvaradhi-service.vercel.app/
- **Independent SDK Partner Demo (Origin C):** https://agenticvaradhi-partner.vercel.app/

![AgenticVaradhi Cross-Origin Interoperability Hub](docs/assets/agenticvaradhi-overview.png)

---

## Core Capabilities
- **Open Agentic Web Interoperability:** Public `/agent-manifest.json` and `/*.network.json` discovery, closed-peer allowlists, and origin-checked cross-origin action bridges (`/bridge/action-bridge.html`).
- **Deterministic Runtime Governance:** Web Crypto ECDSA P-256 origin-bound identities, time-bound capability leases (wildcards forbidden, TTL ≤ 3600s), monotonic multi-hop delegation attenuation, single-use replay guards, cascading revocation, and mandatory human approvals. AI outputs never override deterministic security policies.
- **Unified Multi-Mode Workspace:** Business (no-code), Builder (low-code visual canvas), and Developer (pro-code) views share one canonical engine with 36 verified executable workflow nodes (plus 7 explicitly labeled planned nodes).
- **Simulation, Governed Improvement & Analytics:** Side-effect-free execution trace replay, 32 isolated domain simulation scenarios, immutable SHA-256 version comparison with atomic promotion and one-click rollback, and a single-pass `O(N)` Business Intelligence dashboard.
- **Reusable Ecosystem:** `@agenticvaradhi/sdk`, developer CLI, OpenAPI 3.1 to governed MCP converter, 20 industry context packs, 21 executable cookbook examples, and offline-aware PWA support.

## Architecture Overview
```mermaid
flowchart LR
  A["Origin A · Workbench\nagenticvaradhi.vercel.app"] -->|"HTTPS GET /agent-manifest.json (CORS *)"| B["Origin B · Trust Verifier\nagenticvaradhi-service.vercel.app"]
  A -->|"Correlated postMessage via /bridge/action-bridge.html"| B
  A -->|"HTTPS Discovery (SDK Partner)"| C["Origin C · SDK Partner\nagenticvaradhi-partner.vercel.app"]
```

## Quick Start (Prerequisites: Node.js >= 20.19, npm >= 10.8)
```bash
npm ci
npm run typecheck
npm run lint
npx vitest run
npm run build
npm run examples:smoke
```

### Local Development Servers
```bash
npm --workspace=@agenticvaradhi/workbench run dev
npm --workspace=@agenticvaradhi/service-agent run dev
npm --workspace=@agenticvaradhi/partner-demo run dev
```

## Basic SDK Example
```ts
import { discoverAgenticWebsite, resolveRuntimeOrigins } from "@agenticvaradhi/agent-runtime";

const origins = resolveRuntimeOrigins({
  workbenchOrigin: "https://agenticvaradhi.vercel.app",
  serviceAgentOrigin: "https://agenticvaradhi-service.vercel.app",
  partnerDemoOrigin: "https://agenticvaradhi-partner.vercel.app",
});

const discovery = await discoverAgenticWebsite(origins.serviceAgentOrigin);
console.log(discovery.valid, discovery.capabilities);
```

## Deployment & Security Considerations
- **Static HTTPS Deployment:** Build `apps/workbench/dist`, `apps/service-agent/dist`, and `apps/partner-demo/dist` with `VITE_WORKBENCH_ORIGIN`, `VITE_SERVICE_AGENT_ORIGIN`, and `VITE_PARTNER_ORIGIN`, serving public discovery JSONs with `Access-Control-Allow-Origin: *` while keeping protected bridge actions restricted to explicit HTTPS `ALLOWED_CALLERS`.
- **Security Boundaries:** In static browser deployments, replay nonce caches and revocation lists are browser-profile local; multi-user enterprise enforcement requires a server-backed authority. Never embed API keys in frontend bundles. See [SECURITY.md](SECURITY.md).

## Documentation
- Local developer guides live under [docs/](docs/) and [examples/](examples/).
- Standalone comprehensive technical architecture & implementation documentation is maintained in the companion `agenticvaradhi-docs` repository *(cross-repository link to be activated upon publication)*.

## License & Attribution
- **Original Software:** `Copyright (c) 2026 Kotcherla Murali Krishna`. Licensed under the **Apache License, Version 2.0** (see [LICENSE](LICENSE), [COPYRIGHT.md](COPYRIGHT.md), and [NOTICE](NOTICE)).
- **Third-Party Runtime:** Includes the unmodified Cognizant AI Lab Open Agentic Web MVP Profile 0.3 browser reference runtime (`apps/*/public/runtime/`, Apache License 2.0). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), [TRADEMARKS.md](TRADEMARKS.md), and [SBOM.json](SBOM.json).
