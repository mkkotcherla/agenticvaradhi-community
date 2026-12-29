# AgenticVaradhi v0.1.0-rc.2 Release Notes

**Release Tag:** `v0.1.0-rc.2` (Local Release Candidate — Feature Freeze)  
**License:** Apache License 2.0  
**Pinned Protocol Specification:** Cognizant Open Agentic Web MVP Profile 0.3 (`a5efcf59148eebb7f37a97874532f9f6d03637df`)

## Highlights in `v0.1.0-rc.2`
- **Enterprise White-Theme Design System (`@attestlease/ui`):** Canonical `#FFFFFF` / `#F8FAFC` / `#0F172A` / `#2563EB` WCAG 2.2 AA palette across all four applications, 21 standardized non-color-only operational statuses, collapsible workflow navigation, `⌘K` Command Palette, and live Design System Catalogue (`#/design-system`).
- **Unified Product Branding:** Consistent `AgenticVaradhi` branding and `Trust Verification Service` display terminology across all user-facing surfaces, with internal protocol wire IDs preserved for official OAW conformance.
- **Three Experience Modes (`Business | Builder | Developer`):** No-code Business Home with natural-language task creation, 10-step persisted Guided Start, Pre-Execution Safety Review, plain-language Business Outcome Dashboards, and 3-level Interactive Glossary.
- **Visual Workflow Studio (`@agenticvaradhi/workflow-studio`):** Single canonical `agenticvaradhi.workflow-graph/v1` model, 43 registered nodes (`36` runtime-backed executable + `7` explicitly labeled `Planned`), pointer node dragging, single-node testing, project lifecycle (`ProjectWorkspaceStore`), versioned persistence, secret-redacted export, and strict SSRF/secret-blocking import.
- **Six Independent Non-Procurement Workflows:** Verified Document Classification, Customer Support Routing, Infrastructure Inspection, Multi-Agent Coordination, Governed API & MCP Integration, and Human Approval & Safe Recovery.

## Known Limitations & Boundaries
- **Official Live `P2 page.model`:** Upstream OpenRouter `google/gemma-4-31b-it:free` shared pool returned `HTTP 429`; alternative free model `particle-ai/particle-1:free` qualified live (`HTTP 200`, `\$0.00`).
- **Serverless Persistence:** Local `sql.js` SQLite and browser `localStorage` do not provide multi-user serverless persistence; deploy with Neon Postgres Free Tier or self-hosted PostgreSQL for shared cloud state.
- **Planned Nodes (7 of 43):** `trigger.schedule`, `trigger.webhook`, `trigger.file`, `int.database`, `logic.loop`, `logic.subworkflow`, and `out.file_export` are non-executable until external infrastructure adapters are provisioned.
- **Industry Packs:** 3 packs are functional end-to-end (Procurement, IT Operations, Healthcare Administration); 17 packs are configurable starter templates using synthetic data (no formal regulatory compliance certification claimed).
