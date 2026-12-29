# AgenticVaradhi Ecosystem, Agent Trust Passport & Developer SDK

**AgenticVaradhi — The Trusted Bridge for the Open Agentic Web**  
*Connecting Agents. Enabling Trust. Automating Business.*

## 1. Universal Integration Gateway & Protocol Maturity

| Protocol | Version | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Open Agentic Web** | MVP Profile 0.3 | `fully-implemented` | Dual-origin Stage 1 scripted conformance + partner verification passing. |
| **REST API** | HTTP/1.1 + JSON | `fully-implemented` | Enforces SSRF host/scheme validation, timeouts, max response bytes, and circuit breaking. |
| **OpenAI-Compatible** | `v1/chat/completions` | `fully-implemented` | Qualified live on OpenRouter (`particle-ai/particle-1:free`, `\$0`) and local Ollama. |
| **OpenAPI** | OpenAPI 3.1 | `locally-qualified` | Untrusted spec ingestion screened for prompt injection via `AiIntegrationAssistant`. |
| **Webhooks** | HTTPS + HMAC | `locally-qualified` | Event-driven webhook connector with retry and circuit breaker. |
| **Local / Remote Agents** | Loopback / HTTPS | `locally-qualified` | Explicit allow-listing required for local dev loopback; remote requires HTTPS. |
| **MCP** | 2025-03-26 JSON-RPC | `experimental` | Experimental descriptor bridge; not claimed as certified MCP compliance. |
| **A2A** | Draft AgentCard | `planned` | Planned AgentCard discovery adapter. |

## 2. AgenticVaradhi Agent Trust Passport (`agenticvaradhi.trust-passport/v1`)

A portable ECDSA P-256 signed document carrying issuer identity, verified origin, public key fingerprint, SHA-256 capability declaration digest, expiry, and revocation reference.
- **Explicit Separation:** Distinguishes `selfAttestedClaims` from `independentlyVerifiedEvidence`.
- **Zero Auto-Trust Invariant:** A cryptographically valid signature **never** automatically implies trustworthiness (`trustworthyAutomatically: false`); deterministic policy evaluation is always required.
- **No Industry Standard Claim:** Working feature format for AgenticVaradhi interoperability, not claimed as an industry standard.

## 3. Private & Self-Hosted Enterprise Mode

- `ProviderRoutingPolicy` enforces data-classification boundaries: `confidential` and `restricted` data are deterministically blocked from routing to external cloud BYOK models (`DATA_CLASSIFICATION_CLOUD_BLOCKED`) and must stay on local Ollama or private self-hosted enterprise inference endpoints.
- Offline-capable deterministic components (cryptographic leases, policy evaluation, SQLite authority, ACLR recovery) operate with zero external network access; external agent discovery and cloud inference explicitly require network access.
