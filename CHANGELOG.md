# Changelog

## [0.1.0-rc.4] — 2026-12-29 (Functional Feature Freeze Candidate)

### Added
- **Execution Tracing, Safe Replay & Evaluation Studio (OAW-09I.1)**: Hierarchical `TraceSpan` (`agenticvaradhi.trace-span/v1`), sensitive attribute redaction, dry-run replay (`0` external mutations), 7 deterministic evaluators, trace-to-dataset conversion, and safety regression gates (`@agenticvaradhi/eval-studio`).
- **Agent Simulation & Scenario Lab (OAW-09I.2 / OAW-09I.2A)**: `@agenticvaradhi/simulation` with 32 domain-isolated scenarios across 6 independent domain workflows, fixed non-negative supplier quotation fixtures, virtual clock, seeded RNG, connected SVG execution graph, and paired version comparison.
- **Governed Agent Improvement, Comparison & Rollback (OAW-09I.3)**: `@agenticvaradhi/improvement` immutable SHA-256 version registry (8 lifecycle states), deterministic rule-based improvement recommendations, paired evaluation, isolated shadow runs, two-phase atomic promotion with crash recovery, in-flight execution pinning, non-destructive rollback with compensation guidance, CLI `version validate`, and `#/improvement-studio`.
- **Business Intelligence & Collaboration Analytics (OAW-09I.4)**: Single-pass `O(N)` `@agenticvaradhi/analytics` engine (`100,000` records aggregated in `77.08 ms`), explicit `usefulBusinessOutcome`, interactive Cross-Origin Collaboration Graph, latency percentiles (`P50`/`P95`/`P99`) separated by origin, honest HTTP 429 reporting, sanitized JSON/CSV/Markdown exports, and `#/intelligence-center`.
- **Essential OAW Interoperability, Automation Nodes & Walkthrough (OAW-09I.5)**: `oawDiscovery.ts` (manifest validation, capability matching, `GovernedInteropInvoker`), 6 OAW node contracts (`interopNodes.ts`), edge/import safety validation, `#/interop-hub` live walkthrough with scoped reset, and 21 runnable cookbook examples.
- **Portable Browser Runtime, Private Models & Deployment Compatibility (OAW-09I.6)**: `portableRuntime.ts` (`inspectBrowserRuntimePortability`, `probePrivateOllama`, `executePortableInference`, `generatePublicDeploymentConfig`), static HTTPS CORS `_headers` templates, and pre-freeze audit closure (`AUD-01`, `AUD-02`, `AUD-04`).
- **Full Wall-Clock Endurance Qualification (OAW-09I.7)**: Completed real wall-clock **E1 (10m)**, **E2 (30m: `39,056` cycles, `0` failures)**, and **E3 (60m: `77,553` cycles, `0` failures, flat heap `50.82 → 46.35 MB`)** endurance runs, `99/99` automated tests (`29/29` files), `21/21` cookbook examples, `4/4` production builds, dual-origin Stage 1 scripted conformance PASS, and clean-browser desktop/mobile verification.

## [0.1.0-rc.3] — 2026-12-28

### Added
- **Application-Wide Professional White-Theme UI Redesign (OAW-09C.5A / OAW-09C.5B)**: Consolidated all 22 Workbench screens and 3 standalone ecosystem apps onto one Tailwind CSS v4 + Lucide + `@agenticvaradhi/ui` design system; redesigned Business Home, Builder Dashboard, Developer Overview, Visual Workflow Studio, AI Task Studio, Context & Role Studio, Agent Relationship Map, and all Governance/Security panels.
- **Responsive Workflow Title Control (`V3-01`)**: Replaced fixed-width workflow title input with a responsive truncated + inline-editable control with full-title tooltip and `aria-label` disclosure.
- **Workspace Switcher & Contextual Help**: Added descriptive `Switch Workspace:` dropdown, Compare All 3 Workspaces dialog, and Contextual Help Drawer across all 3 experience modes.
- **Automated Branding & UI Regression Suite**: Added `tests/security/oaw09c5b_appwide_ui_and_branding.test.ts` (`75/75` total tests).
- **Release Documentation**: Added `docs/RELEASE_NOTES_v0.1.0-rc.3.md` and updated CycloneDX 1.5 `SBOM.json`.

