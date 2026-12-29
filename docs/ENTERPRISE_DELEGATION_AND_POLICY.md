# Enterprise Delegation, Business Policy Intelligence & Agent Control Plane

## 1. Enterprise Agent Control Plane Architecture

```mermaid
flowchart LR
    UI[AttestLease Workbench UI] --> AG[Agent Control Center L0-L3]
    UI --> BP[Business Policy Engine]
    UI --> RI[Contextual Risk Engine]
    UI --> CE[Consent & Approval Engine]
    UI --> DE[Delegation & Attenuation Engine]
    BP & RI & CE & DE --> AL[Adaptive Lease Authority]
    AL --> XO[Exact-Origin postMessage / OAW Bridge]
    XO --> SV[Origin B Service Agent Verifier]
    BP & RI & AG --> AU[Event-Driven Automation 8 Rules]
    AU --> NC[Risk Notification Center]
    AL & SV & AU --> EL[SHA-256 Execution Evidence Ledger]
```

## 2. Delegation Hierarchy (Enterprise Procurement Scenario)

```mermaid
flowchart TD
    ORG["Org Authority (Root Issuer)"] -->|₹80,000 · 60m · 4 ops| SUP["Procurement Supervisor (d0)"]
    SUP -->|read-only · 15m · ₹0| DISC["Supplier Discovery Agent (d1)"]
    SUP -->|read-only · 10m · ₹0| QUOTE["Quotation Comparison Agent (d1)"]
    SUP -->|write · 10m · max ₹40,000| PREP["Purchase Prep Agent (d1)"]
    SUP -->|irreversible · 5m · requireApproval=true| EXEC["Purchase Execution Agent (d1)"]
```

## 3. Adaptive Authorization & Business Policy Enforcement

```mermaid
sequenceDiagram
    participant A as Requesting Agent
    participant BP as BusinessPolicyEngine
    participant RI as ContextualRiskEngine
    participant AL as AdaptiveLeaseEngine

    A->>BP: evaluate(19-dimension context)
    BP-->>AL: Decision (DENY > HOLD > REQUIRE_APPROVAL > RESTRICT > ALLOW)
    A->>RI: assess(13 deterministic signals)
    RI-->>AL: Score (0-100), Classification, MaxTTL
    alt Hard Policy DENY
        AL-->>A: DENY (Risk score can NEVER override hard policy)
    else Permitted / Approval Required
        AL->>AL: Intersect permissions & take min(all TTL bounds)
        AL-->>A: Attenuated Operations, Bounded TTL, Explanations
    end
```

## 4. Approval Workflow & Separation of Duties

```mermaid
sequenceDiagram
    participant Req as Requester Agent
    participant CE as ConsentApprovalEngine
    participant H1 as Approver 1 (Finance)
    participant H2 as Approver 2 (Controller)

    Req->>CE: createRequest(boundParameters, requiredApprovals=2)
    CE->>CE: Compute SHA-256(canonical(boundParameters))
    Req--xCE: Attempt self-approval -> DENY (SELF_APPROVAL_FORBIDDEN)
    H1->>CE: approve() -> status: pending (1/2)
    H2->>CE: approve() -> status: approved (2/2)
    Req->>CE: verifyApprovalForExecution(actualParameters)
    CE-->>Req: ALLOW only if SHA-256 digest matches & unexpired
```

## 5. Risk-Triggered Automation Flow

```mermaid
flowchart LR
    E[Real Application Event] --> LG{Loop & Depth Guard}
    LG -- Duplicate / Depth >= 3 --> BL[BLOCKED_LOOP]
    LG -- Fresh --> R[Match Enabled Rules]
    R --> A{Action in Allowlist?}
    A -- No --> REJ[REJECTED_ACTION]
    A -- Yes --> EX[Execute Permitted Action & Emit Notification]
```

## 6. Explicit Security Guarantees & Limitations (OAW-03)
- **Deterministic Final Authority:** All policy, attenuation, approval, and lifecycle checks are deterministic TypeScript code; no arbitrary user JS (`eval`) is ever executed, and LLM/risk advisories never override hard policy `DENY`.
- **Individual Spending Limits vs. Cumulative Shared Budgets:** OAW-03 enforces **per-transaction** spending limits (`maxTransactionAmount`). Aggregate/cumulative shared budgets across concurrent agents require authoritative atomic accounting (assigned to **OAW-04**).
- **Replay Protection & Distributed Revocation:** Authoritative cross-client nonce consumption and distributed revocation/quarantine propagation remain assigned to **OAW-04**. Local pause/quarantine applies strictly to AttestLease-managed enforcement points.
- **Autonomy Levels:** `L0–L3` are enforced in OAW-03; `L4` and `L5` remain explicitly marked planned and unsupported.
