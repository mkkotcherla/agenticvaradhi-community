# AttestLease Architecture

**Pinned Specification:** Open Agentic Web MVP Profile 0.3 (`a5efcf59148eebb7f37a97874532f9f6d03637df`, 18 November 2026)

## 1. System Topology (Two Independently Deployable HTTPS Origins)

AttestLease operates across two independent web origins so that cross-origin browser security boundaries (CORS, `window.postMessage` origin checks, isolated `localStorage`/IndexedDB partitions) are genuinely exercised rather than simulated on a single origin:

- **Origin A — `apps/workbench` (AttestLease Workbench):**
  - Hosts the primary interactive UI, Lease Authority, Delegation Graph, Policy Engine, Consent & Revocation controls, and the Open Agentic Web browser runtime (`attestlease_workbench` network).
  - Publishes `agent-manifest.json`, `attestlease_workbench.network.json`, and `links.json` with `Access-Control-Allow-Origin: *`.
- **Origin B — `apps/service-agent` (AttestLease Service Agent):**
  - Independent resource-owning Open Agentic Website (`attestlease_service` network).
  - Exposes protected read/write capabilities via `site-actions.js` and `bridge/action-bridge.html` + `bridge/bridge-actions.js` with an explicit `callerOrigins` allowlist.
  - Verifies incoming capability leases (schema, ECDSA P-256 signature, audience match, TTL/clock-skew, nonce replay check, revocation status) before executing protected operations.

## 2. Trust Boundaries & Responsibilities

| Boundary | Owner | Responsibilities |
|---|---|---|
| **Agent Identity** | Origin + Public Key | An agent principal is identified by `(id, origin, keyId)` where `keyId` is the truncated SHA-256 thumbprint of its Web Crypto ECDSA P-256 public JWK. |
| **Lease Issuer (`apps/workbench`)** | Caller Origin | Constructs canonical `attestlease.capability-lease/v1` payloads, obtains explicit human consent for minting/attenuating/revoking leases, signs payloads with an origin-scoped ECDSA P-256 private key, and records hash-chained audit receipts. |
| **Lease Verifier (`apps/service-agent`)** | Resource Origin | Treats all incoming leases, peer instructions, and caller requests as **untrusted input**. Executes the 13-step deterministic verification pipeline (10 structural/temporal checks + cryptographic signature verification + replay check + revocation check) before invoking any protected capability. |
| **User Consent Boundary** | Browser Runtime (never LLM) | Two independent human-in-the-loop gates: (1) OAW consent card before contacting any peer origin (`allow`/`always`/`decline`), and (2) native `<dialog>` modal confirmation before any `irreversible` action (e.g., revoking a lease or committing a protected write). |
| **Capability Ownership** | Resource Origin | Capabilities remain strictly on their owning origin. Cross-origin reads execute inside the peer's hidden iframe (`bridge/action-bridge.html`); cross-origin writes require origin-validated confirmation on the owning origin. |

## 3. Delegation Chains & Monotonic Attenuation

- Root leases have `delegationDepth: 0` and `parentLeaseId: null`.
- Delegated child leases have `delegationDepth = parent.delegationDepth + 1` (capped at `MAX_DELEGATION_DEPTH = 4`) and `parentLeaseId = parent.leaseId`.
- **Monotonic attenuation** is enforced deterministically in `validateAttenuation(parent, child)`:
  - `child.capability === parent.capability`
  - `child.allowedOperations ⊆ parent.allowedOperations` (wildcards `*` forbidden)
  - `child.notBefore >= parent.notBefore` and `child.expiresAt <= parent.expiresAt`
  - `child.resourceConstraints.maxInvocations <= parent.resourceConstraints.maxInvocations`
  - `child.nonce !== parent.nonce` (fresh CSPRNG nonce required)

## 4. Cryptography, Key Lifecycle & Clock Skew

- **Primitives:** Standard W3C Web Crypto API only (`ECDSA` over `P-256` with `SHA-256`, `crypto.subtle.digest("SHA-256")`, `crypto.getRandomValues` >= 96-bit nonces). No custom cryptographic primitives.
- **Canonical Serialization:** Recursive lexicographically sorted JSON keys (`canonicalizeLeasePayload`) covering every field except `signature`.
- **Key Lifecycle:** Session/profile signing keys are generated in-browser via Web Crypto (`extractable` public JWK for `keyId` thumbprint and peer verification; private key kept in browser memory/IndexedDB). Rotation generates a new `keyId` and invalidates old signing keys.
- **Expiration & Clock Skew:** All timestamps are UTC ISO-8601 (`Z`). Verifiers enforce `DEFAULT_CLOCK_SKEW_SECONDS = 30` and reject leases with `TTL > 3600s`, `expiresAt <= notBefore`, `now + skew < notBefore`, or `now - skew > expiresAt`.

## 5. Replay Prevention, Revocation & Audit Evidence

- **Replay Prevention:** Every lease carries a 96–512 bit hex CSPRNG `nonce` and `maxInvocations`. In browser-local mode, the verifier origin records consumed nonces in origin-scoped memory/IndexedDB (scoped strictly to that browser profile). In Option C hybrid mode, an optional authoritative verifier endpoint provides cross-client atomic nonce consumption.
- **Revocation Propagation:** Revoking a lease produces a SHA-256 hash-chained `RevocationReceipt`. In same-browser dual-origin mode, revocation synchronizes via explicit origin-checked bridge calls; for distributed multi-device enforcement, `revocationRef.mode: "authoritative-endpoint" | "hybrid"` delegates status checks to an authoritative endpoint.
- **Failure Recovery:** All verification failures **fail closed** and return structured `{ ok: false, code, reason }` errors. Network timeouts on writes report `unknown` outcome without blind retries (MVP Profile 0.3 §3.1).
- **Audit Evidence:** Every issuance, verification decision, replay block, and revocation is appended to a tamper-evident SHA-256 hash-chained local audit log exportable as JSON.

## 6. Browser Storage Limitations & Authoritative Enforcement

Browser storage (`IndexedDB`, `localStorage`) is **partitioned per origin and per browser profile**. Independent browser instances do not share state. Therefore:
- Browser-local storage can enforce **single-browser, multi-origin** replay and revocation guarantees (sufficient for local/judge demonstration and single-user personal agents).
- **Global multi-client replay prevention and immediate distributed revocation** require an authoritative server-side verifier/revocation store (see `docs/SECURITY_EVALUATION.md`).
