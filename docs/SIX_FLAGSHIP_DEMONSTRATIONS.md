# AgenticVaradhi — Six Reproducible Flagship Demonstrations

All six demonstrations run locally with **zero paid accounts or API keys** using synthetic data, and support optional live BYOK inference (`particle-ai/particle-1:free` or local Ollama).

## Demonstration 1 — Agentic Application Development (API → Governed MCP → Agent)
- **Persona & Problem:** Integration engineer needs to expose an existing internal REST API to AI agents without risking unauthorized mutations.
- **Run Command:** `npx vitest run tests/security/oaw07a_studio_mcp_api_e2e.test.ts` (or click **Generate Agent + Governed MCP + OAW Manifest + SDK** in Workbench `DevStudioPanel`).
- **Verified Outcome:** Imports real local HTTP `/openapi.json`, generates governed MCP JSON-RPC 2.0 tools, denies missing-lease calls with `0` mutations, and executes authorized `GET /api/v1/suppliers` + `POST /api/v1/purchase-drafts` under an ECDSA P-256 lease.

## Demonstration 2 — Cross-Platform Agent Interoperability (Dual-Origin OAW + Origin C SDK)
- **Persona & Problem:** Ecosystem developer wants independent websites on separate origins to discover and invoke each other safely.
- **Run Command:** Visit `http://127.0.0.1:4173` (Origin A), `http://localhost:4174` (Origin B), and `http://127.0.0.1:4175` (Origin C — click **Run 14-Step Independent SDK Integration Challenge**).
- **Verified Outcome:** Official `check_partner.mjs` and dual-origin `check_site.mjs --scripted-only` PASS (`P1`, `P3`, `P4`, `P5`, `P6`); Origin C completes all 14 SDK steps with zero private Workbench imports.

## Demonstration 3 — Enterprise Governance (Roles, Scopes, Shared Budgets & Human Approval)
- **Persona & Problem:** Finance/Security lead must prevent concurrent overspending, replay attacks, and role escalation.
- **Run Command:** `npx vitest run tests/security/authoritative_concurrency_and_recovery.test.ts tests/security/oaw07b_context_roles_packs_flagship.test.ts`
- **Verified Outcome:** 3 concurrent agents requesting ₹35k/₹30k/₹25k against ₹80k shared budget incur **0 paise overspend**; SoD & child role escalation blocked; replay attempts rejected atomically.

## Demonstration 4 — Industry-Specific Intelligence (Procurement, IT Ops & Healthcare Admin)
- **Persona & Problem:** Business operator needs domain-specific constraints without exposing confidential records.
- **Run Command:** Click **Run IT Operations Incident Workflow** / **Run Healthcare Admin Workflow (Synthetic)** in Workbench `OperationsIntelligencePanel`, or run `npm run examples:smoke`.
- **Verified Outcome:** Procurement completes 18 steps (quarantines adversarial Rogue Deals, recovers to Alpha Systems ₹74,500); IT Ops gates pod remediation behind SRE approval; Healthcare Admin blocks PHI export with strict data minimization.

## Demonstration 5 — Mobile & Offline Field Operations (PWA + Reconnect Revalidation)
- **Persona & Problem:** Field engineer loses connectivity mid-inspection and reconnects after lease expiry.
- **Run Command:** Click **Run 12-Step Mobile Field Operations & Offline Recovery Demo** in Workbench `MobileFieldOpsPanel`, or run `npx vitest run tests/security/oaw07c_mobile_pwa_offline.test.ts`.
- **Verified Outcome:** Preserves bounded offline checkpoint, **refuses** to auto-execute expired lease on reconnect, revalidates under fresh lease, and emits SHA-256 receipt. Explicitly labels simulated connectivity/battery signals.

## Demonstration 6 — Provider-Independent Execution & Graceful Fallback
- **Persona & Problem:** Engineering team wants zero-cost cloud AI (`OpenRouter :free`), private local AI (`Ollama`), and deterministic resilience on HTTP 429/503 outages.
- **Run Command:** `npx vitest run tests/security/oaw08_adversarial_and_fault_injection.test.ts`
- **Verified Outcome:** `ResourceGovernanceEngine` blocks paid models in Zero-Cost Mode; `ProviderRoutingPolicy` routes confidential data to local Ollama (or suspends safely); `AiSupervisorAgent` degrades cleanly to `deterministic-fallback` on provider timeouts/429s.
