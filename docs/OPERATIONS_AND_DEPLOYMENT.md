# AgenticVaradhi Operations, Proactive Risk Intelligence & Zero-Cost Deployment Guide

## 1. Operational Intelligence Architecture

AgenticVaradhi layers six deterministic and model-assisted operational governance engines above the cryptographic capability lease and transactional SQLite security authority:

1. **Intelligent Automation Studio (`@agenticvaradhi/automation`)**: 35 distinct executable rules (`auto-01` through `auto-35`) plus `IntelligentAutomationBuilder` (`orchesvyn.automation/v1` schema) supporting natural-language proposals gated by human approval, cooldown suppression, and recursion/loop guards.
2. **Agent Health & Operations Center (`@agenticvaradhi/operations`)**: Tracks availability, latency, failure rate, and states (`active`, `degraded`, `unavailable`, `restricted`, `quarantined`, `recovery-pending`), explicitly distinguishing `locally-controlled` agents from `monitored-external` agents.
3. **Proactive Risk Intelligence (`ProactiveRiskIntelligenceEngine`)**: Evaluates rolling EWMA, median, MAD robust deviation scores, and linear trend slopes — explicitly labeled `statistical-anomaly-detection` (never misrepresented as a trained ML model) — paired with grounded AI explanations that never independently authorize containment or restoration.
4. **Autonomous Incident Response (`IncidentResponseEngine`)**: Enforces the 8-stage lifecycle `Detect → Validate → Classify → Contain → Notify → Recover → Verify → Close`, requiring authorized human approval (no self-approval) before recovering or closing any compromised identity.
5. **Resource & Zero-Cost Governance (`ResourceGovernanceEngine`)**: Enforces org/workflow/agent quotas and strict Zero-Cost Mode (permits only qualified `:free` OpenRouter or `ollama:` local models; blocks paid fallback; preserves incomplete workflow checkpoints on quota exhaustion).
6. **Notification & Alert Center (`@agenticvaradhi/notifications`)**: 33 operational categories with deduplication, assignment, escalation, and typed disabled external adapter contracts (`email`, `slack`, `teams`, `webhook`, `sms`, `whatsapp`).

## 2. Independent Third Website Integration (`apps/partner-demo`, Origin C)

`apps/partner-demo` (`http://127.0.0.1:4175`) is built independently using ONLY `@agenticvaradhi/sdk` with zero private Workbench imports, publishing its own `agent-manifest.json` (`orchesvyn_partner_demo`), `links.json`, and `site-actions.js` to demonstrate third-party SDK adoption and ACLR alternative-service recovery.

## 3. Zero-Cost Deployment Feasibility Assessment

| Component | Target Free-Tier Host | Persistence & Concurrency | Cold Starts / Quotas | Production Boundary |
| :--- | :--- | :--- | :--- | :--- |
| **Origin A (`apps/workbench`)** | Vercel Hobby Free / GitHub Pages | Static SPA (`~409 kB`) | Instant CDN; 100 GB/mo bandwidth | Zero server secrets; browser BYOK only. |
| **Origin B (`apps/service-agent`)** | Separate Vercel Hobby Project | Static SPA (`~275 kB`) | Independent HTTPS origin; CORS `*` on manifests | Satisfies OAW cross-origin partner verification. |
| **Origin C (`apps/partner-demo`)** | Separate Vercel Hobby Project | Static SPA (`~150 kB`) | Independent HTTPS origin | Demonstrates 3rd-party SDK integration. |
| **Authoritative Security Service** | Vercel Function + **Neon Postgres Free** (or Fly/Render free Postgres) | Durable ACID Postgres (`0.5 GB` free, no card) | Neon scales to zero after 5m idle (~500ms wake) | **CRITICAL:** Do NOT deploy `sql.js` onto ephemeral serverless filesystems and claim durable shared state. |
| **AI Provider Gateway** | Visitor BYOK (OpenRouter `:free` / Mozilla Otari) | Stateless browser → router | OpenRouter free: 20 RPM / 50 RPD | Public visitors supply their own key or use guided deterministic demo mode, preventing developer quota exhaustion. |
