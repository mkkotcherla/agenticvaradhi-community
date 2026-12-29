# AgenticVaradhi Security Threat Model & Supply-Chain Posture

> **Disclaimer:** This threat model documents implemented local defenses and explicit production boundaries. It does **not** claim formal external security certification or regulatory compliance.

## 1. Threat Matrix & Implemented Defenses

| Threat Category | Severity | Implemented Defense | Verification |
| :--- | :---: | :--- | :--- |
| **Forged / Tampered Leases & Trust Passports** | Critical | Non-extractable Web Crypto ECDSA P-256 + canonical JSON SHA-256 digest (`LeaseVerificationEngine`, `AgentTrustPassportAuthority`) | Automated Vitest adversarial tests |
| **Replay Attacks & Concurrent Overspending** | Critical | ACID SQLite unique nonce + integer-paise atomic reserve/commit (`services/authority`) | Concurrency & race tests (2–50 clients, 0 overspend) |
| **Privilege / Role / Scope Escalation** | Critical | Monotonic parent-child attenuation, acyclic role inheritance, explicit deny precedence, 16-dim `intersectScopes()` | Property-based & adversarial Vitest tests |
| **Direct & Indirect Prompt Injection** | High | Deterministic `AiValidationFramework` screening on external agent replies, OpenAPI specs, context records, and retrieved knowledge; AI never overrides policy | Labelled dataset (`P=1.0`, `R=1.0`) + Vitest |
| **SSRF & Unsafe Redirects/Schemes** | High | `validateEndpointAgainstSsrf()` blocks `169.254.169.254`, `10.x`, `172.16-31.x`, `192.168.x`, `metadata.google.internal`, `file://`, `gopher://`, remote HTTP | Vitest SSRF suite + 100k scale benchmark |
| **Cross-Org / Private Data Exfiltration** | High | `UniversalContextEngine.buildSelectiveSnapshot()` org/role/sensitivity filters + `ProviderRoutingPolicy` blocking confidential data from external cloud models | 0 unauthorized disclosures across 500 benchmark trials |
| **Offline Expired/Revoked Lease Execution** | High | `OfflineTaskQueueManager.synchronizeOnReconnect()` refuses expired/revoked checkpoints and requires fresh authorization | Vitest offline reconnect tests |
| **Secret Exposure in Bundles / Repo** | Critical | Zero `VITE_` secret vars; gitignored `.env.local`; `secret_scan.mjs` scans all source + all 4 built `dist/` bundles | 213 files scanned, 0 findings |

## 2. Explicit Production Security Boundaries
- **Browser Storage:** Browser-local IndexedDB / offline queues are NOT globally authoritative for cross-origin revocation or replay protection.
- **Serverless SQLite:** Local `sql.js` persistence cannot be assumed durable on ephemeral serverless filesystems; production serverless deployments must use transactional PostgreSQL (e.g., Neon).
- **Self-Signed Browser Keys:** Browser-generated ECDSA P-256 keys are self-signed local identities, not CA-issued real-world PKI certificates.
