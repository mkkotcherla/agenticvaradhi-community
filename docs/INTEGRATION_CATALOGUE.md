# AgenticVaradhi Universal Integration Catalogue

Every integration is classified honestly by actual verification status:
- **Verified:** Tested locally with automated Vitest or live execution evidence.
- **Experimental:** Functional local adapter against a specific protocol version; not claimed as certified compliance.
- **Generic adapter compatible:** Works via AgenticVaradhi's REST / OpenAPI 3.1 / Webhook / OpenAI-compatible adapters; not a native vendor SDK.
- **Planned:** Documented interface/roadmap only; not yet implemented.
- **Unsupported:** Out of current scope.

| Category | Integration | Status | Auth / Cost | Notes |
| :--- | :--- | :---: | :--- | :--- |
| **Frameworks** | React 19 + TypeScript + Vite | **Verified** | Free (MIT) | Powers Workbench, Service Agent, Partner Demo, and Docs Site. |
| **Frameworks** | Plain JavaScript / Node.js (`>= 20`) | **Verified** | Free | CLI, SDK, Authority Service, and Examples. |
| **Frameworks** | Next.js / Vue / Angular / Express / FastAPI / Django / Spring Boot / .NET | **Generic adapter compatible** | Free | Integrate via OpenAPI 3.1 + REST/HTTP JSON contracts (`examples/python_http_integration.py`, `examples/curl_integration.sh`). |
| **Mobile** | Installable Responsive PWA | **Verified** | Free | `manifest.webmanifest`, `sw.js`, `MobileFieldOpsPanel`. |
| **Mobile** | Capacitor / React Native / Android / iOS | **Planned** | Free (local) / Paid (stores) | Shared `CrossDeviceContextAdapter` contract ready; native builds deferred. |
| **Protocols** | Open Agentic Web (MVP Profile 0.3) | **Verified** | Free | Dual-origin Stage 1 scripted conformance + partner verification passing. |
| **Protocols** | REST + OpenAPI 3.1 + Webhooks | **Verified** | Free | Real local HTTP API → OpenAPI 3.1 import/export with SSRF & injection guards. |
| **Protocols** | MCP (2025-03-26 JSON-RPC 2.0) | **Experimental** | Free | Local `GovernedMcpServer` (`tools/list`, `tools/call`, `resources/list`, `prompts/list`) with ECDSA P-256 leases. |
| **Protocols** | A2A / GraphQL / WebSocket / SSE | **Planned** | Free | Roadmap adapters. |
| **Data & Knowledge** | SQLite (`sql.js` WASM) | **Verified** | Free | Local ACID authority with single-writer lockfile, `fsync` + atomic rename, corruption recovery. |
| **Data & Knowledge** | PostgreSQL (Neon Free Tier) | **Planned** | Free tier | Recommended adapter for serverless production (SQLite is non-durable on ephemeral serverless FS). |
| **Data & Knowledge** | JSON / CSV / Text Local Knowledge | **Verified** | Free | `ContextKnowledgeStore` with pre-model org/sensitivity/injection filtering. |
| **AI Providers** | OpenRouter (`:free` BYOK) | **Verified** | `\$0.00` | Live verified on `particle-ai/particle-1:free` (`HTTP 200`, `usage.cost: 0`, tool calling). |
| **AI Providers** | Ollama (Local) | **Verified** | `\$0.00` | Verified `nomic-embed-text`, `gemma3:4b`, `llama3.2:3b` on `127.0.0.1:11434`. |
| **AI Providers** | Mozilla Otari / OpenAI / Claude / Gemini / Private OpenAI-Compat | **Generic adapter compatible** | BYOK | Supported via `ProviderRoutingPolicy` & OpenAI-compatible HTTP endpoint. |
| **Enterprise Services** | ERP / CRM / HRMS / ITSM / GitHub / GitLab / Jira / Confluence | **Generic adapter compatible** | BYOK / Synthetic | 10 synthetic REST/webhook reference templates; NOT certified commercial connectors. |
| **Future Edge** | IoT Gateways / Edge / MQTT / Robotics | **Planned** | N/A | Shared `CrossDeviceContextAdapter` contract prepared for future edge runtimes. |
