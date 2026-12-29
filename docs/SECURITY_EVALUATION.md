# Security Architecture Feasibility Evaluation

## Candidate Architectures Compared

| Dimension | Option A: Pure Static Browser-Based | Option B: Static Frontend + Mandatory Authoritative Server | Option C: Hybrid Browser-First + Optional Authoritative Enforcement *(Selected)* |
|---|---|---|---|
| **Consistency (Replay & Revocation)** | Partitioned per browser profile & origin (IndexedDB/memory). Cannot enforce global replay or multi-device revocation. | Strong global consistency via central database/KV store. | Browser-local profile enforcement by default (zero infra), with a clean pluggable `authoritative-endpoint` / `hybrid` adapter contract for global consistency when deployed with a server. |
| **Security Guarantees** | Strong cryptographic integrity (ECDSA P-256), origin isolation, monotonic attenuation, HITL consent. Explicitly bounded to single-browser scope for replay/revocation. | Strong global replay, revocation, and trusted server clock; introduces server operational attack surface and key-management responsibility. | Honest, explicit security boundaries: zero-cost static mode never overclaims global replay/revocation; optional authoritative adapter enables full distributed guarantees. |
| **Cost** | **\$0** (GitHub Pages + Vercel Hobby static). | \$0 on free tiers with cold-start/rate/pause risks (Vercel Hobby 1M req/mo, Upstash free tier limits, potential account/DB maintenance). | **\$0** for static dual-origin competition deployment; optional local/serverless verifier can be tested locally with \$0. |
| **Latency** | Sub-millisecond local Web Crypto & bridge calls. | +50–300ms network RTT + serverless cold starts. | Sub-millisecond local default; optional network check only when `revocationRef.mode !== "local-ledger"`. |
| **Hosting & Reliability** | 100% static HTTPS + CORS `*`; virtually zero downtime risk during Jan 11–18 judging. | Higher risk of DB sleep/pause causing `DOWN` failures in `check_site.mjs`. | Same high static reliability for Stage 1 judging while preserving production upgrade path. |
| **OAW MVP 0.3 Compliance** | 100% compliant (aligns with static bundle ethos). | Compliant (spec §1.1/§3.3 allows servers next to static files). | 100% compliant; directly matches spec §1.1 ("browser-local capabilities... optional server-side enforcement"). |

## Selected Architecture: **Option C — Hybrid Browser-First with Optional Authoritative Enforcement**

### Justification
1. **Honest Security Posture:** AttestLease explicitly scopes browser-local IndexedDB/memory replay and revocation to **single-browser, multi-origin enforcement** (`mode: "local-ledger"` / `"local-bridge-sync"`) and **never claims global replay prevention or distributed revocation from independent browser storage**.
2. **Zero-Cost & Zero-Downtime Competition Readiness:** Both `apps/workbench` (Origin A) and `apps/service-agent` (Origin B) deploy as 100% static HTTPS bundles (GitHub Pages + Vercel Hobby) with zero database credentials, zero billing risk, and zero cold-start `DOWN` risk during Stage 1 batch judging.
3. **Production Upgrade Path:** The `CapabilityLease` schema (`revocationRef.mode: "local-ledger" | "authoritative-endpoint" | "hybrid"`) and `ReplayEnforcementScope` (`"browser-local-profile" | "authoritative-verifier"`) are architected from day one so enterprises can attach an authoritative verification/revocation service without changing lease formats or agent networks.
