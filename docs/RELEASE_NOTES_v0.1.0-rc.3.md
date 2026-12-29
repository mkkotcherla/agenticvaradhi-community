# AgenticVaradhi `v0.1.0-rc.3` Release Notes

**Release Date:** 2026-12-28  
**Target Tag:** `v0.1.0-rc.3` (Local Release Candidate — Feature Frozen)  
**License:** Apache-2.0 (`LICENSE`, `NOTICE`, `TRADEMARKS.md`)  
**Official Specification Pin:** Cognizant Open Agentic Web — MVP Profile 0.3 (`a5efcf59148eebb7f37a97874532f9f6d03637df`)

---

## What's New in `v0.1.0-rc.3`

### 1. Application-Wide Professional White-Theme UI Redesign (OAW-09C.5A & OAW-09C.5B)
- Consolidated the entire frontend onto a single Tailwind CSS v4 + Lucide + `@agenticvaradhi/ui` design system (`#F8FAFC` app canvas, `#FFFFFF` primary surface, `#0F172A` primary text, `#2563EB` primary action, `#15803D` success, `#B45309` warning, `#B91C1C` error).
- Redesigned **Business Home & Workflow Creation** with a clean 8/4 natural-language task composer, focused 2-step **Guided Setup** modal, and separated Plan Review phase.
- Redesigned **Builder Operational Dashboard** and **Developer Operational Overview** with calm tabular-numeral KPI cards (zero decorative pill noise) and searchable resource tables.
- Redesigned **Visual Workflow Studio** into a single unified top toolbar with a spacious n8n-style 3-pane canvas, floating bottom-left canvas controls, and a responsive truncated + inline-editable workflow title control supporting arbitrarily long titles with full-title tooltip and `aria-label` disclosure (`V3-01` resolved).
- Upgraded **Agent Relationship & Permission Map** with directional SVG connectors, interactive node selection, a right-hand contextual inspector, and an accessible Trust Boundary Directory table.
- Eliminated all remaining dark-theme and unstandardized styling classes (`text-teal-300`, `text-cyan-300`, `bg-teal-950`, `bg-sky-500`, `bg-violet-600`, `StatusBadge`) across all 22 Workbench screens and 3 standalone ecosystem apps, reducing Workbench CSS bundle size by **11.8%** (`38.54 kB` → `34.00 kB`).

### 2. Complete `@agenticvaradhi/*` Workspace Namespace Migration
- Migrated all **35 internal workspace packages** (`@attestlease/*` and `@orchesvyn/partner-demo`) to `@agenticvaradhi/*` with synchronized `package-lock.json`, `tsconfig.base.json`, `vitest.config.ts`, Vite aliases, SDK, CLI, and documentation.
- Preserved protocol-mandated OAW manifest identifiers (`attestlease_workbench`, `attestlease_service`, `orchesvyn_partner_demo`) and cryptographic contract identifiers (`urn:attestlease:*`, `attestlease.capability-lease/v1`, `orchesvyn.automation/v1`) for 100% Stage 1 conformance and backward compatibility with saved workflows.

### 3. Workspace View Discoverability & Contextual Help
- Replaced unexplained mode toggles with a descriptive **`Switch Workspace:`** dropdown (`Business · No-Code`, `Builder · Low-Code`, `Developer · Pro-Code`), a **Compare All 3 Workspaces** dialog, and a persistent **Contextual Help Drawer** clarifying that switching views changes interface depth without altering permissions or deleting work.

---

## Verified Capabilities & Honest Boundaries

| Capability Area | Status | Honest Scope & Limitations |
| :--- | :--- | :--- |
| **Workflow Studio & Engine** | **Verified** | 36 executable nodes with structured data propagation; 7 planned nodes explicitly marked and blocked from execution (`docs/NODE_CAPABILITY_CATALOGUE.md`). |
| **Official Stage 1 Scripted Conformance** | **PASS** | Origin A (`127.0.0.1:4173`) and Origin B (`localhost:4174`) pass `S1`, `M1`–`M5`, `L1`, `N1`–`N12`, `F1`, `R1`, `P1`, `P3`–`P6`. |
| **Official Live P2 Model Check** | **PARTIAL** | Upstream `google/gemma-4-31b-it:free` on OpenRouter returned `HTTP 429` rate-limit during bounded check; deterministic fallback and local Ollama remain available at \$0. |
| **Automated Regression Suite** | **PASS** | `22/22` test files (`75/75` tests), `0` TS/ESLint errors, `4/4` production builds, `18/18` examples, `0` secrets (`250` files), `0` production `npm audit` vulnerabilities. |
| **Responsive & Visual Qualification** | **PASS** | `0` horizontal overflows and `0` console/page errors across `25` screens (`1440px`) and `8` viewports (`360px`–`1920px`). |
| **Extended Endurance Qualification** | **Staged** | Stage **E1 (10-minute wall-clock)** executed in OAW-09R.3; E2 (30-minute) and E3 (60-minute) remain optional longer-duration soak stages. |
| **Public Deployment & Production** | **Preflight Only** | No public hosting provisioned yet; public multi-origin deployment requires HTTPS origins and durable external storage (e.g., managed Postgres) for authoritative replay/revocation state instead of ephemeral serverless SQLite. |

---

## Known Limitations
- Industry packs use synthetic business data and do not constitute formal HIPAA, PCI-DSS, SOC 2, or legal compliance certification.
- Browser-local offline queues provide local checkpointing and mandatory reconnect lease revalidation, not globally consistent cross-device revocation.
- AgenticVaradhi `v0.1.0-rc.3` is a locally verified open-source release candidate and is **not** claimed as a formally certified enterprise production deployment.
