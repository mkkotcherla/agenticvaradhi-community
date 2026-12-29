# Verification Algorithm, Cross-Origin Exchange & Developer Integration

## 1. Lease Issuance Sequence

```mermaid
sequenceDiagram
    participant U as User / Agent (Origin A)
    participant LA as CapabilityLeaseAuthority
    participant CR as CapabilityRegistry
    participant IM as AgentIdentityManager (Web Crypto)

    U->>LA: issueLease(request)
    LA->>IM: Verify issuer identity & active key
    LA->>CR: Lookup capability (must exist & be active)
    LA->>LA: Validate audience, operations (no *), resources, TTL <= cap
    LA->>LA: Generate CSPRNG 128-bit nonce & canonicalize JSON payload
    LA->>IM: signCanonicalPayload(non-extractable ECDSA P-256 privateKey)
    IM-->>LA: { signature, payloadDigestSha256 }
    LA-->>U: Signed CapabilityLease (attestlease.capability-lease/v1)
```

## 2. Independent Verification & Protected Cross-Origin Execution

```mermaid
sequenceDiagram
    participant A as Workbench (Origin A)
    participant B as Service Agent (Origin B)
    participant V as LeaseVerificationEngine
    participant S as Synthetic Resource Store

    A->>B: postMessage(invoke-protected-capability, correlationId, lease) [exact targetOrigin]
    B->>B: Check event.origin in allowedCallerOrigins
    B->>V: verify(lease, expectedAudience, capability, operation, resource)
    V->>V: 1. Schema, nonce & parent metadata
    V->>V: 2. TrustedIssuerRegistry & key status (active, valid window)
    V->>V: 3. Web Crypto ECDSA P-256 signature & SHA-256 canonical digest
    V->>V: 4. Temporal bounds (notBefore, expiresAt, ±30s skew)
    V->>V: 5. Audience/origin, capability, operation & resource match
    alt Authorized (ALLOW)
        V-->>B: { authorized: true, decision: "ALLOW" }
        B->>S: Execute synthetic read/write operation
        B-->>A: { ok: true, decision: "ALLOW", result, stateVersion, trace }
    else Denied (DENY)
        V-->>B: { authorized: false, decision: "DENY", errorCode }
        Note over S: Zero state mutation guaranteed
        B-->>A: { ok: false, decision: "DENY", errorCode, stateVersion, trace }
    end
```

## 3. Authorization Denial Flow

```mermaid
flowchart TD
    R[Incoming Cross-Origin Request] --> O{Exact event.origin allowed?}
    O -- No --> D1[DENY: UNTRUSTED_CALLER_ORIGIN]
    O -- Yes --> L{Valid v1 Lease Envelope?}
    L -- No --> D2[DENY: MISSING_OR_INVALID_LEASE]
    L -- Yes --> T{Issuer & Key Trusted & Active?}
    T -- No --> D3[DENY: UNKNOWN_ISSUER / KEY_RETIRED / KEY_REVOKED]
    T -- Yes --> C{ECDSA P-256 & SHA-256 Valid?}
    C -- No --> D4[DENY: INVALID_SIGNATURE]
    C -- Yes --> E{Within nbf..exp ±30s Skew?}
    E -- No --> D5[DENY: LEASE_EXPIRED / LEASE_NOT_YET_VALID]
    E -- Yes --> P{Audience, Capability, Op & Resource Match?}
    P -- No --> D6[DENY: AUDIENCE / CAPABILITY / OPERATION / RESOURCE_MISMATCH]
    P -- Yes --> OK[ALLOW: Execute Protected Capability]
```

## 4. Developer Integration Example (`@agenticvaradhi/sdk`)

```ts
import {
  AgentIdentityManager,
  CapabilityRegistry,
  CapabilityLeaseAuthority,
  TrustedIssuerRegistry,
  LeaseVerificationEngine,
} from "@agenticvaradhi/sdk";

// Origin A (Issuer)
const identities = new AgentIdentityManager();
const capabilities = new CapabilityRegistry();
const issuer = await identities.createIdentity({
  agentId: "urn:attestlease:agent:my-app",
  displayName: "My App Authority",
  origin: "https://caller.example",
});
const authority = new CapabilityLeaseAuthority(identities, capabilities);
const lease = await authority.issueLease({
  issuerId: issuer.agentId,
  subjectId: "urn:attestlease:agent:session",
  subjectOrigin: "https://caller.example",
  audience: "http://localhost:4174",
  capability: "attestlease:records:catalog",
  allowedOperations: ["list_records"],
  resources: ["records/public/*"],
  maxInvocations: 1,
  ttlSeconds: 60,
});

// Origin B (Independent Verifier)
const trusted = new TrustedIssuerRegistry();
await trusted.registerTrustedIssuer(issuer);
const verifier = new LeaseVerificationEngine(trusted, capabilities);
const report = await verifier.verify(lease, {
  expectedAudience: "http://localhost:4174",
  expectedOrigin: "http://localhost:4174",
  requestedCapability: "attestlease:records:catalog",
  requestedOperation: "list_records",
  requestedResource: "records/public/oaw-spec-summary",
});
```

## 5. Current Security Limitations (OAW-02)
- **Delegation Chains (OAW-03):** `validateAttenuation` is implemented in contracts, but interactive multi-hop parent→child delegation issuance & verification UI is scheduled for OAW-03.
- **Replay Protection & Revocation (OAW-04):** Authoritative cross-client nonce consumption and distributed revocation propagation are scheduled for OAW-04. Current browser-local state is **not** production-grade distributed security.
