# AgenticVaradhi Deployment Profiles & Self-Hosting Architecture

This guide covers all five deployment profiles and distinguishes **implemented local/static functionality** from **future architectural recommendations**.

## 1. Deployment Compatibility Matrix

| Unit | Profile A (Local Dev) | Profile B (Vercel Free Demo) | Profile C (Self-Hosted Enterprise) | Profile D (Offline / Edge PWA) | Profile E (Future Managed SaaS) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`apps/workbench` (Origin A)** | Implemented (`vite` / Node) | **Compatible** (`vercel.json` CORS `*`) | Compatible (Nginx / Caddy / Docker) | Installable PWA (`sw.js`) | CDN + Multi-tenant gateway |
| **`apps/service-agent` (Origin B)** | Implemented | **Compatible** (separate Vercel project) | Compatible | Read-only cached shell | Independent HTTPS origin |
| **`apps/partner-demo` (Origin C)** | Implemented | **Compatible** (separate Vercel project) | Compatible | Static bundle | Independent partner origin |
| **`apps/docs-site`** | Implemented | **Compatible** (static SPA) | Compatible | Offline shell | Static CDN |
| **`services/authority` (SQLite)** | Implemented (`sql.js` + `fsync` lock) | **INCOMPATIBLE on ephemeral serverless FS** — use Neon Postgres Free | Compatible (local volume or PostgreSQL) | Not globally authoritative offline | Managed PostgreSQL + Redis |
| **`services/synthetic-business-api`** | Implemented (local loopback) | Demo-only ephemeral / stateless | Internal corporate REST APIs | Local mock only | Tenant API connectors |

> **Critical Serverless Rule:** Never deploy `sql.js` local-file persistence onto ephemeral serverless filesystems (such as Vercel Functions) and claim durable shared replay/budget/revocation state. For Profile B/E serverless persistence, bind the `TransactionalStorageAdapter` interface to **Neon Postgres Free Tier** (`0.5 GB`, `\$0`, no credit card).

## 2. Environment Variable Inventory

| Variable | Scope | Secret? | Purpose |
| :--- | :--- | :---: | :--- |
| `CONFORMANCE_OPENROUTER_API_KEY` | Local CLI / Conformance (`check_site.mjs`) | Yes (`.env.local`, gitignored) | Official Stage 1 live `P2` check against OpenRouter |
| `OPENROUTER_API_KEY` | Local Node qualification scripts | Yes (`.env.local`, gitignored) | Free `:free` model discovery & live flagship runs |
| `OPENROUTER_FREE_MODEL` | Local scripts | No | Default `:free` model (`particle-ai/particle-1:free`) |
| `CONFORMANCE_OTARI_API_KEY` | Local CLI / Conformance | Yes (`.env.local`, gitignored) | Optional Mozilla Otari hackathon voucher |
| `DATABASE_URL` | Profile C / E Authority Service | Yes (server-only) | Future PostgreSQL transactional storage adapter |

**Security Invariant:** Zero `VITE_*` secret environment variables exist anywhere in the repository; browser BYOK keys are entered by the visitor at runtime and transmitted exclusively to the user-selected model router.

## 3. Profile C — Self-Hosted Enterprise & Private LLM Guide
- Deploy static bundles behind an internal reverse proxy (Nginx/Caddy) with TLS.
- Run local **Ollama** (`http://127.0.0.1:11434/v1`) or an internal OpenAI-compatible vLLM server.
- Enable `ProviderRoutingPolicy` with `localOnlyMode: true` so `confidential` and `restricted` data never leave the corporate network (`DATA_CLASSIFICATION_CLOUD_BLOCKED`).

## 4. Profile D — Offline & Edge Boundaries
- **Supported Offline:** PWA shell load, deterministic policy/role/scope evaluation, ECDSA P-256 verification against cached public keys, bounded offline task checkpointing (`OfflineTaskQueueManager`), and local Ollama inference.
- **Unsupported Offline:** Global cross-origin revocation propagation, authoritative distributed replay checks, and cloud BYOK inference. Reconnect revalidation is mandatory (`rejected-expired` / `rejected-revoked`).

## 5. Profile E — Future Managed SaaS Architecture *(Recommended Blueprint — Not Provisioned)*
- Strict `tenantId` isolation across PostgreSQL row-level security (RLS) policies, versioned schema migrations, independent component release pipelines, automated point-in-time recovery (PITR) backups, and per-tenant token/request metering via `ResourceGovernanceEngine`.
