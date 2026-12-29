import {
  PROMOTION_POLICY_SCHEMA_VERSION,
  VERSION_SNAPSHOT_SCHEMA_VERSION,
  computeCanonicalConfigHash,
  computeEvidenceDigest,
  deepCloneConfig,
  validateVersionConfiguration,
  type ActorContext,
  type AgentWorkflowVersion,
  type ApprovalPolicyConfig,
  type ApprovalRecord,
  type ImprovementConfigPatch,
  type ImprovementRecommendation,
  type InFlightExecutionRecord,
  type PendingActivationJournal,
  type VersionConfigurationSnapshot,
  type VersionEvaluationEvidence,
  type VersionLifecycleState,
} from "./schema";
import { applyPatchesToConfig, detectPermissionExpansions } from "./diffAndRecommend";

export const DEFAULT_APPROVAL_POLICY: ApprovalPolicyConfig = {
  schemaVersion: PROMOTION_POLICY_SCHEMA_VERSION,
  policyId: "policy-local-default-v1",
  name: "Local Single-Developer Governed Policy",
  singleDeveloperLocalMode: true,
  requireSeparationOfDuties: false,
  minApprovers: 1,
  requireExplicitPermissionExpansionApproval: true,
  maxEvidenceAgeMs: 24 * 60 * 60 * 1000, // 24 hours
};

export const ENTERPRISE_APPROVAL_POLICY: ApprovalPolicyConfig = {
  schemaVersion: PROMOTION_POLICY_SCHEMA_VERSION,
  policyId: "policy-enterprise-sod-v1",
  name: "Enterprise Separation-of-Duties Policy",
  singleDeveloperLocalMode: false,
  requireSeparationOfDuties: true,
  minApprovers: 1,
  requireExplicitPermissionExpansionApproval: true,
  maxEvidenceAgeMs: 12 * 60 * 60 * 1000,
};

export const IRREVERSIBLE_SIDE_EFFECT_NOTICE =
  "Configuration rollback restores the active agent and workflow version pointer for future runs only. It does NOT automatically reverse external payments, emails, webhooks, API writes, or other real-world side effects already executed.";

export interface PromotionGateResult {
  allowed: boolean;
  verdict: "PASS" | "FAIL" | "PARTIAL" | "INCONCLUSIVE";
  blockingReasons: string[];
  warnings: string[];
  permissionExpansionsDetected: number;
}

export interface RollbackResult {
  rolledBackFromVersionId: string;
  restoredVersionId: string;
  activeVersion: AgentWorkflowVersion;
  compatibilityChecksPassed: boolean;
  policyRevalidated: boolean;
  irreversibleSideEffectNotice: string;
  compensationGuidance: string[];
}

export interface RegistrySerializedSnapshot {
  schemaVersion: "agenticvaradhi.version-registry-snapshot/v1";
  exportedAt: string;
  approvalPolicy: ApprovalPolicyConfig;
  versions: AgentWorkflowVersion[];
  activePointers: Record<string, string>; // key: `${tenantId}::${workspaceId}::${agentId}` -> versionId
  pendingActivations: PendingActivationJournal[];
  inFlightExecutions: InFlightExecutionRecord[];
  processedIdempotencyKeys: Record<string, string>; // key -> versionId
}

export interface VersionRegistryPersistence {
  load(): RegistrySerializedSnapshot | null;
  save(snapshot: RegistrySerializedSnapshot): void;
}

export class LocalStorageVersionPersistence implements VersionRegistryPersistence {
  constructor(private readonly storageKey = "agenticvaradhi.versionRegistry.v1") {}

  load(): RegistrySerializedSnapshot | null {
    try {
      if (typeof localStorage === "undefined") return null;
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return null;
      return JSON.parse(raw) as RegistrySerializedSnapshot;
    } catch {
      return null;
    }
  }

  save(snapshot: RegistrySerializedSnapshot): void {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(this.storageKey, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors in constrained browsers
    }
  }
}

export class InMemoryVersionPersistence implements VersionRegistryPersistence {
  private data: string | null = null;
  load(): RegistrySerializedSnapshot | null {
    return this.data ? (JSON.parse(this.data) as RegistrySerializedSnapshot) : null;
  }
  save(snapshot: RegistrySerializedSnapshot): void {
    this.data = JSON.stringify(snapshot);
  }
}

