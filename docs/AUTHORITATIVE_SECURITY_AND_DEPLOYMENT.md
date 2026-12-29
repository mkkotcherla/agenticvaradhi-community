# Authoritative Security Architecture, Transaction Guarantees & Deployment Compatibility

## 1. Architecture Comparison

| Model | Replay Protection | Distributed Revocation | Shared Budgets | Zero-Cost Static Hosting |
|---|---|---|---|---|
| **Browser-Only State (IndexedDB)** | Single browser profile only (NOT global) | Local tab/bridge only | Per-transaction only | Yes (GitHub Pages / Vercel) |
| **Single Authoritative Transactional Service (Local SQLite)** | **Global ACID (`UNIQUE(tenant_id, nonce)`)** | **Atomic cascading + monotonic version** | **Atomic integer-minor-unit reservations** | Local / persistent VM only |
| **Production Distributed Adapter (`TransactionalStorageAdapter` → PostgreSQL)** | **Global ACID across regions/replicas** | **Global monotonic feed + polling fallback** | **Atomic cross-agent accounting** | Cloud managed Postgres (Neon/Supabase/RDS) |

## 2. Cross-Origin Continuous Authorization & Atomic Replay Protection

```mermaid
sequenceDiagram
    participant A as Workbench (Origin A)
    participant B as Service Agent (Origin B)
    participant Auth as Authoritative SQLite Service
    participant DB as SQLite ACID Store

    A->>B: Signed Lease + Delegation Chain + Idempotency Key
    B->>Auth: POST /v1/authorize (X-Authority-Token, X-Tenant-Id)
    Auth->>DB: BEGIN IMMEDIATE
    Auth->>DB: Check Emergency Deny & Revocation Freshness
    Auth->>DB: Check Agent Quarantine & Cascading Revocations
    Auth->>DB: Atomic INSERT nonce / Idempotency lookup
    Auth->>DB: Atomic Budget Reserve (reserved + committed + amt <= allocated)
    alt All Checks Pass
        Auth->>DB: COMMIT
        Auth-->>B: 200 ALLOW (authzVersion, reservationId)
        B-->>A: Protected Result
    else Any Check Fails
        Auth->>DB: ROLLBACK (zero partial state!)
        Auth-->>B: 403 DENY (errorCode)
        B-->>A: Denied (Zero state change)
    end
```

## 3. Concurrent Shared Budget Reservation & Cascading Revocation

```mermaid
flowchart LR
    B["Shared Budget ₹80,000 (8,000,000 paise)"] --> A1["Agent 1: ₹35,000 -> RESERVED"]
    B --> A2["Agent 2: ₹30,000 -> RESERVED (₹15k left)"]
    B --> A3["Agent 3: ₹25,000 -> DENIED (INSUFFICIENT_SHARED_BUDGET)"]
    P["Revoke Parent Lease"] --> C1["Cascade: Child Lease 1 Revoked"]
    P --> C2["Cascade: Grandchild Lease 2 Revoked"]
```

## 4. Agent Quarantine, Emergency Suspension & Authority Failure Handling

```mermaid
flowchart TD
    Q[Repeated Replay / Policy Violation] --> AQ[Authoritative Quarantine]
    AQ --> SR{Self-Restoration Attempt?}
    SR -- Yes --> DENY1[DENY: SELF_RESTORATION_FORBIDDEN]
    SR -- No, Human Approver --> REST[Authorized Restoration]
    OUT[Authority Service Unreachable / Timeout] --> FC[Fail-Closed: AUTHORITY_UNAVAILABLE]
```

## 5. Deployment Compatibility Assessment (CRITICAL)
- **Local SQLite (`sql.js` file persistence) CANNOT be assumed to persist on ephemeral serverless filesystems** (such as Vercel Serverless Functions, AWS Lambda, or Cloudflare Workers, where local disk is ephemeral and not shared across concurrent invocations).
- **Competition Static Deployment Path (\$0):** Both `apps/workbench` (Origin A) and `apps/service-agent` (Origin B) remain 100% independently deployable static HTTPS bundles (GitHub Pages + Vercel Hobby) passing OAW MVP Profile 0.3 Stage 1 conformance.
- **Production Authoritative Deployment Path:** Swap `SqliteAuthorityStore` for a PostgreSQL implementation of `TransactionalStorageAdapter` (e.g., Neon Postgres / Supabase / RDS) with zero changes to `AuthoritativeSecurityEngine` or lease contracts.
- **Known Residual Limitations:**
  - External third-party APIs outside the SQLite transaction boundary require idempotency keys & reconciliation; exactly-once execution across arbitrary external systems is not claimed.
  - Operations committed *before* a revocation event remain committed (accurately recorded, never falsely claimed prevented).
  - Quarantine enforces denial at AttestLease-managed enforcement points and does not terminate unmanaged remote agent processes.
