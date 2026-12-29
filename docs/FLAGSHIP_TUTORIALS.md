# Competition Flagship & Mobile Field Operations Tutorials

## Tutorial 1: 12-Step Unified Procurement Flagship (API → MCP → Context → Recovery → Receipt)

**Execution Modes:** Runs deterministically with **zero API keys** (`deterministic-fallback`) or with a live free OpenRouter key (`particle-ai/particle-1:free`, `live-llm`). All business transactions are **100% synthetic**.

```bash
# Run the automated 10-step real HTTP API-to-MCP-to-Context-to-Recovery E2E test:
npx vitest run tests/security/oaw07b_context_roles_packs_flagship.test.ts
```

1. **Import Business API:** Fetches live `/openapi.json` from `services/synthetic-business-api`.
2. **Generate Governed MCP Tools:** Converts OpenAPI 3.1 endpoints into `GovernedMcpServer` tools (`discover_suppliers`, `prepare_purchase_request`).
3. **Select Industry Context Pack:** Loads `pack-procurement` (`functional-e2e`).
4. **Create Role-Specific Agent:** Builds `procurement-buyer` agent via `VisualAgentBuilder`.
5. **Bind 15-Layer Context:** Registers verified organization budget (`₹80,000`) and builds an integrity-bound `ContextSnapshot` with selective disclosure.
6. **Discover Independent Agents:** Resolves Origin B / Origin C partner capabilities.
7. **Issue ECDSA P-256 Lease:** Mints a short-lived, audience-bound capability lease.
8. **Execute Authorized MCP Calls:** Dispatches real HTTP `GET /api/v1/suppliers` after verifying the lease.
9. **Detect Expiry / Attack & Recover:** Detects expired context (refreshes cleanly to `v2`) or quarantines adversarial `Rogue Deals` and recovers via ACLR.
10. **Complete Synthetic Draft & Receipt:** Executes `POST /api/v1/purchase-drafts` (`₹74,500`) and appends a verifiable SHA-256 receipt.

---

## Tutorial 2: 12-Step Mobile Field Operations & Offline Recovery

```bash
# Run the automated 12-step Mobile Field Operations & PWA verification test:
npx vitest run tests/security/oaw07c_mobile_pwa_offline.test.ts
```

Demonstrates explicit consent, honest `"unavailable"` sensor handling, simulated connectivity loss, bounded offline checkpointing, refusal to auto-execute an expired lease on reconnect, fresh lease revalidation, and SHA-256 execution receipt generation.

---

## Cross-Language HTTP Integration (Python & cURL)

Any Python, Go, Java, C#, or shell client can integrate with AgenticVaradhi's OpenAPI 3.1 / REST / MCP JSON-RPC HTTP contracts without adopting TypeScript:
- Python example: `examples/python_http_integration.py`
- cURL example: `examples/curl_integration.sh`
