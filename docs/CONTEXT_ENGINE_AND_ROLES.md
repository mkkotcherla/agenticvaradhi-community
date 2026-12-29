# AgenticVaradhi Universal Context Engine, Role & Scope Studio, and Industry Packs (OAW-07B)

## 1. Universal 15-Layer Context Engine (`@agenticvaradhi/context-engine`)

Supports 15 versioned context types (`organization`, `industry`, `department`, `user`, `agent`, `role`, `task`, `data`, `temporal`, `risk`, `regulatory`, `operational`, `collaboration`, `conversation`, `recovery`) under schema `agenticvaradhi.context/v1`.

### Security & Precedence Invariants
- **Deterministic Fact Precedence:** `verified-fact > user-provided > inferred > model-interpretation > simulated`. Model-generated interpretations can **never** override authoritative organizational policy.
- **Integrity & Anti-Substitution:** Every record carries a canonical SHA-256 `integritySha256`; every `ContextSnapshot` binds a `snapshotDigestSha256` verifiable via `verifySnapshotBinding()` to prevent post-authorization context substitution.
- **Selective Disclosure & Org Isolation:** `buildSelectiveSnapshot()` strictly enforces organization boundaries, role/capability allowlists, sensitivity ceilings, and freshness/revocation checks so private context never crosses agent or org boundaries.
- **Knowledge Retrieval Security:** `ContextKnowledgeStore.retrieveAuthorized()` filters documents before model invocation and screens retrieved text for prompt injection.

## 2. Quickstart Example (Verified Public SDK)

**Prerequisites:** Node.js `>= 20`, workspace dependencies installed (`npm install`).

```ts
import { UniversalContextEngine, AgenticRoleStudio, intersectScopes } from "@agenticvaradhi/sdk";

const ctx = new UniversalContextEngine();
await ctx.register({
  id: "ctx-budget",
  type: "organization",
  key: "budget-cap",
  owner: "finance",
  organizationId: "org-purchasing",
  source: "policy-store",
  provenance: "verified-org-policy",
  factKind: "verified-fact",
  data: { maxBudgetInr: 80000 },
  sensitivity: "internal",
  allowedRoles: ["procurement-buyer"],
});

const snap = await ctx.buildSelectiveSnapshot({
  agentId: "urn:agenticvaradhi:buyer",
  organizationId: "org-purchasing",
  role: "procurement-buyer",
  capability: "attestlease:procurement:operations",
  maxSensitivity: "internal",
});
```

## 3. Cross-Device / Mobile Context Adapter Readiness (OAW-07C)

`CrossDeviceContextAdapter` defines a single shared contract for `web-browser`, `pwa`, `capacitor-mobile`, `android-sdk`, `ios-sdk`, `private-server`, and `edge-device`. `WebBrowserContextAdapter` reports only real browser signals and marks unsupported hardware telemetry (`batteryLevel`, `thermalState`, `authorizedLocation`) honestly as `"unavailable"` without fabricating physical measurements.

## 4. Industry Context Packs (`@agenticvaradhi/industry-packs`)

- **3 Primary Functional E2E Packs (`functional-e2e`):** Procurement, IT Operations, Healthcare Administration (synthetic/no PHI).
- **17 Configurable Template Packs (`template-only`):** Manufacturing through E-Commerce.
- **Regulatory Disclaimer:** Industry policy definitions are synthetic templates and do **not** constitute formal regulatory compliance certification.
