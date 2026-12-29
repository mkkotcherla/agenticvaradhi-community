# AgenticVaradhi Design System Specification (v1.0)

AgenticVaradhi uses a restrained, white-theme-first enterprise developer platform design language inspired by established open-source engineering tools (GitHub Primer, Linear, Vercel, Supabase, Grafana, Postman, and Kubernetes Lens) without copying proprietary layouts or assets.

## 1. Canonical Brand & Service Terminology

- **Product Name:** `AgenticVaradhi`
- **Positioning:** Universal Context-Aware Agentic Development & Intelligence Platform
- **Tagline:** *Build Anywhere. Connect Everything. Execute with Context and Trust.*

| Protocol Network ID (Wire-Preserved) | User-Facing Service Name | Origin Role |
| :--- | :--- | :--- |
| `attestlease_workbench` | **AgenticVaradhi Workbench** | Origin A · Authority & Coordinator |
| `attestlease_service` | **Trust Verification Service** | Origin B · Independent Capability Verifier |
| `orchesvyn_partner_demo` | **Partner Fulfillment Network** | Origin C · Independent SDK Partner Site |

## 2. White-Theme Color Tokens (WCAG 2.2 AA)

| Token | Hex | Usage |
| :--- | :--- | :--- |
| `surfacePrimary` | `#FFFFFF` | Cards, sidebar, top header, data tables, dialogs |
| `appBackground` | `#F8FAFC` | Application canvas background |
| `surfaceSecondary` | `#F1F5F9` | Subtle fills, hover rows, code header bars |
| `border` | `#E2E8F0` | 1px hairline borders across cards, tables, and chrome |
| `textPrimary` | `#0F172A` | Primary headings, body copy, table values |
| `textSecondary` | `#64748B` | Subtitles, metadata, breadcrumbs, placeholders |
| `actionPrimary` | `#2563EB` | Primary buttons, focus rings, active links |
| `success` | `#15803D` | Verified, active, completed states |
| `warning` | `#B45309` | Pending approval, degraded, rate-limited, offline states |
| `error` | `#B91C1C` | Failed, expired, unauthorized, blocked states |

## 3. Typography & Spacing

- **Sans Stack:** `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
- **Monospace Stack:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
- **Spacing Rhythm:** 4px / 8px base unit (`4px`, `8px`, `12px`, `16px`, `24px`, `32px`)
- **Border Radius:** Restrained `4px`–`10px` (no decorative pill cards or glassmorphism)
- **Focus & Motion:** Universal `2px solid #2563EB` `:focus-visible` indicator and `prefers-reduced-motion: reduce` support.

## 4. Standardized Operational Status Registry (21 States)

Defined in `packages/ui/src/status.ts` and rendered via `<StatusIndicator />`:
- **Configuration:** `draft`, `configured`, `inactive`, `not_configured`
- **Connectivity:** `connected`, `disconnected`, `degraded`, `rate_limited`, `offline`, `unknown`
- **Execution:** `active`, `running`, `queued`, `completed`, `failed`
- **Authorization:** `pending_approval`, `expired`, `unauthorized`, `blocked`
- **Verification:** `not_verified`, `simulated`

Every indicator combines a semantic tone, a non-color symbol, a concise label, and an accessible tooltip/ARIA description. Unverified or rate-limited external services (such as the upstream HTTP 429 OpenRouter P2 model) are never displayed as green `Active` or `Connected`.

## 5. Workflow-Oriented Navigation Architecture

The Workbench organizes 20 implemented views across 7 collapsible workflow groups:
1. **Workspace:** Overview, Agent Workbench
2. **Build:** Agent & AI Studio, API & MCP Studio, Connector & Ecosystem, Context & Industry Packs, Workflow & Delegation
3. **Operate:** Capabilities & Discovery, Approvals & Policies, Operations & Health, Mobile Field & Offline
4. **Govern:** Identities & Trust, Capability Leases, Verification Lab, Revocation & Budgets
5. **Observe:** Execution Evidence, Compliance & Status
6. **Developer:** Design System Catalogue, SDK, CLI & Docs
7. **Administration:** Provider & Settings

All routes support deep-link hash URLs (`#/<route>`), browser Back/Forward history, legacy route redirects (`#/developer-studio` → `#/dev-studio`), collapsible desktop sidebar, mobile slide-over drawer, and `⌘K` / `Ctrl+K` Command Palette.
