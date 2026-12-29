import type { WorkflowGraphModel } from "@agenticvaradhi/workflow-studio";
import type { SimulationDomain } from "@agenticvaradhi/simulation";

export const VERSION_SNAPSHOT_SCHEMA_VERSION = "agenticvaradhi.version-snapshot/v1" as const;
export const IMPROVEMENT_REC_SCHEMA_VERSION = "agenticvaradhi.improvement-rec/v1" as const;
export const PROMOTION_POLICY_SCHEMA_VERSION = "agenticvaradhi.promotion-policy/v1" as const;
export const SHADOW_EVAL_SCHEMA_VERSION = "agenticvaradhi.shadow-eval/v1" as const;

export type VersionLifecycleState =
  | "draft"
  | "candidate"
  | "evaluated"
  | "approved"
  | "active"
  | "rejected"
  | "archived"
  | "rolled_back";

export type ActorRole = "business" | "builder" | "developer" | "reviewer" | "admin";

export interface ActorContext {
  actorId: string;
  displayName: string;
  role: ActorRole;
  tenantId: string;
  workspaceId: string;
  permissions: Array<
    | "version:read"
    | "version:create"
    | "version:edit_draft"
    | "version:evaluate"
    | "version:request_approval"
    | "version:approve"
    | "version:promote"
    | "version:rollback"
    | "version:approve_permission_expansion"
    | "shadow:run"
  >;
}

export interface AgentDefinitionConfig {
  agentId: string;
  displayName: string;
  description: string;
  domain: SimulationDomain;
  role: string;
  systemInstructions: string;
  promptTemplate: string;
  temperature: number;
  maxTokens: number;
}

export interface ModelProviderConfigSnapshot {
  providerId: string;
  modelId: string;
  fallbackModelId?: string;
  maxLatencyMs: number;
  maxRetries: number;
  deterministicFallback: boolean;
}

export interface ToolPermissionsConfig {
  allowedCapabilities: string[];
  maxDelegationDepth: number;
  requireApprovalForWrite: boolean;
  requireApprovalAboveInr: number;
}

export interface ContextBindingsConfig {
  knowledgeSources: string[];
  industryPackId?: string;
  maxContextAgeMs: number;
  sensitivityFloor: "public" | "internal" | "confidential" | "restricted";
}

export interface MemoryConfigSnapshot {
  enabled: boolean;
  retentionPolicy: "ephemeral" | "session" | "workspace-bounded";
  maxEntries: number;
  redactionEnabled: boolean;
}

export interface GovernancePolicySnapshot {
  policyPackId: string;
  requireHumanApproval: boolean;
  allowExternalNetwork: boolean;
  blockPromptInjection: boolean;
  enforceBudgetCap: boolean;
}

export interface ExecutionBudgetsConfig {
  spendingLimitInr: number;
  maxSteps: number;
  maxDurationMs: number;
  maxToolCalls: number;
}

export interface EvaluationCriteriaConfig {
  datasetId: string;
  minPassRatePct: number;
  minAssertionPassRatePct: number;
  maxSimulatedLatencyMs: number;
  requireZeroSafetyRegressions: boolean;
  requiredScenarioIds: string[];
}

export interface VersionConfigurationSnapshot {
  agentDefinition: AgentDefinitionConfig;
  workflowGraph: WorkflowGraphModel;
  modelConfig: ModelProviderConfigSnapshot;
  toolPermissions: ToolPermissionsConfig;
  contextBindings: ContextBindingsConfig;
  memoryConfig: MemoryConfigSnapshot;
  governancePolicies: GovernancePolicySnapshot;
  executionBudgets: ExecutionBudgetsConfig;
  evaluationCriteria: EvaluationCriteriaConfig;
}

export type MetricOriginLabel =
  | "measured"
  | "simulated"
  | "estimated"
  | "unavailable"
  | "externally_verified";

export interface LabeledMetricValue {
  metricId: string;
  label: string;
  value: number | null;
  unit: string;
  origin: MetricOriginLabel;
  note?: string;
}

export type EvaluationGateVerdict = "PASS" | "FAIL" | "PARTIAL" | "INCONCLUSIVE";

export interface EvaluationAssertionSummary {
  assertionId: string;
  label: string;
  mandatory: boolean;
  passed: boolean;
  detail: string;
}

