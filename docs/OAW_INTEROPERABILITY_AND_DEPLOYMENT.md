# Open Agentic Web Interoperability, Automation Nodes & Public Deployment Compatibility

**Packages:** `@agenticvaradhi/agent-runtime`, `@agenticvaradhi/workflow-studio`, `@agenticvaradhi/sdk`  
**UI Route:** Workbench `#/interop-hub` (OAW Interop & Walkthrough)

---

## 1. Official Protocol vs. AgenticVaradhi Extensions

AgenticVaradhi implements **Open Agentic Web MVP Profile 0.3** (`a5efcf59148eebb7f37a97874532f9f6d03637df`) using official public manifests (`agent-manifest.json`, `.network.json`, `links.json`, CORS `Access-Control-Allow-Origin: *`) and clearly distinguishes:
- **Official OAW Fields:** `networks[]` (`name`, `front_man`, `hocon`), `default_router`, `allowed_peers`, `actions.agentTools`.
- **AgenticVaradhi Extensions:** ECDSA P-256 time-bound capability leases, multi-hop delegation attenuation, atomic replay protection, `GovernedInteropInvoker` loop/dedupe guards, immutable version registry, and unified analytics.

> **Trust Boundary Notice:** Validating a remote `agent-manifest.json` confirms JSON structure and origin policy only; it does **not** establish cryptographic identity, reputation, or trustworthiness (`identityCryptographicallyVerified: false`). Remote agent responses are always treated as untrusted data and can never expand local permissions (`remotePermissionsExpanded: false`).

---

## 2. Agent Discovery & Cross-Origin Collaboration Sequence

```mermaid
sequenceDiagram
    participant W as Workbench Origin (Origin A)
    participant S as Partner Website (Origin B)
    participant G as Local Governance & Analytics

    W->>S: GET /agent-manifest.json (CORS *)
    S-->>W: Manifest JSON + .network.json
    W->>W: validateOawManifest() + matchCapabilityForTask()
    W->>G: Verify delegationAuthorized, allowedTargetOrigins, hopCount < maxHops, dedupe requestId
    W->>S: Correlated Cross-Origin Invocation (correlationId, traceId)
    S-->>W: Structured JSON Response (untrusted data)
    W->>G: Validate output schema + record Trace & Analytics
```

---

## 3. Essential OAW Interoperability Node Contracts

In addition to the 43 core workflow nodes (`36` executable + `7` planned in `NODE_REGISTRY`), `@agenticvaradhi/workflow-studio` provides 6 OAW interoperability & reliability node contracts (`OAW_INTEROP_NODE_CONTRACTS`) with strict edge validation (`validateEdgeConnection`) and safe import validation (`validateImportedWorkflowGraph`):
- `oaw.discover_site` — Discover Agentic Website (`external-network`)
- `oaw.match_capability` — Match Advertised Capability (`read-only`)
- `oaw.invoke_agent` — Invoke Cross-Origin Agent (`external-network`, bounded retries & timeout)
- `oaw.validate_response` — Validate Structured Response (`governance-gate`)
- `logic.bounded_loop` — Bounded Iteration (`maxIterations <= 50`)
- `rel.dedupe_guard` — Duplicate Request Guard (`stateful-local`)

---

## 4. Public Deployment Compatibility Checklist (Zero-Cost Static HTTPS)

All localhost-only assumptions in Workbench and Service Agent are replaced by `resolveRuntimeOrigins()` reading build-time/runtime environment variables:
- `VITE_WORKBENCH_ORIGIN` (Origin A — e.g. `https://workbench.agenticvaradhi.example`)
- `VITE_PEER_ORIGIN` / `VITE_SERVICE_AGENT_ORIGIN` (Origin B — e.g. `https://service.agenticvaradhi.example`)
- `VITE_PARTNER_ORIGIN` (Origin C — e.g. `https://partner.agenticvaradhi.example`)

Each origin serves static `dist/` assets over HTTPS with `Access-Control-Allow-Origin: *` on `agent-manifest.json`, `*.network.json`, and `links.json`. Zero paid backend services or bundled secrets are required.