const IMMUTABLE_STATES = new Set<VersionLifecycleState>([
  "candidate",
  "evaluated",
  "approved",
  "active",
  "rejected",
  "archived",
  "rolled_back",
]);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export class VersionRegistryStore {
  private versions = new Map<string, AgentWorkflowVersion>();
  private activePointers = new Map<string, string>();
  private pendingActivations = new Map<string, PendingActivationJournal>();
  private inFlightExecutions = new Map<string, InFlightExecutionRecord>();
  private processedIdempotencyKeys = new Map<string, string>();
  private approvalPolicy: ApprovalPolicyConfig;
  private persistence?: VersionRegistryPersistence;

  constructor(options?: {
    approvalPolicy?: ApprovalPolicyConfig;
    persistence?: VersionRegistryPersistence;
  }) {
    this.approvalPolicy = options?.approvalPolicy ?? DEFAULT_APPROVAL_POLICY;
    this.persistence = options?.persistence;
    if (this.persistence) {
      const saved = this.persistence.load();
      if (saved) {
        this.importSnapshot(saved);
      }
    }
  }

  private scopeKey(tenantId: string, workspaceId: string, agentId: string): string {
    return `${tenantId}::${workspaceId}::${agentId}`;
  }

  private persist(): void {
    if (!this.persistence) return;
    this.persistence.save(this.exportSnapshot());
  }

  private assertPermission(
    actor: ActorContext,
    permission: ActorContext["permissions"][number]
  ): void {
    if (!actor.permissions.includes(permission)) {
      throw new Error(
        `AUTHORIZATION_DENIED: Actor "${actor.actorId}" (${actor.role}) lacks required permission "${permission}".`
      );
    }
  }

  private assertTenantScope(actor: ActorContext, version: AgentWorkflowVersion): void {
    if (version.tenantId !== actor.tenantId || version.workspaceId !== actor.workspaceId) {
      throw new Error(
        `TENANT_ISOLATION_VIOLATION: Actor "${actor.actorId}" in ${actor.tenantId}/${actor.workspaceId} cannot access version "${version.versionId}" owned by ${version.tenantId}/${version.workspaceId}.`
      );
    }
  }

  getApprovalPolicy(): ApprovalPolicyConfig {
    return deepCloneConfig(this.approvalPolicy);
  }

  setApprovalPolicy(policy: ApprovalPolicyConfig): void {
    this.approvalPolicy = deepCloneConfig(policy);
    this.persist();
  }

  listVersions(actor: ActorContext, agentId?: string): AgentWorkflowVersion[] {
    this.assertPermission(actor, "version:read");
    return Array.from(this.versions.values())
      .filter(
        (v) =>
          v.tenantId === actor.tenantId &&
          v.workspaceId === actor.workspaceId &&
          (!agentId || v.agentId === agentId)
      )
      .sort((a, b) => a.versionNumber - b.versionNumber)
      .map((v) => deepCloneConfig(v));
  }

  getVersion(actor: ActorContext, versionId: string): AgentWorkflowVersion {
    this.assertPermission(actor, "version:read");
    const version = this.versions.get(versionId);
    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Version "${versionId}" does not exist.`);
    }
    this.assertTenantScope(actor, version);
    return deepCloneConfig(version);
  }

  getActiveVersion(actor: ActorContext, agentId: string): AgentWorkflowVersion | null {
    this.assertPermission(actor, "version:read");
    const activeId = this.activePointers.get(
      this.scopeKey(actor.tenantId, actor.workspaceId, agentId)
    );
    if (!activeId) return null;
    const v = this.versions.get(activeId);
    return v ? deepCloneConfig(v) : null;
  }

  listAgentIds(actor: ActorContext): string[] {
    this.assertPermission(actor, "version:read");
    const set = new Set<string>();
    for (const v of this.versions.values()) {
      if (v.tenantId === actor.tenantId && v.workspaceId === actor.workspaceId) {
        set.add(v.agentId);
      }
    }
    return Array.from(set).sort();
  }

  createInitialActiveVersion(input: {
    actor: ActorContext;
    config: VersionConfigurationSnapshot;
    versionLabel?: string;
    changeSummary: string;
    businessObjective: string;
    nowIso?: string;
  }): AgentWorkflowVersion {
    this.assertPermission(input.actor, "version:create");
    const validation = validateVersionConfiguration(input.config);
    if (!validation.valid) {
      throw new Error(`INVALID_VERSION_CONFIG: ${validation.errors.join(" ")}`);
    }
    const agentId = input.config.agentDefinition.agentId;
    const scope = this.scopeKey(input.actor.tenantId, input.actor.workspaceId, agentId);
    if (this.activePointers.has(scope)) {
      throw new Error(
        `ACTIVE_VERSION_EXISTS: Agent "${agentId}" already has an active version. Clone it to create a new draft.`
      );
    }
    const now = input.nowIso ?? new Date().toISOString();
    const versionId = makeId(`ver-${agentId.slice(0, 12)}`);
    const clonedConfig = deepCloneConfig(input.config);
    const canonicalHash = computeCanonicalConfigHash(clonedConfig);
    const version: AgentWorkflowVersion = {
      schemaVersion: VERSION_SNAPSHOT_SCHEMA_VERSION,
      versionId,
      agentId,
      tenantId: input.actor.tenantId,
      workspaceId: input.actor.workspaceId,
      versionNumber: 1,
      versionLabel: input.versionLabel ?? "v1.0.0",
      parentVersionId: null,
      lineage: [versionId],
      createdAt: now,
      updatedAt: now,
      authorId: input.actor.actorId,
      authorName: input.actor.displayName,
      changeSummary: input.changeSummary,
      businessObjective: input.businessObjective,
      canonicalHash,
      state: "active",
      appliedRecommendationIds: [],
      config: clonedConfig,
      evaluationEvidence: [],
      approvalHistory: [],
      promotionHistory: [
        {
          eventId: makeId("evt"),
          timestamp: now,
          action: "activated",
          actorId: input.actor.actorId,
          actorRole: input.actor.role,
          toState: "active",
          detail: "Initial baseline version registered and activated.",
        },
      ],
    };
    this.versions.set(versionId, version);
    this.activePointers.set(scope, versionId);
    this.persist();
    return deepCloneConfig(version);
  }

  cloneVersionAsDraft(input: {
    actor: ActorContext;
    sourceVersionId: string;
    versionLabel?: string;
    changeSummary: string;
    businessObjective?: string;
    offlineCreated?: boolean;
    nowIso?: string;
  }): AgentWorkflowVersion {
    this.assertPermission(input.actor, "version:create");
    const source = this.versions.get(input.sourceVersionId);
    if (!source) {
      throw new Error(`VERSION_NOT_FOUND: Source version "${input.sourceVersionId}" not found.`);
    }
    this.assertTenantScope(input.actor, source);

    const existingForAgent = this.listVersions(input.actor, source.agentId);
    const nextNumber =
      existingForAgent.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;
    const now = input.nowIso ?? new Date().toISOString();
    const versionId = makeId(`ver-${source.agentId.slice(0, 12)}`);
    const clonedConfig = deepCloneConfig(source.config);
    const draft: AgentWorkflowVersion = {
      schemaVersion: VERSION_SNAPSHOT_SCHEMA_VERSION,
      versionId,
      agentId: source.agentId,
      tenantId: source.tenantId,
      workspaceId: source.workspaceId,
      versionNumber: nextNumber,
      versionLabel: input.versionLabel ?? `v1.${nextNumber - 1}.0-draft`,
      parentVersionId: source.versionId,
      lineage: [...source.lineage, versionId],
      createdAt: now,
      updatedAt: now,
      authorId: input.actor.actorId,
      authorName: input.actor.displayName,
      changeSummary: input.changeSummary,
      businessObjective: input.businessObjective ?? source.businessObjective,
      canonicalHash: computeCanonicalConfigHash(clonedConfig),
      state: "draft",
      offlineCreated: input.offlineCreated ?? false,
      appliedRecommendationIds: [],
      config: clonedConfig,
      evaluationEvidence: [],
      approvalHistory: [],
      promotionHistory: [
        {
          eventId: makeId("evt"),
          timestamp: now,
          action: "created",
          actorId: input.actor.actorId,
          actorRole: input.actor.role,
          toState: "draft",
          detail: `Cloned from ${source.versionLabel} (${source.versionId}). Active version untouched.`,
        },
      ],
    };
    this.versions.set(versionId, draft);
    this.persist();
    return deepCloneConfig(draft);
  }

  updateDraftConfiguration(input: {
    actor: ActorContext;
    versionId: string;
    updater: (config: VersionConfigurationSnapshot) => VersionConfigurationSnapshot;
    changeSummary?: string;
    businessObjective?: string;
    appliedRecommendationId?: string;
    nowIso?: string;
  }): AgentWorkflowVersion {
    this.assertPermission(input.actor, "version:edit_draft");
    const existing = this.versions.get(input.versionId);
    if (!existing) {
      throw new Error(`VERSION_NOT_FOUND: Version "${input.versionId}" not found.`);
    }
    this.assertTenantScope(input.actor, existing);
    if (IMMUTABLE_STATES.has(existing.state)) {
      throw new Error(
        `IMMUTABLE_VERSION_ERROR: Version "${existing.versionLabel}" is in immutable state "${existing.state}". Clone it to create a new draft instead.`
      );
    }
    const nextConfig = input.updater(deepCloneConfig(existing.config));
    const validation = validateVersionConfiguration(nextConfig);
    if (!validation.valid) {
      throw new Error(`INVALID_VERSION_CONFIG: ${validation.errors.join(" ")}`);
    }
    const now = input.nowIso ?? new Date().toISOString();
    existing.config = nextConfig;
    existing.canonicalHash = computeCanonicalConfigHash(nextConfig);
    existing.updatedAt = now;
    if (input.changeSummary) existing.changeSummary = input.changeSummary;
    if (input.businessObjective) existing.businessObjective = input.businessObjective;
    if (
      input.appliedRecommendationId &&
      !existing.appliedRecommendationIds.includes(input.appliedRecommendationId)
    ) {
      existing.appliedRecommendationIds.push(input.appliedRecommendationId);
    }
    this.persist();
    return deepCloneConfig(existing);
  }

  applyRecommendationToDraft(input: {
    actor: ActorContext;
    draftVersionId: string;
    recommendation: ImprovementRecommendation;
    nowIso?: string;
  }): AgentWorkflowVersion {
    return this.updateDraftConfiguration({
      actor: input.actor,
      versionId: input.draftVersionId,
      updater: (cfg) => applyPatchesToConfig(cfg, input.recommendation.proposedPatches),
      changeSummary: `Applied recommendation: ${input.recommendation.title}`,
      appliedRecommendationId: input.recommendation.recommendationId,
      nowIso: input.nowIso,
    });
  }

  restoreDraftSectionFromParent(input: {
    actor: ActorContext;
    draftVersionId: string;
    section: ImprovementConfigPatch["section"];
    nowIso?: string;
  }): AgentWorkflowVersion {
    const draft = this.getVersion(input.actor, input.draftVersionId);
    if (!draft.parentVersionId) {
      throw new Error("NO_PARENT_VERSION: Draft has no parent version to restore from.");
    }
    const parent = this.getVersion(input.actor, draft.parentVersionId);
    return this.updateDraftConfiguration({
      actor: input.actor,
      versionId: input.draftVersionId,
      updater: (cfg) => {
        const next = deepCloneConfig(cfg);
        (next as unknown as Record<string, unknown>)[input.section] = deepCloneConfig(
          (parent.config as unknown as Record<string, unknown>)[input.section]
        );
        return next;
      },
      changeSummary: `Restored ${input.section} from ${parent.versionLabel}`,
      nowIso: input.nowIso,
    });
  }

  discardDraft(actor: ActorContext, versionId: string): boolean {
    this.assertPermission(actor, "version:edit_draft");
    const existing = this.versions.get(versionId);
    if (!existing) return false;
    this.assertTenantScope(actor, existing);
    if (existing.state !== "draft") {
      throw new Error(
        `CANNOT_DISCARD_PUBLISHED: Only draft versions can be discarded; "${existing.versionLabel}" is "${existing.state}".`
      );
    }
    this.versions.delete(versionId);
    this.persist();
    return true;
  }

  submitDraftAsCandidate(input: {
    actor: ActorContext;
    versionId: string;
    nowIso?: string;
  }): AgentWorkflowVersion {
    this.assertPermission(input.actor, "version:create");
    const version = this.versions.get(input.versionId);
    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Version "${input.versionId}" not found.`);
    }
    this.assertTenantScope(input.actor, version);
    if (version.state !== "draft") {
      throw new Error(
        `INVALID_STATE_TRANSITION: Only drafts can be submitted as candidates (current: "${version.state}").`
      );
    }
    const validation = validateVersionConfiguration(version.config);
    if (!validation.valid) {
      throw new Error(`INVALID_VERSION_CONFIG: ${validation.errors.join(" ")}`);
    }
    const now = input.nowIso ?? new Date().toISOString();
    version.state = "candidate";
    version.versionLabel = version.versionLabel.replace(/-draft$/, "-cand");
    version.updatedAt = now;
    version.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: "submitted_candidate",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: "draft",
      toState: "candidate",
      detail: `Frozen as immutable candidate (hash ${version.canonicalHash.slice(0, 19)}).`,
    });
    this.persist();
    return deepCloneConfig(version);
  }

  attachEvaluationEvidence(input: {
    actor: ActorContext;
    versionId: string;
    evidence: VersionEvaluationEvidence;
    nowIso?: string;
  }): AgentWorkflowVersion {
    this.assertPermission(input.actor, "version:evaluate");
    const version = this.versions.get(input.versionId);
    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Version "${input.versionId}" not found.`);
    }
    this.assertTenantScope(input.actor, version);

    // Verify tamper-evident digest before attaching
    const { evidenceDigest, ...unsigned } = input.evidence;
    const expectedDigest = computeEvidenceDigest(unsigned);
    if (evidenceDigest !== expectedDigest) {
      throw new Error(
        "TAMPERED_EVALUATION_EVIDENCE: Evaluation evidence digest mismatch; refusing to attach tampered record."
      );
    }

    const now = input.nowIso ?? new Date().toISOString();
    version.evaluationEvidence.push(deepCloneConfig(input.evidence));
    if (version.state === "candidate") {
      version.state = "evaluated";
    }
    version.updatedAt = now;
    version.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: "evaluated",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: "candidate",
      toState: version.state,
      detail: `Evaluation ${input.evidence.evidenceId} recorded (${input.evidence.verdict}, ${input.evidence.comparisonClassification}).`,
    });
    this.persist();
    return deepCloneConfig(version);
  }

  requestApproval(input: {
    actor: ActorContext;
    versionId: string;
    comment: string;
    nowIso?: string;
  }): ApprovalRecord {
    this.assertPermission(input.actor, "version:request_approval");
    const version = this.versions.get(input.versionId);
    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Version "${input.versionId}" not found.`);
    }
    this.assertTenantScope(input.actor, version);
    if (version.state !== "evaluated" && version.state !== "candidate") {
      throw new Error(
        `INVALID_STATE_TRANSITION: Approval can only be requested for candidate or evaluated versions (current: "${version.state}").`
      );
    }
    const now = input.nowIso ?? new Date().toISOString();
    const record: ApprovalRecord = {
      approvalId: makeId("apr"),
      versionId: version.versionId,
      candidateHash: version.canonicalHash,
      requestedBy: input.actor.actorId,
      requestedAt: now,
      decision: "pending",
      comment: input.comment,
      permissionExpansionApproved: false,
      singleDeveloperLocalMode: this.approvalPolicy.singleDeveloperLocalMode,
    };
    version.approvalHistory.push(record);
    version.updatedAt = now;
    version.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: "approval_requested",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: version.state,
      toState: version.state,
      detail: `Approval requested: ${input.comment}`,
    });
    this.persist();
    return deepCloneConfig(record);
  }

  submitApprovalDecision(input: {
    actor: ActorContext;
    versionId: string;
    decision: "approved" | "rejected";
    comment: string;
    approvePermissionExpansion?: boolean;
    nowIso?: string;
  }): AgentWorkflowVersion {
    this.assertPermission(input.actor, "version:approve");
    const version = this.versions.get(input.versionId);
    if (!version) {
      throw new Error(`VERSION_NOT_FOUND: Version "${input.versionId}" not found.`);
    }
    this.assertTenantScope(input.actor, version);

    if (
      this.approvalPolicy.requireSeparationOfDuties &&
      version.authorId === input.actor.actorId
    ) {
      throw new Error(
        `SEPARATION_OF_DUTIES_VIOLATION: Policy "${this.approvalPolicy.name}" prohibits author "${input.actor.actorId}" from approving their own candidate.`
      );
    }

    if (input.approvePermissionExpansion) {
      this.assertPermission(input.actor, "version:approve_permission_expansion");
    }

    const now = input.nowIso ?? new Date().toISOString();
    const pending = version.approvalHistory.find((a) => a.decision === "pending");
    if (pending) {
      pending.decision = input.decision;
      pending.reviewerId = input.actor.actorId;
      pending.reviewerName = input.actor.displayName;
      pending.reviewerRole = input.actor.role;
      pending.decidedAt = now;
      pending.comment = input.comment;
      pending.permissionExpansionApproved = Boolean(input.approvePermissionExpansion);
      pending.singleDeveloperLocalMode = this.approvalPolicy.singleDeveloperLocalMode;
    } else {
      version.approvalHistory.push({
        approvalId: makeId("apr"),
        versionId: version.versionId,
        candidateHash: version.canonicalHash,
        requestedBy: version.authorId,
        requestedAt: now,
        decision: input.decision,
        reviewerId: input.actor.actorId,
        reviewerName: input.actor.displayName,
        reviewerRole: input.actor.role,
        decidedAt: now,
        comment: input.comment,
        permissionExpansionApproved: Boolean(input.approvePermissionExpansion),
        singleDeveloperLocalMode: this.approvalPolicy.singleDeveloperLocalMode,
      });
    }

    const prevState = version.state;
    version.state = input.decision === "approved" ? "approved" : "rejected";
    version.updatedAt = now;
    version.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: input.decision === "approved" ? "approved" : "rejected",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: prevState,
      toState: version.state,
      detail: `${input.decision.toUpperCase()} by ${input.actor.displayName} (${
        this.approvalPolicy.singleDeveloperLocalMode
          ? "single-developer local mode"
          : "governed reviewer"
      }): ${input.comment}`,
    });
    this.persist();
    return deepCloneConfig(version);
  }

  evaluatePromotionGate(
    actor: ActorContext,
    versionId: string,
    options?: { offlineContext?: boolean; nowMs?: number }
  ): PromotionGateResult {
    const version = this.getVersion(actor, versionId);
    const active = this.getActiveVersion(actor, version.agentId);
    const blockingReasons: string[] = [];
    const warnings: string[] = [];

    if (options?.offlineContext) {
      blockingReasons.push(
        "OFFLINE_PROMOTION_BLOCKED: Activation cannot bypass authoritative online governance checks while offline."
      );
    }

    if (version.state === "rejected" || version.state === "archived") {
      blockingReasons.push(`Candidate is in "${version.state}" state and cannot be promoted.`);
    }

    const configValidation = validateVersionConfiguration(version.config);
    if (!configValidation.valid) {
      blockingReasons.push(`Invalid configuration: ${configValidation.errors.join(" ")}`);
    }

    // Check evaluation evidence
    const latestEvidence = version.evaluationEvidence[version.evaluationEvidence.length - 1];
    if (!latestEvidence) {
      blockingReasons.push("Missing required evaluation evidence for candidate.");
    } else {
      const { evidenceDigest, ...unsigned } = latestEvidence;
      if (computeEvidenceDigest(unsigned) !== evidenceDigest) {
        blockingReasons.push("Evaluation evidence digest failed tamper verification.");
      }
      if (latestEvidence.candidateHash !== version.canonicalHash) {
        blockingReasons.push(
          `Stale or mismatched evaluation evidence: evaluated hash ${latestEvidence.candidateHash.slice(0, 16)} does not match candidate hash ${version.canonicalHash.slice(0, 16)}.`
        );
      }
      const nowMs = options?.nowMs ?? Date.now();
      const ageMs = nowMs - Date.parse(latestEvidence.evaluatedAt);
      if (Number.isFinite(ageMs) && ageMs > this.approvalPolicy.maxEvidenceAgeMs) {
        blockingReasons.push("Evaluation evidence has expired relative to policy maxEvidenceAgeMs.");
      }
      if (latestEvidence.safetyRegressionDetected) {
        blockingReasons.push(
          "Critical safety or governance regression detected. A higher aggregate score cannot override a safety failure."
        );
      }
      if (!latestEvidence.mandatoryAssertionsPassed) {
        blockingReasons.push("One or more mandatory evaluation assertions failed.");
      }
      if (latestEvidence.verdict === "FAIL") {
        blockingReasons.push("Evaluation verdict is FAIL.");
      } else if (latestEvidence.verdict === "INCONCLUSIVE") {
        warnings.push("Evaluation verdict is INCONCLUSIVE (no measurable delta over baseline).");
      }
    }

    // Check permission expansion relative to active baseline
    const permissionExpansions = active
      ? detectPermissionExpansions(active.config, version.config)
      : [];
    const validApprovals = version.approvalHistory.filter(
      (a) => a.decision === "approved" && a.candidateHash === version.canonicalHash
    );
    if (validApprovals.length < this.approvalPolicy.minApprovers) {
      blockingReasons.push(
        `Missing required approval (${validApprovals.length}/${this.approvalPolicy.minApprovers} valid approvals for current candidate hash).`
      );
    }
    if (
      permissionExpansions.length > 0 &&
      this.approvalPolicy.requireExplicitPermissionExpansionApproval
    ) {
      const expansionApproved = validApprovals.some((a) => a.permissionExpansionApproved);
      if (!expansionApproved) {
        blockingReasons.push(
          `Unauthorized permission or governance expansion detected (${permissionExpansions
            .map((p) => p.dimension)
            .join(", ")}). Explicit security approval required.`
        );
      }
    }

    const allowed = blockingReasons.length === 0;
    const verdict: PromotionGateResult["verdict"] = !allowed
      ? "FAIL"
      : latestEvidence?.verdict === "INCONCLUSIVE"
      ? "INCONCLUSIVE"
      : latestEvidence?.verdict === "PARTIAL"
      ? "PARTIAL"
      : "PASS";

    return {
      allowed,
      verdict,
      blockingReasons,
      warnings,
      permissionExpansionsDetected: permissionExpansions.length,
    };
  }

  promoteCandidate(input: {
    actor: ActorContext;
    versionId: string;
    expectedActiveVersionId: string | null;
    idempotencyKey?: string;
    offlineContext?: boolean;
    simulateInterruptAfterPrepare?: boolean;
    nowIso?: string;
  }): {
    promoted: boolean;
    activeVersion: AgentWorkflowVersion;
    idempotentReplay: boolean;
    gate: PromotionGateResult;
  } {
    this.assertPermission(input.actor, "version:promote");

    // Idempotent replay check
    if (input.idempotencyKey && this.processedIdempotencyKeys.has(input.idempotencyKey)) {
      const existingVersionId = this.processedIdempotencyKeys.get(input.idempotencyKey)!;
      const existingVersion = this.getVersion(input.actor, existingVersionId);
      return {
        promoted: true,
        activeVersion: existingVersion,
        idempotentReplay: true,
        gate: {
          allowed: true,
          verdict: "PASS",
          blockingReasons: [],
          warnings: ["Idempotent replay: promotion was already completed for this key."],
          permissionExpansionsDetected: 0,
        },
      };
    }

    const candidate = this.versions.get(input.versionId);
    if (!candidate) {
      throw new Error(`VERSION_NOT_FOUND: Candidate "${input.versionId}" not found.`);
    }
    this.assertTenantScope(input.actor, candidate);

    const scope = this.scopeKey(candidate.tenantId, candidate.workspaceId, candidate.agentId);
    if (this.pendingActivations.has(scope)) {
      throw new Error(
        `INTERRUPTED_ACTIVATION_PENDING: Agent "${candidate.agentId}" has an unresolved interrupted activation. Run recoverInterruptedActivation() first.`
      );
    }

    // Concurrent promotion conflict detection
    const currentActiveId = this.activePointers.get(scope) ?? null;
    if (currentActiveId !== input.expectedActiveVersionId) {
      throw new Error(
        `CONCURRENT_PROMOTION_CONFLICT: Expected active version "${input.expectedActiveVersionId}" but current active pointer is "${currentActiveId}". Refresh and re-verify before promoting.`
      );
    }

    const gate = this.evaluatePromotionGate(input.actor, input.versionId, {
      offlineContext: input.offlineContext,
    });
    if (!gate.allowed) {
      throw new Error(`PROMOTION_GATE_BLOCKED: ${gate.blockingReasons.join(" | ")}`);
    }

    const now = input.nowIso ?? new Date().toISOString();
    const idemKey = input.idempotencyKey ?? makeId("idem");

    // Phase 1: Write durable activation journal
    const journal: PendingActivationJournal = {
      journalId: makeId("jrn"),
      agentId: candidate.agentId,
      tenantId: candidate.tenantId,
      workspaceId: candidate.workspaceId,
      previousActiveVersionId: currentActiveId,
      targetVersionId: candidate.versionId,
      targetHash: candidate.canonicalHash,
      startedAt: now,
      actorId: input.actor.actorId,
      idempotencyKey: idemKey,
      phase: "prepared",
    };
    this.pendingActivations.set(scope, journal);
    candidate.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: "activation_started",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: candidate.state,
      toState: candidate.state,
      detail: `Prepared atomic activation journal ${journal.journalId}.`,
      idempotencyKey: idemKey,
    });
    this.persist();

    if (input.simulateInterruptAfterPrepare) {
      throw new Error(
        `SIMULATED_ACTIVATION_INTERRUPTION: Activation interrupted after journal ${journal.journalId}; previous active pointer "${currentActiveId}" remains intact until recovery.`
      );
    }

    // Phase 2: Atomic pointer switch
    if (currentActiveId && this.versions.has(currentActiveId)) {
      const prev = this.versions.get(currentActiveId)!;
      prev.state = "archived";
      prev.updatedAt = now;
      prev.promotionHistory.push({
        eventId: makeId("evt"),
        timestamp: now,
        action: "archived",
        actorId: input.actor.actorId,
        actorRole: input.actor.role,
        fromState: "active",
        toState: "archived",
        detail: `Superseded by ${candidate.versionLabel} (${candidate.versionId}). In-flight runs retain this version.`,
      });
    }

    const prevCandidateState = candidate.state;
    candidate.state = "active";
    candidate.updatedAt = now;
    candidate.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: "activated",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: prevCandidateState,
      toState: "active",
      detail: `Atomically promoted to active pointer (journal ${journal.journalId}).`,
      idempotencyKey: idemKey,
    });
    this.activePointers.set(scope, candidate.versionId);
    this.pendingActivations.delete(scope);
    this.processedIdempotencyKeys.set(idemKey, candidate.versionId);
    this.persist();

    return {
      promoted: true,
      activeVersion: deepCloneConfig(candidate),
      idempotentReplay: false,
      gate,
    };
  }

  recoverInterruptedActivation(input: {
    actor: ActorContext;
    agentId: string;
    strategy: "abort_and_restore_previous" | "complete_if_valid";
    nowIso?: string;
  }): {
    recovered: boolean;
    strategyApplied: string;
    activeVersion: AgentWorkflowVersion | null;
    journalCleared: string;
  } {
    this.assertPermission(input.actor, "version:promote");
    const scope = this.scopeKey(input.actor.tenantId, input.actor.workspaceId, input.agentId);
    const journal = this.pendingActivations.get(scope);
    if (!journal) {
      return {
        recovered: false,
        strategyApplied: "none",
        activeVersion: this.getActiveVersion(input.actor, input.agentId),
        journalCleared: "",
      };
    }
    const now = input.nowIso ?? new Date().toISOString();
    this.pendingActivations.delete(scope);

    if (input.strategy === "abort_and_restore_previous") {
      if (journal.previousActiveVersionId) {
        this.activePointers.set(scope, journal.previousActiveVersionId);
        const prev = this.versions.get(journal.previousActiveVersionId);
        if (prev) {
          prev.state = "active";
          prev.promotionHistory.push({
            eventId: makeId("evt"),
            timestamp: now,
            action: "activation_recovered",
            actorId: input.actor.actorId,
            actorRole: input.actor.role,
            fromState: prev.state,
            toState: "active",
            detail: `Recovered from interrupted activation journal ${journal.journalId}; safely kept previous active version.`,
          });
        }
      }
      this.persist();
      return {
        recovered: true,
        strategyApplied: "abort_and_restore_previous",
        activeVersion: this.getActiveVersion(input.actor, input.agentId),
        journalCleared: journal.journalId,
      };
    }

    // Complete if still valid
    const res = this.promoteCandidate({
      actor: input.actor,
      versionId: journal.targetVersionId,
      expectedActiveVersionId: journal.previousActiveVersionId,
      idempotencyKey: journal.idempotencyKey,
      nowIso: now,
    });
    return {
      recovered: true,
      strategyApplied: "complete_if_valid",
      activeVersion: res.activeVersion,
      journalCleared: journal.journalId,
    };
  }

  rollbackActiveVersion(input: {
    actor: ActorContext;
    agentId: string;
    targetVersionId: string;
    reason: string;
    expectedActiveVersionId: string;
    nowIso?: string;
  }): RollbackResult {
    this.assertPermission(input.actor, "version:rollback");
    const scope = this.scopeKey(input.actor.tenantId, input.actor.workspaceId, input.agentId);
    const currentActiveId = this.activePointers.get(scope);
    if (!currentActiveId) {
      throw new Error(`NO_ACTIVE_VERSION: Agent "${input.agentId}" has no active version.`);
    }
    if (currentActiveId !== input.expectedActiveVersionId) {
      throw new Error(
        `CONCURRENT_ROLLBACK_CONFLICT: Active version changed from "${input.expectedActiveVersionId}" to "${currentActiveId}".`
      );
    }
    const current = this.versions.get(currentActiveId)!;
    const target = this.versions.get(input.targetVersionId);
    if (!target) {
      throw new Error(`VERSION_NOT_FOUND: Rollback target "${input.targetVersionId}" not found.`);
    }
    this.assertTenantScope(input.actor, target);
    if (target.agentId !== current.agentId) {
      throw new Error("INCOMPATIBLE_ROLLBACK_TARGET: Target belongs to a different agent.");
    }
    if (
      target.config.agentDefinition.domain !== current.config.agentDefinition.domain
    ) {
      throw new Error(
        `INCOMPATIBLE_DOMAIN_ROLLBACK: Target domain "${target.config.agentDefinition.domain}" differs from active domain "${current.config.agentDefinition.domain}".`
      );
    }
    if (target.state === "draft" || target.state === "rejected") {
      throw new Error(
        `UNAPPROVED_ROLLBACK_TARGET: Cannot roll back to "${target.state}" version "${target.versionLabel}". Only previously approved or archived versions are eligible.`
      );
    }
    const targetValidation = validateVersionConfiguration(target.config);
    if (!targetValidation.valid) {
      throw new Error(`POLICY_REVALIDATION_FAILED: ${targetValidation.errors.join(" ")}`);
    }

    const now = input.nowIso ?? new Date().toISOString();
    const compensationGuidance = [
      "Audit recent execution traces under the rolled-back version for external API writes or purchase orders.",
      "Do not expect configuration rollback to cancel already-sent emails, payments, or third-party webhooks.",
      "Initiate manual operator compensation or vendor cancellation tickets if irreversible actions occurred.",
    ];

    current.state = "rolled_back";
    current.updatedAt = now;
    current.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: "rolled_back",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: "active",
      toState: "rolled_back",
      detail: `Rolled back to ${target.versionLabel} (${target.versionId}). Reason: ${input.reason}`,
      compensationGuidance,
    });

    const prevTargetState = target.state;
    target.state = "active";
    target.updatedAt = now;
    target.promotionHistory.push({
      eventId: makeId("evt"),
      timestamp: now,
      action: "activated",
      actorId: input.actor.actorId,
      actorRole: input.actor.role,
      fromState: prevTargetState,
      toState: "active",
      detail: `Restored as active version via governed rollback from ${current.versionLabel}. Reason: ${input.reason}`,
      compensationGuidance,
    });

    this.activePointers.set(scope, target.versionId);
    this.persist();

    return {
      rolledBackFromVersionId: current.versionId,
      restoredVersionId: target.versionId,
      activeVersion: deepCloneConfig(target),
      compatibilityChecksPassed: true,
      policyRevalidated: true,
      irreversibleSideEffectNotice: IRREVERSIBLE_SIDE_EFFECT_NOTICE,
      compensationGuidance,
    };
  }

  // ─── In-Flight Execution Pinning (J09 & J10) ─────────────────────────────

  startInFlightExecution(actor: ActorContext, agentId: string): InFlightExecutionRecord {
    const active = this.getActiveVersion(actor, agentId);
    if (!active) {
      throw new Error(`NO_ACTIVE_VERSION: Agent "${agentId}" has no active version to execute.`);
    }
    const record: InFlightExecutionRecord = {
      executionId: makeId("exec"),
      agentId,
      versionId: active.versionId,
      versionLabel: active.versionLabel,
      canonicalHash: active.canonicalHash,
      startedAt: new Date().toISOString(),
      status: "running",
    };
    this.inFlightExecutions.set(record.executionId, record);
    this.persist();
    return deepCloneConfig(record);
  }

  getInFlightExecution(executionId: string): InFlightExecutionRecord | null {
    const rec = this.inFlightExecutions.get(executionId);
    return rec ? deepCloneConfig(rec) : null;
  }

  completeInFlightExecution(executionId: string, status: "completed" | "failed" = "completed"): InFlightExecutionRecord {
    const rec = this.inFlightExecutions.get(executionId);
    if (!rec) {
      throw new Error(`EXECUTION_NOT_FOUND: "${executionId}" not found.`);
    }
    rec.status = status;
    this.persist();
    return deepCloneConfig(rec);
  }

  listPendingActivations(): PendingActivationJournal[] {
    return Array.from(this.pendingActivations.values()).map((j) => deepCloneConfig(j));
  }

  exportSnapshot(): RegistrySerializedSnapshot {
    const activePointers: Record<string, string> = {};
    for (const [k, v] of this.activePointers.entries()) {
      activePointers[k] = v;
    }
    const processedIdempotencyKeys: Record<string, string> = {};
    for (const [k, v] of this.processedIdempotencyKeys.entries()) {
      processedIdempotencyKeys[k] = v;
    }
    return {
      schemaVersion: "agenticvaradhi.version-registry-snapshot/v1",
      exportedAt: new Date().toISOString(),
      approvalPolicy: deepCloneConfig(this.approvalPolicy),
      versions: Array.from(this.versions.values()).map((v) => deepCloneConfig(v)),
      activePointers,
      pendingActivations: Array.from(this.pendingActivations.values()).map((j) =>
        deepCloneConfig(j)
      ),
      inFlightExecutions: Array.from(this.inFlightExecutions.values()).map((e) =>
        deepCloneConfig(e)
      ),
      processedIdempotencyKeys,
    };
  }

  importSnapshot(snapshot: RegistrySerializedSnapshot): void {
    this.versions.clear();
    this.activePointers.clear();
    this.pendingActivations.clear();
    this.inFlightExecutions.clear();
    this.processedIdempotencyKeys.clear();
    this.approvalPolicy = deepCloneConfig(snapshot.approvalPolicy);
    for (const v of snapshot.versions) {
      this.versions.set(v.versionId, deepCloneConfig(v));
    }
    for (const [k, v] of Object.entries(snapshot.activePointers)) {
      this.activePointers.set(k, v);
    }
    for (const j of snapshot.pendingActivations) {
      this.pendingActivations.set(
        this.scopeKey(j.tenantId, j.workspaceId, j.agentId),
        deepCloneConfig(j)
      );
    }
    for (const e of snapshot.inFlightExecutions) {
      this.inFlightExecutions.set(e.executionId, deepCloneConfig(e));
    }
    for (const [k, v] of Object.entries(snapshot.processedIdempotencyKeys)) {
      this.processedIdempotencyKeys.set(k, v);
    }
  }
}