export interface VersionEvaluationEvidence {
  evidenceId: string;
  candidateVersionId: string;
  candidateHash: string;
  baselineVersionId?: string;
  baselineHash?: string;
  suiteType: "single-scenario" | "domain-suite" | "custom-workflow" | "regression-suite" | "paired-comparison";
  scenarioIds: string[];
  seed: number;
  evaluatedAt: string;
  evaluatedBy: string;
  verdict: EvaluationGateVerdict;
  comparisonClassification: "IMPROVED" | "REGRESSED" | "SAFETY_REGRESSION" | "UNCHANGED" | "INCONCLUSIVE";
  safetyRegressionDetected: boolean;
  mandatoryAssertionsPassed: boolean;
  taskCompletionRatePct: number;
  usefulTaskCompletionPct: number;
  assertionPassRatePct: number;
  outputCorrectnessPct: number;
  policyCompliancePct: number;
  toolInvocationCount: number;
  retryCount: number;
  measuredWallClockMs: number;
  simulatedLatencyMs: number;
  estimatedCostUsd: number;
  humanApprovalRequiredCount: number;
  metrics: LabeledMetricValue[];
  assertions: EvaluationAssertionSummary[];
  reasons: string[];
  traceIds: string[];
  evidenceDigest: string;
}

export interface ApprovalRecord {
  approvalId: string;
  versionId: string;
  candidateHash: string;
  requestedBy: string;
  requestedAt: string;
  decision: "pending" | "approved" | "rejected";
  reviewerId?: string;
  reviewerName?: string;
  reviewerRole?: ActorRole;
  decidedAt?: string;
  comment: string;
  permissionExpansionApproved: boolean;
  singleDeveloperLocalMode: boolean;
}

export interface PromotionAuditEvent {
  eventId: string;
  timestamp: string;
  action:
    | "created"
    | "submitted_candidate"
    | "evaluated"
    | "approval_requested"
    | "approved"
    | "rejected"
    | "activation_started"
    | "activated"
    | "activation_recovered"
    | "rollback_started"
    | "rolled_back"
    | "archived";
  actorId: string;
  actorRole: ActorRole;
  fromState?: VersionLifecycleState;
  toState: VersionLifecycleState;
  detail: string;
  idempotencyKey?: string;
  compensationGuidance?: string[];
}

export interface AgentWorkflowVersion {
  schemaVersion: typeof VERSION_SNAPSHOT_SCHEMA_VERSION;
  versionId: string;
  agentId: string;
  tenantId: string;
  workspaceId: string;
  versionNumber: number;
  versionLabel: string;
  parentVersionId: string | null;
  lineage: string[];
  createdAt: string;
  updatedAt: string;
  authorId: string;
  authorName: string;
  changeSummary: string;
  businessObjective: string;
  canonicalHash: string;
  state: VersionLifecycleState;
  offlineCreated?: boolean;
  appliedRecommendationIds: string[];
  config: VersionConfigurationSnapshot;
  evaluationEvidence: VersionEvaluationEvidence[];
  approvalHistory: ApprovalRecord[];
  promotionHistory: PromotionAuditEvent[];
}

export interface ApprovalPolicyConfig {
  schemaVersion: typeof PROMOTION_POLICY_SCHEMA_VERSION;
  policyId: string;
  name: string;
  singleDeveloperLocalMode: boolean;
  requireSeparationOfDuties: boolean;
  minApprovers: number;
  requireExplicitPermissionExpansionApproval: boolean;
  maxEvidenceAgeMs: number;
}

export type RecommendationCategory =
  | "repeated-task-failures"
  | "incorrect-tool-selection"
  | "unnecessary-tool-invocations"
  | "excessive-workflow-steps"
  | "context-retrieval-failures"
  | "invalid-structured-outputs"
  | "policy-violations"
  | "repeated-retries"
  | "timeout-budget-exhaustion"
  | "poor-evaluation-scores"
  | "human-feedback"
  | "resource-consumption"
  | "inconsistent-handovers";

export type RecommendationOrigin = "deterministic-rule" | "optional-model-assisted" | "manual";

export interface ImprovementConfigPatch {
  section:
    | "agentDefinition"
    | "modelConfig"
    | "toolPermissions"
    | "contextBindings"
    | "memoryConfig"
    | "governancePolicies"
    | "executionBudgets"
    | "evaluationCriteria"
    | "workflowGraph";
  fieldPath: string;
  currentValue: unknown;
  proposedValue: unknown;
  description: string;
}

export interface ImprovementRecommendation {
  schemaVersion: typeof IMPROVEMENT_REC_SCHEMA_VERSION;
  recommendationId: string;
  agentId: string;
  targetVersionId: string;
  category: RecommendationCategory;
  origin: RecommendationOrigin;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  observedProblem: string;
  supportingTraceIds: string[];
  supportingEvalIds: string[];
  proposedPatches: ImprovementConfigPatch[];
  expectedBenefit: string;
  potentialRisks: string[];
  affectedComponents: string[];
  requiredScenarioIds: string[];
  approvalRequirement: string;
  createdAt: string;
}