### Changed
- **Workspace Namespace Unification**: Migrated all 35 internal workspace packages (`@attestlease/*` and `@orchesvyn/partner-demo`) to `@agenticvaradhi/*` while preserving protocol-mandated OAW manifest IDs and cryptographic contract identifiers.
- **CSS Bundle Optimization**: Eliminated legacy dark-theme/unstandardized classes across all 4 apps, reducing Workbench CSS from `38.54 kB` to `34.00 kB` (`-11.8%`).

## [0.1.0-rc.2] — 2026-12-28

### Added
- **Enterprise White-Theme Design System (`@attestlease/ui`)**: Standardized `#FFFFFF` / `#F8FAFC` / `#0F172A` / `#2563EB` WCAG 2.2 AA palette, 21-state non-color-only Operational Status Registry, workflow-oriented collapsible sidebar, `⌘K` Command Palette, and live Design System Catalogue (`#/design-system`).
- **Three Experience Modes (`Business | Builder | Developer`)**: Default No-Code Business Home with natural-language task creation, persisted 10-step Guided Start, Pre-Execution Safety Review, plain-language Business Outcome Dashboards, and 3-level Interactive Glossary.
- **Visual Workflow Studio (`@agenticvaradhi/workflow-studio`)**: Single canonical `agenticvaradhi.workflow-graph/v1` model, 43-node categorized registry (36 executable + 7 planned), pointer node dragging, single-node testing, `ProjectWorkspaceStore` persistence/versioning, secret-redacted export, SSRF/secret-blocking import, and 6 independent non-procurement workflows.
- **Documentation & Endurance Runner**: Definitive `docs/NODE_CAPABILITY_CATALOGUE.md`, `docs/RELEASE_NOTES_v0.1.0-rc.2.md`, and `scripts/run_endurance_qualification.mjs`.

### Changed
- Unified all four applications (`Workbench`, `Trust Verification Service`, `Partner Fulfillment Network`, `Documentation Site`) to crisp white theme and clean `AgenticVaradhi` product copy with zero internal hackathon/judge or phase labels.

## [0.1.0-rc.1] — 2026-12-28 (Release Candidate)
- **OAW-08 – OAW-09:** Scientific qualification (`10,000` comparative trials across 20 seeds, 10–100k scalability, 1–100 ECDSA concurrency, 10s SQLite soak), security threat model (`docs/SECURITY_THREAT_MODEL.md`), CycloneDX 1.5 `SBOM.json`, 5 deployment profiles (`docs/DEPLOYMENT_PROFILES.md`), 6 flagship demonstration guides (`docs/SIX_FLAGSHIP_DEMONSTRATIONS.md`), and Vercel CORS static deployment templates.

## [0.1.0-local] — 2026-12-28
- **OAW-01 – OAW-04:** Dual-origin OAW MVP Profile 0.3 apps, ECDSA P-256 capability leases, multi-hop delegation, 19-dim policy engine, ACID SQLite replay/revocation/shared-budget authority.
- **OAW-05 – OAW-06:** AI Supervisor (live OpenRouter `:free` & local Ollama), 8-cat AI validation, ACLR recovery, proactive EWMA/MAD risk intelligence, 8-stage incident response, independent Origin C SDK site.
- **OAW-07 – OAW-07D:** AgenticVaradhi branding, Universal Integration Gateway + SSRF defense, Agent Trust Passports, Visual/NL Agent & OpenAPI-to-MCP Studio, 15-layer Context Engine, Role & Scope Studio, 20 Industry Packs, Installable PWA & Mobile Field Ops, Developer CLI, Docs Website, and 18 Runnable Examples.
