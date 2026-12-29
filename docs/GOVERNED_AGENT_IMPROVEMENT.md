# Governed Agent Improvement, Version Comparison & Safe Rollback

**Package:** `@agenticvaradhi/improvement` (re-exported via `@agenticvaradhi/sdk`)  
**UI Route:** Workbench `#/improvement-studio` (Business, Builder & Developer modes)

AgenticVaradhi provides an evidence-driven, governed improvement lifecycle for autonomous agents and workflows. Configuration changes are versioned as immutable snapshots, evaluated against paired deterministic scenarios before activation, gated by explicit approval and safety policies, promoted atomically with in-flight execution pinning, and rolled back non-destructively when needed.

> **Important Scope Notice:** AgenticVaradhi's improvement engine changes **structured agent and workflow configurations** (prompts, model settings, policies, budgets, context bindings, and workflow graphs). It does **not** automatically retrain foundation models or silently mutate active agents.

---

## 1. Architecture & Version Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> active: Initial Baseline
    active --> draft: Clone as Draft
    draft --> candidate: Freeze Immutable Snapshot
    draft --> [*]: Discard Draft
    candidate --> evaluated: Attach Tamper-Evident Eval Evidence
    evaluated --> approved: Approval Decision (Approved)
    evaluated --> rejected: Approval Decision (Rejected)
    approved --> active: Atomic Promotion (Policy Gate PASS)
    active --> archived: Superseded by New Active
    active --> rolled_back: Governed Rollback
    archived --> active: Restored via Rollback
```

### Immutable Version Registry Data Model (`agenticvaradhi.version-snapshot/v1`)

Each `AgentWorkflowVersion` captures:
- **Identity & Lineage:** `versionId`, `agentId`, `tenantId`, `workspaceId`, `versionNumber`, `versionLabel`, `parentVersionId`, `lineage[]`
- **Integrity:** `canonicalHash` (`sha256:...` over sorted-key canonical JSON of the full configuration)
- **Complete Configuration Snapshot:** `agentDefinition`, `workflowGraph`, `modelConfig`, `toolPermissions`, `contextBindings`, `memoryConfig`, `governancePolicies`, `executionBudgets`, `evaluationCriteria`
- **Governance & Evidence:** `state`, `evaluationEvidence[]` (each signed with `evidenceDigest`), `approvalHistory[]`, `promotionHistory[]`

---

## 2. Evaluation & Governed Promotion Sequence

```mermaid
sequenceDiagram
    participant U as User / Developer
    participant R as VersionRegistryStore
    participant E as Paired Evaluator & Scenario Lab
    participant G as Promotion Policy Gate

    U->>R: cloneVersionAsDraft(activeVersionId)
    U->>R: applyRecommendationToDraft(draftId, rec)
    U->>R: submitDraftAsCandidate(draftId)
    U->>E: evaluateVersionCandidate(baseline, candidate, scenarios, seed)
    E-->>U: VersionEvaluationEvidence (verdict + evidenceDigest)
    U->>R: attachEvaluationEvidence(candidateId, evidence)
    U->>R: submitApprovalDecision(candidateId, "approved")
    U->>G: promoteCandidate(candidateId, expectedActiveVersionId, idempotencyKey)
    G->>G: Verify digest, candidateHash match, zero safety regressions, permissions, SoD, active pointer
    G->>R: Write activation journal -> Atomic active pointer switch -> Clear journal
    R-->>U: New Active Version (in-flight runs remain pinned to prior version)
```

---

## 3. Safe Rollback & Interrupted Activation Recovery

```mermaid
sequenceDiagram
    participant O as Operator
    participant R as VersionRegistryStore
    participant F as In-Flight Executions

    O->>R: rollbackActiveVersion(agentId, targetVersionId, reason)
    R->>R: Verify domain compatibility, approved state & policy revalidation
    R->>R: Mark current active -> rolled_back (evidence preserved)
    R->>R: Restore target -> active atomically
    F-->>F: Running workflows remain pinned to starting versionId
    R-->>O: RollbackResult + Irreversible External Side-Effect Notice + Compensation Guidance
```

> **Irreversible External Side-Effects Notice:** Configuration rollback restores the active agent and workflow version pointer for future executions only. It **does not** automatically reverse external payments, emails, webhooks, or third-party API writes already executed. Operators must inspect execution traces and initiate manual compensation where required.

---

## 4. SDK Integration Example

```ts
import {
  BUILTIN_SCENARIO_CATALOGUE,
  DEFAULT_LOCAL_ACTOR,
  analyzeExecutionEvidenceForImprovements,
  createSeededImprovementRegistry,
  evaluateVersionCandidate,
  runShadowEvaluation,
} from "@agenticvaradhi/sdk";

const { registry, initialEvidenceRuns } = createSeededImprovementRegistry();
const active = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!;

// 1. Identify deterministic rule-based improvement opportunities
const recs = analyzeExecutionEvidenceForImprovements({
  version: active,
  simulationRuns: initialEvidenceRuns,
});

// 2. Clone active -> apply recommendation without modifying active
const draft = registry.cloneVersionAsDraft({
  actor: DEFAULT_LOCAL_ACTOR,
  sourceVersionId: active.versionId,
  changeSummary: "Enable deterministic fallback",
});
const patched = registry.applyRecommendationToDraft({
  actor: DEFAULT_LOCAL_ACTOR,
  draftVersionId: draft.versionId,
  recommendation: recs[0],
});
const candidate = registry.submitDraftAsCandidate({
  actor: DEFAULT_LOCAL_ACTOR,
  versionId: patched.versionId,
});

// 3. Independent paired evaluation + isolated shadow run
const scenarios = BUILTIN_SCENARIO_CATALOGUE.filter((s) => s.domain === "procurement").slice(0, 2);
const evalOut = evaluateVersionCandidate({
  baseline: active,
  candidate,
  scenarios,
  seed: 42,
  evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
});
registry.attachEvaluationEvidence({
  actor: DEFAULT_LOCAL_ACTOR,
  versionId: candidate.versionId,
  evidence: evalOut.evidence,
});

const shadow = runShadowEvaluation({
  baseline: active,
  candidate,
  scenario: scenarios[0],
  seed: 101,
  canarySharePctSimulated: 10,
});
```

---

## 5. Security, Threat Model & Honest Local Limitations

- **Immutability:** Published versions (`candidate`, `evaluated`, `approved`, `active`, `rejected`, `archived`, `rolled_back`) reject mutation with `IMMUTABLE_VERSION_ERROR`.
- **Tamper & Stale Evidence Detection:** `evaluatePromotionGate()` verifies both `computeEvidenceDigest()` and `evidence.candidateHash === version.canonicalHash`.
- **Permission Expansion Guard:** Added capabilities, increased delegation depth, disabled prompt-injection defense, disabled budget caps, or weakened human approval gates block promotion unless explicitly authorized by an actor holding `version:approve_permission_expansion`.
- **Tenant & Workspace Isolation:** Every registry operation enforces `tenantId` and `workspaceId` equality.
- **Secret Redaction:** `validateVersionConfiguration()` rejects embedded API keys, Bearer tokens, passwords, and private key blocks.
- **Local Storage Limitation:** Browser `localStorage` persistence supports local single-machine restart recovery (`J20`) and offline drafts, but does **not** provide distributed multi-node consensus or enterprise SSO identity verification. Production multi-node deployments require an external transactional database and identity provider.