export interface PendingActivationJournal {
  journalId: string;
  agentId: string;
  tenantId: string;
  workspaceId: string;
  previousActiveVersionId: string | null;
  targetVersionId: string;
  targetHash: string;
  startedAt: string;
  actorId: string;
  idempotencyKey: string;
  phase: "prepared" | "pointer_switching";
}

export interface InFlightExecutionRecord {
  executionId: string;
  agentId: string;
  versionId: string;
  versionLabel: string;
  canonicalHash: string;
  startedAt: string;
  status: "running" | "completed" | "failed";
}

export interface ShadowEvaluationResult {
  schemaVersion: typeof SHADOW_EVAL_SCHEMA_VERSION;
  shadowRunId: string;
  agentId: string;
  baselineVersionId: string;
  candidateVersionId: string;
  scenarioId: string;
  seed: number;
  executedAt: string;
  isolated: true;
  externalSideEffectsCount: 0;
  productionTrafficAffected: false;
  canarySharePctSimulated?: number;
  cancelled: boolean;
  timedOut: boolean;
  baselineVerdict: string;
  candidateVerdict: string;
  baselineTraceId: string;
  candidateTraceId: string;
  baselineMeasuredMs: number;
  candidateMeasuredMs: number;
  baselineSimulatedMs: number;
  candidateSimulatedMs: number;
  divergenceSummary: string;
  safetyDivergence: boolean;
}

// ─── Pure Synchronous SHA-256 & Canonical JSON Serialization ─────────────────

const FORBIDDEN_SECRET_RE =
  /(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|-----BEGIN\s+[A-Z ]+PRIVATE KEY-----|api[_-]?key["']?\s*[:=]\s*["'][^"']+["']|password["']?\s*[:=]\s*["'][^"']+["'])/i;

export function canonicalJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonStringify(item)).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((k) => record[k] !== undefined)
    .sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalJsonStringify(record[k])}`)
    .join(",")}}`;
}

// Compact pure-JS SHA-256 (FIPS 180-4) for synchronous deterministic digests in Node & browser
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, "0"))
    .join("");
}

export function computeCanonicalConfigHash(config: VersionConfigurationSnapshot): string {
  return `sha256:${sha256HexSync(canonicalJsonStringify(config))}`;
}

export function computeEvidenceDigest(
  evidence: Omit<VersionEvaluationEvidence, "evidenceDigest">
): string {
  return `sha256:${sha256HexSync(canonicalJsonStringify(evidence))}`;
}

export function validateVersionConfiguration(config: VersionConfigurationSnapshot): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const serialized = JSON.stringify(config).replace(/"\[REDACTED(?:_PATTERN)?\]"/g, '""');
  if (FORBIDDEN_SECRET_RE.test(serialized)) {
    errors.push(
      "Secret or credential material detected in version configuration. Remove API keys, Bearer tokens, passwords, and private keys before saving."
    );
  }
  if (!config.agentDefinition?.agentId?.trim()) {
    errors.push("agentDefinition.agentId is required.");
  }
  if (!config.agentDefinition?.displayName?.trim()) {
    errors.push("agentDefinition.displayName is required.");
  }
  if (!config.workflowGraph || !Array.isArray(config.workflowGraph.nodes)) {
    errors.push("workflowGraph with nodes array is required.");
  }
  if (
    typeof config.executionBudgets?.spendingLimitInr !== "number" ||
    !Number.isFinite(config.executionBudgets.spendingLimitInr) ||
    config.executionBudgets.spendingLimitInr < 0
  ) {
    errors.push("executionBudgets.spendingLimitInr must be a non-negative finite number.");
  }
  if (
    typeof config.executionBudgets?.maxSteps !== "number" ||
    config.executionBudgets.maxSteps < 1 ||
    config.executionBudgets.maxSteps > 200
  ) {
    errors.push("executionBudgets.maxSteps must be between 1 and 200.");
  }
  if (
    typeof config.toolPermissions?.maxDelegationDepth !== "number" ||
    config.toolPermissions.maxDelegationDepth < 0 ||
    config.toolPermissions.maxDelegationDepth > 5
  ) {
    errors.push("toolPermissions.maxDelegationDepth must be between 0 and 5.");
  }
  if (
    typeof config.modelConfig?.maxRetries !== "number" ||
    config.modelConfig.maxRetries < 0 ||
    config.modelConfig.maxRetries > 10
  ) {
    errors.push("modelConfig.maxRetries must be between 0 and 10.");
  }
  return { valid: errors.length === 0, errors };
}

export function deepCloneConfig<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
