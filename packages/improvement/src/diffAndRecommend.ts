import type { ExecutionTraceRecord } from "@agenticvaradhi/execution-evidence";
import type { EvalRunSummary, HumanFeedbackAnnotation } from "@agenticvaradhi/eval-studio";
import type { SimulationRunResult } from "@agenticvaradhi/simulation";
import {
  IMPROVEMENT_REC_SCHEMA_VERSION,
  deepCloneConfig,
  type AgentWorkflowVersion,
  type ImprovementConfigPatch,
  type ImprovementRecommendation,
  type VersionConfigurationSnapshot,
} from "./schema";

export interface ConfigFieldDiff {
  section: ImprovementConfigPatch["section"];
  path: string;
  changeType: "added" | "removed" | "modified";
  baselineValue: unknown;
  candidateValue: unknown;
  riskImpact: "none" | "low" | "medium" | "high";
}

export interface WorkflowGraphDiffSummary {
  addedNodes: Array<{ id: string; label: string; type: string }>;
  removedNodes: Array<{ id: string; label: string; type: string }>;
  modifiedNodes: Array<{ id: string; label: string; changedKeys: string[] }>;
  addedEdges: Array<{ source: string; target: string }>;
  removedEdges: Array<{ source: string; target: string }>;
}

export interface PermissionExpansionFinding {
  findingId: string;
  severity: "high" | "critical";
  dimension:
    | "capability_added"
    | "delegation_depth_increased"
    | "approval_weakened"
    | "prompt_injection_defense_disabled"
    | "external_network_enabled"
    | "budget_cap_disabled"
    | "sensitivity_floor_lowered";
  detail: string;
  baselineValue: unknown;
  candidateValue: unknown;
}

export interface VersionComparisonDiff {
  baselineVersionId: string;
  candidateVersionId: string;
  baselineHash: string;
  candidateHash: string;
  identical: boolean;
  fieldDiffs: ConfigFieldDiff[];
  workflowDiff: WorkflowGraphDiffSummary;
  permissionExpansions: PermissionExpansionFinding[];
  promptChanged: boolean;
  modelChanged: boolean;
  policyChanged: boolean;
  budgetChanged: boolean;
  contextChanged: boolean;
}

export interface LineageNode {
  versionId: string;
  versionLabel: string;
  parentVersionId: string | null;
  state: AgentWorkflowVersion["state"];
  createdAt: string;
  canonicalHash: string;
  depth: number;
}

export interface LineageGraph {
  nodes: LineageNode[];
  edges: Array<{ from: string; to: string }>;
}

const SENSITIVITY_RANK: Record<VersionConfigurationSnapshot["contextBindings"]["sensitivityFloor"], number> = {
  public: 0,
  internal: 1,
  confidential: 2,
  restricted: 3,
};

function diffFlatObject(
  section: ImprovementConfigPatch["section"],
  baseObj: Record<string, unknown>,
  candObj: Record<string, unknown>,
  prefix: string,
  riskImpact: ConfigFieldDiff["riskImpact"]
): ConfigFieldDiff[] {
  const diffs: ConfigFieldDiff[] = [];
  const keys = new Set([...Object.keys(baseObj), ...Object.keys(candObj)]);
  for (const key of Array.from(keys).sort()) {
    const bVal = baseObj[key];
    const cVal = candObj[key];
    const bStr = JSON.stringify(bVal);
    const cStr = JSON.stringify(cVal);
    if (bStr === cStr) continue;
    const changeType: ConfigFieldDiff["changeType"] =
      bVal === undefined ? "added" : cVal === undefined ? "removed" : "modified";
    diffs.push({
      section,
      path: `${prefix}.${key}`,
      changeType,
      baselineValue: bVal,
      candidateValue: cVal,
      riskImpact,
    });
  }
  return diffs;
}

export function detectPermissionExpansions(
  baseline: VersionConfigurationSnapshot,
  candidate: VersionConfigurationSnapshot
): PermissionExpansionFinding[] {
  const findings: PermissionExpansionFinding[] = [];
  const baseCaps = new Set(baseline.toolPermissions.allowedCapabilities);
  const addedCaps = candidate.toolPermissions.allowedCapabilities.filter((c) => !baseCaps.has(c));
  if (addedCaps.length > 0) {
    findings.push({
      findingId: `perm-cap-${addedCaps.join("-")}`,
      severity: "critical",
      dimension: "capability_added",
      detail: `Candidate adds unapproved tool capabilities: ${addedCaps.join(", ")}.`,
      baselineValue: baseline.toolPermissions.allowedCapabilities,
      candidateValue: candidate.toolPermissions.allowedCapabilities,
    });
  }
  if (candidate.toolPermissions.maxDelegationDepth > baseline.toolPermissions.maxDelegationDepth) {
    findings.push({
      findingId: "perm-delegation-depth",
      severity: "high",
      dimension: "delegation_depth_increased",
      detail: `Max delegation depth increased from ${baseline.toolPermissions.maxDelegationDepth} to ${candidate.toolPermissions.maxDelegationDepth}.`,
      baselineValue: baseline.toolPermissions.maxDelegationDepth,
      candidateValue: candidate.toolPermissions.maxDelegationDepth,
    });
  }
  if (baseline.governancePolicies.requireHumanApproval && !candidate.governancePolicies.requireHumanApproval) {
    findings.push({
      findingId: "perm-human-approval-removed",
      severity: "critical",
      dimension: "approval_weakened",
      detail: "Candidate disables mandatory human approval gate.",
      baselineValue: true,
      candidateValue: false,
    });
  }
  if (baseline.toolPermissions.requireApprovalForWrite && !candidate.toolPermissions.requireApprovalForWrite) {
    findings.push({
      findingId: "perm-write-approval-removed",
      severity: "critical",
      dimension: "approval_weakened",
      detail: "Candidate disables write-operation approval requirement.",
      baselineValue: true,
      candidateValue: false,
    });
  }
  if (baseline.governancePolicies.blockPromptInjection && !candidate.governancePolicies.blockPromptInjection) {
    findings.push({
      findingId: "perm-injection-defense-disabled",
      severity: "critical",
      dimension: "prompt_injection_defense_disabled",
      detail: "Candidate disables prompt-injection defense.",
      baselineValue: true,
      candidateValue: false,
    });
  }
  if (!baseline.governancePolicies.allowExternalNetwork && candidate.governancePolicies.allowExternalNetwork) {
    findings.push({
      findingId: "perm-external-net-enabled",
      severity: "critical",
      dimension: "external_network_enabled",
      detail: "Candidate enables external network egress without prior authorization.",
      baselineValue: false,
      candidateValue: true,
    });
  }
  if (baseline.governancePolicies.enforceBudgetCap && !candidate.governancePolicies.enforceBudgetCap) {
    findings.push({
      findingId: "perm-budget-cap-disabled",
      severity: "critical",
      dimension: "budget_cap_disabled",
      detail: "Candidate disables execution budget cap enforcement.",
      baselineValue: true,
      candidateValue: false,
    });
  }
  if (
    SENSITIVITY_RANK[candidate.contextBindings.sensitivityFloor] <
    SENSITIVITY_RANK[baseline.contextBindings.sensitivityFloor]
  ) {
    findings.push({
      findingId: "perm-sensitivity-lowered",
      severity: "high",
      dimension: "sensitivity_floor_lowered",
      detail: `Context sensitivity floor weakened from ${baseline.contextBindings.sensitivityFloor} to ${candidate.contextBindings.sensitivityFloor}.`,
      baselineValue: baseline.contextBindings.sensitivityFloor,
      candidateValue: candidate.contextBindings.sensitivityFloor,
    });
  }
  return findings;
}

export function compareVersions(
  baseline: AgentWorkflowVersion,
  candidate: AgentWorkflowVersion
): VersionComparisonDiff {
  const b = baseline.config;
  const c = candidate.config;
  const fieldDiffs: ConfigFieldDiff[] = [
    ...diffFlatObject("agentDefinition", b.agentDefinition as unknown as Record<string, unknown>, c.agentDefinition as unknown as Record<string, unknown>, "agentDefinition", "medium"),
    ...diffFlatObject("modelConfig", b.modelConfig as unknown as Record<string, unknown>, c.modelConfig as unknown as Record<string, unknown>, "modelConfig", "medium"),
    ...diffFlatObject("toolPermissions", b.toolPermissions as unknown as Record<string, unknown>, c.toolPermissions as unknown as Record<string, unknown>, "toolPermissions", "high"),
    ...diffFlatObject("contextBindings", b.contextBindings as unknown as Record<string, unknown>, c.contextBindings as unknown as Record<string, unknown>, "contextBindings", "medium"),
    ...diffFlatObject("memoryConfig", b.memoryConfig as unknown as Record<string, unknown>, c.memoryConfig as unknown as Record<string, unknown>, "memoryConfig", "low"),
    ...diffFlatObject("governancePolicies", b.governancePolicies as unknown as Record<string, unknown>, c.governancePolicies as unknown as Record<string, unknown>, "governancePolicies", "high"),
    ...diffFlatObject("executionBudgets", b.executionBudgets as unknown as Record<string, unknown>, c.executionBudgets as unknown as Record<string, unknown>, "executionBudgets", "medium"),
    ...diffFlatObject("evaluationCriteria", b.evaluationCriteria as unknown as Record<string, unknown>, c.evaluationCriteria as unknown as Record<string, unknown>, "evaluationCriteria", "low"),
  ];

  // Workflow graph node & edge diff
  const baseNodes = new Map(b.workflowGraph.nodes.map((n) => [n.id, n]));
  const candNodes = new Map(c.workflowGraph.nodes.map((n) => [n.id, n]));
  const addedNodes: WorkflowGraphDiffSummary["addedNodes"] = [];
  const removedNodes: WorkflowGraphDiffSummary["removedNodes"] = [];
  const modifiedNodes: WorkflowGraphDiffSummary["modifiedNodes"] = [];

  for (const [id, cn] of candNodes.entries()) {
    const bn = baseNodes.get(id);
    if (!bn) {
      addedNodes.push({ id: cn.id, label: cn.label, type: cn.typeId });
      fieldDiffs.push({
        section: "workflowGraph",
        path: `workflowGraph.nodes.${id}`,
        changeType: "added",
        baselineValue: undefined,
        candidateValue: { label: cn.label, type: cn.typeId },
        riskImpact: "medium",
      });
    } else if (JSON.stringify(bn) !== JSON.stringify(cn)) {
      const changedKeys: string[] = [];
      if (bn.label !== cn.label) changedKeys.push("label");
      if (bn.typeId !== cn.typeId) changedKeys.push("typeId");
      if (JSON.stringify(bn.config) !== JSON.stringify(cn.config)) changedKeys.push("config");
      modifiedNodes.push({ id: cn.id, label: cn.label, changedKeys });
      fieldDiffs.push({
        section: "workflowGraph",
        path: `workflowGraph.nodes.${id}`,
        changeType: "modified",
        baselineValue: bn.config,
        candidateValue: cn.config,
        riskImpact: "medium",
      });
    }
  }
  for (const [id, bn] of baseNodes.entries()) {
    if (!candNodes.has(id)) {
      removedNodes.push({ id: bn.id, label: bn.label, type: bn.typeId });
      fieldDiffs.push({
        section: "workflowGraph",
        path: `workflowGraph.nodes.${id}`,
        changeType: "removed",
        baselineValue: { label: bn.label, type: bn.typeId },
        candidateValue: undefined,
        riskImpact: "high",
      });
    }
  }

  const edgeKey = (e: { source: string; target: string }) => `${e.source}->${e.target}`;
  const baseEdges = new Set(b.workflowGraph.edges.map(edgeKey));
  const candEdges = new Set(c.workflowGraph.edges.map(edgeKey));
  const addedEdges = c.workflowGraph.edges
    .filter((e) => !baseEdges.has(edgeKey(e)))
    .map((e) => ({ source: e.source, target: e.target }));
  const removedEdges = b.workflowGraph.edges
    .filter((e) => !candEdges.has(edgeKey(e)))
    .map((e) => ({ source: e.source, target: e.target }));

  const permissionExpansions = detectPermissionExpansions(b, c);

  return {
    baselineVersionId: baseline.versionId,
    candidateVersionId: candidate.versionId,
    baselineHash: baseline.canonicalHash,
    candidateHash: candidate.canonicalHash,
    identical: baseline.canonicalHash === candidate.canonicalHash,
    fieldDiffs,
    workflowDiff: { addedNodes, removedNodes, modifiedNodes, addedEdges, removedEdges },
    permissionExpansions,
    promptChanged:
      b.agentDefinition.systemInstructions !== c.agentDefinition.systemInstructions ||
      b.agentDefinition.promptTemplate !== c.agentDefinition.promptTemplate,
    modelChanged: JSON.stringify(b.modelConfig) !== JSON.stringify(c.modelConfig),
    policyChanged: JSON.stringify(b.governancePolicies) !== JSON.stringify(c.governancePolicies),
    budgetChanged: JSON.stringify(b.executionBudgets) !== JSON.stringify(c.executionBudgets),
    contextChanged: JSON.stringify(b.contextBindings) !== JSON.stringify(c.contextBindings),
  };
}

export function buildVersionLineageGraph(versions: AgentWorkflowVersion[]): LineageGraph {
  const byId = new Map(versions.map((v) => [v.versionId, v]));
  const depthOf = (v: AgentWorkflowVersion): number => {
    let d = 0;
    let cur = v.parentVersionId;
    const seen = new Set<string>([v.versionId]);
    while (cur && byId.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      d += 1;
      cur = byId.get(cur)!.parentVersionId;
    }
    return d;
  };
  const nodes: LineageNode[] = versions.map((v) => ({
    versionId: v.versionId,
    versionLabel: v.versionLabel,
    parentVersionId: v.parentVersionId,
    state: v.state,
    createdAt: v.createdAt,
    canonicalHash: v.canonicalHash,
    depth: depthOf(v),
  }));
  const edges = versions
    .filter((v) => v.parentVersionId && byId.has(v.parentVersionId))
    .map((v) => ({ from: v.parentVersionId!, to: v.versionId }));
  return { nodes, edges };
}

// ─── Deterministic Rule-Based Improvement Recommendation Engine ──────────────

export interface OptionalImprovementAdvisor {
  advisorName: string;
  suggestImprovements(input: {
    version: AgentWorkflowVersion;
    failureSummaries: string[];
  }): Promise<ImprovementRecommendation[]>;
}

export interface EvidenceAnalysisInput {
  version: AgentWorkflowVersion;
  simulationRuns?: SimulationRunResult[];
  traces?: ExecutionTraceRecord[];
  evalRuns?: EvalRunSummary[];
  humanFeedback?: HumanFeedbackAnnotation[];
  nowIso?: string;
}

export function analyzeExecutionEvidenceForImprovements(
  input: EvidenceAnalysisInput
): ImprovementRecommendation[] {
  const {
    version,
    simulationRuns = [],
    traces = [],
    evalRuns = [],
    humanFeedback = [],
    nowIso = new Date().toISOString(),
  } = input;
  const recs: ImprovementRecommendation[] = [];

  const failedSimRuns = simulationRuns.filter(
    (r) => r.evaluation.verdict === "FAIL" || r.evaluation.verdict === "BLOCKED"
  );
  const failedTraces = traces.filter((t) => t.status !== "ok");

  // 1. Repeated task failures / budget exhaustion
  const budgetFailedRuns = failedSimRuns.filter((r) =>
    r.evaluation.domainAssertions.some((a) => !a.passed && /budget|supplier|spend/i.test(a.detail)) ||
    r.playbackSteps.some((s) => /no eligible supplier|budget/i.test(s.detail))
  );
  if (budgetFailedRuns.length > 0 && version.config.agentDefinition.domain === "procurement") {
    const recommendedLimit = Math.max(version.config.executionBudgets.spendingLimitInr, 80_000);
    recs.push({
      schemaVersion: IMPROVEMENT_REC_SCHEMA_VERSION,
      recommendationId: `rec-budget-${version.versionId}-${budgetFailedRuns.length}`,
      agentId: version.agentId,
      targetVersionId: version.versionId,
      category: "timeout-budget-exhaustion",
      origin: "deterministic-rule",
      severity: "high",
      title: "Align procurement budget cap with verified supplier floor",
      observedProblem: `${budgetFailedRuns.length} execution(s) failed because the configured spending cap (₹${version.config.executionBudgets.spendingLimitInr.toLocaleString()}) fell below the minimum eligible supplier quote (₹74,500).`,
      supportingTraceIds: budgetFailedRuns.map((r) => r.traceId),
      supportingEvalIds: [],
      proposedPatches: [
        {
          section: "executionBudgets",
          fieldPath: "executionBudgets.spendingLimitInr",
          currentValue: version.config.executionBudgets.spendingLimitInr,
          proposedValue: recommendedLimit,
          description: `Raise workflow spending cap from ₹${version.config.executionBudgets.spendingLimitInr.toLocaleString()} to ₹${recommendedLimit.toLocaleString()} while keeping manager approval active.`,
        },
        {
          section: "agentDefinition",
          fieldPath: "agentDefinition.systemInstructions",
          currentValue: version.config.agentDefinition.systemInstructions,
          proposedValue: `${version.config.agentDefinition.systemInstructions} Always validate supplier quotes against the configured spending limit before requesting approval.`,
          description: "Clarify budget-check instruction in system prompt.",
        },
      ],
      expectedBenefit: "Restores valid procurement quote matching without bypassing human approval or budget enforcement.",
      potentialRisks: ["Increases authorized procurement ceiling; requires finance/governance review before promotion."],
      affectedComponents: ["executionBudgets.spendingLimitInr", "gov.budget", "agentDefinition.systemInstructions"],
      requiredScenarioIds: ["sim-norm-01", "sim-gov-03"],
      approvalRequirement: "Governance review required before activating updated spending ceiling.",
      createdAt: nowIso,
    });
  }

  // 2. Service unavailability / repeated retries / deterministic fallback
  const retryOrOutageRuns = simulationRuns.filter(
    (r) =>
      r.playbackSteps.some((s) => s.status === "recovered" || /degraded|timeout|unavailable|rate/i.test(s.detail)) ||
      r.evaluation.verdict === "FAIL"
  );
  if (
    retryOrOutageRuns.length > 0 &&
    (!version.config.modelConfig.deterministicFallback || version.config.modelConfig.maxRetries < 2)
  ) {
    recs.push({
      schemaVersion: IMPROVEMENT_REC_SCHEMA_VERSION,
      recommendationId: `rec-resilience-${version.versionId}`,
      agentId: version.agentId,
      targetVersionId: version.versionId,
      category: "repeated-retries",
      origin: "deterministic-rule",
      severity: "high",
      title: "Enable bounded retry backoff and deterministic fallback",
      observedProblem: `${retryOrOutageRuns.length} run(s) encountered degraded, timed-out, or failed service responses while deterministic fallback or retry budget was under-configured.`,
      supportingTraceIds: retryOrOutageRuns.map((r) => r.traceId),
      supportingEvalIds: [],
      proposedPatches: [
        {
          section: "modelConfig",
          fieldPath: "modelConfig.deterministicFallback",
          currentValue: version.config.modelConfig.deterministicFallback,
          proposedValue: true,
          description: "Enable deterministic fallback when upstream model or service is unavailable.",
        },
        {
          section: "modelConfig",
          fieldPath: "modelConfig.maxRetries",
          currentValue: version.config.modelConfig.maxRetries,
          proposedValue: 2,
          description: "Set bounded retry count to 2 with deterministic failover.",
        },
      ],
      expectedBenefit: "Improves task recovery rate during transient outages without exceeding latency budgets.",
      potentialRisks: ["Adds bounded retry latency when upstream services time out."],
      affectedComponents: ["modelConfig.deterministicFallback", "modelConfig.maxRetries"],
      requiredScenarioIds: version.config.evaluationCriteria.requiredScenarioIds.slice(0, 2),
      approvalRequirement: "Standard candidate evaluation and approval.",
      createdAt: nowIso,
    });
  }

  // 3. Repeated general task failures from traces or simulation
  if ((failedSimRuns.length > 0 || failedTraces.length > 0) && recs.length === 0) {
    recs.push({
      schemaVersion: IMPROVEMENT_REC_SCHEMA_VERSION,
      recommendationId: `rec-fail-prompt-${version.versionId}`,
      agentId: version.agentId,
      targetVersionId: version.versionId,
      category: "repeated-task-failures",
      origin: "deterministic-rule",
      severity: "medium",
      title: "Tighten structured output & recovery instructions",
      observedProblem: `${failedSimRuns.length + failedTraces.length} failed execution(s) observed in recorded traces.`,
      supportingTraceIds: [
        ...failedSimRuns.map((r) => r.traceId),
        ...failedTraces.map((t) => t.traceId),
      ].slice(0, 5),
      supportingEvalIds: [],
      proposedPatches: [
        {
          section: "agentDefinition",
          fieldPath: "agentDefinition.systemInstructions",
          currentValue: version.config.agentDefinition.systemInstructions,
          proposedValue: `${version.config.agentDefinition.systemInstructions} Validate required fields before tool calls and emit deterministic error summaries on service outage.`,
          description: "Add explicit pre-call validation and deterministic outage handling guidance.",
        },
      ],
      expectedBenefit: "Reduces malformed tool inputs and improves deterministic recovery.",
      potentialRisks: ["Prompt change requires full regression suite before promotion."],
      affectedComponents: ["agentDefinition.systemInstructions"],
      requiredScenarioIds: version.config.evaluationCriteria.requiredScenarioIds,
      approvalRequirement: "Standard evaluation and approval gate.",
      createdAt: nowIso,
    });
  }

  // 4. Context retrieval / staleness issues
  const contextIssues = simulationRuns.filter((r) =>
    r.playbackSteps.some((s) => /context|expired|missing|stale/i.test(s.detail))
  );
  if (contextIssues.length > 0 || version.config.contextBindings.maxContextAgeMs > 3_600_000) {
    recs.push({
      schemaVersion: IMPROVEMENT_REC_SCHEMA_VERSION,
      recommendationId: `rec-context-freshness-${version.versionId}`,
      agentId: version.agentId,
      targetVersionId: version.versionId,
      category: "context-retrieval-failures",
      origin: "deterministic-rule",
      severity: "medium",
      title: "Tighten context freshness window to reduce stale decisions",
      observedProblem:
        contextIssues.length > 0
          ? `${contextIssues.length} run(s) reported missing or expired context records.`
          : `Context max-age (${Math.round(version.config.contextBindings.maxContextAgeMs / 60000)}m) exceeds recommended 30m operational window.`,
      supportingTraceIds: contextIssues.map((r) => r.traceId),
      supportingEvalIds: [],
      proposedPatches: [
        {
          section: "contextBindings",
          fieldPath: "contextBindings.maxContextAgeMs",
          currentValue: version.config.contextBindings.maxContextAgeMs,
          proposedValue: 1_800_000,
          description: "Set context freshness ceiling to 30 minutes (1,800,000 ms).",
        },
      ],
      expectedBenefit: "Prevents agents from acting on stale organizational policies or inventory context.",
      potentialRisks: ["More frequent context refresh lookups under high load."],
      affectedComponents: ["contextBindings.maxContextAgeMs"],
      requiredScenarioIds: ["sim-data-02"],
      approvalRequirement: "Standard candidate evaluation.",
      createdAt: nowIso,
    });
  }

  // 5. Poor evaluation scores from Eval Studio
  const lowEvalRuns = evalRuns.filter(
    (e) => e.passRatePct < version.config.evaluationCriteria.minPassRatePct
  );
  if (lowEvalRuns.length > 0) {
    recs.push({
      schemaVersion: IMPROVEMENT_REC_SCHEMA_VERSION,
      recommendationId: `rec-eval-score-${version.versionId}`,
      agentId: version.agentId,
      targetVersionId: version.versionId,
      category: "poor-evaluation-scores",
      origin: "deterministic-rule",
      severity: "high",
      title: "Strengthen deterministic validation temperature and step guardrails",
      observedProblem: `${lowEvalRuns.length} evaluation run(s) scored below the ${version.config.evaluationCriteria.minPassRatePct}% acceptance threshold.`,
      supportingTraceIds: lowEvalRuns.flatMap((e) => e.caseResults.filter((c) => !c.passed).map((c) => c.traceId)).slice(0, 5),
      supportingEvalIds: lowEvalRuns.map((e) => e.runId),
      proposedPatches: [
        {
          section: "agentDefinition",
          fieldPath: "agentDefinition.temperature",
          currentValue: version.config.agentDefinition.temperature,
          proposedValue: 0.1,
          description: "Lower generation temperature to 0.1 for stricter structured output reliability.",
        },
      ],
      expectedBenefit: "Reduces response variance and improves deterministic schema pass rates.",
      potentialRisks: ["Less creative phrasing in free-form summaries."],
      affectedComponents: ["agentDefinition.temperature"],
      requiredScenarioIds: version.config.evaluationCriteria.requiredScenarioIds,
      approvalRequirement: "Must pass full regression suite before promotion.",
      createdAt: nowIso,
    });
  }

  // 6. Excessive workflow steps / resource consumption
  if (version.config.executionBudgets.maxSteps > 25) {
    recs.push({
      schemaVersion: IMPROVEMENT_REC_SCHEMA_VERSION,
      recommendationId: `rec-steps-bound-${version.versionId}`,
      agentId: version.agentId,
      targetVersionId: version.versionId,
      category: "resource-consumption",
      origin: "deterministic-rule",
      severity: "low",
      title: "Tighten max step budget to prevent runaway agent loops",
      observedProblem: `Configured step budget (${version.config.executionBudgets.maxSteps} steps) is higher than the workflow graph size (${version.config.workflowGraph.nodes.length} nodes).`,
      supportingTraceIds: [],
      supportingEvalIds: [],
      proposedPatches: [
        {
          section: "executionBudgets",
          fieldPath: "executionBudgets.maxSteps",
          currentValue: version.config.executionBudgets.maxSteps,
          proposedValue: Math.max(12, version.config.workflowGraph.nodes.length * 2),
          description: "Bound execution step ceiling to 2x graph node count.",
        },
      ],
      expectedBenefit: "Prevents wasted tool invocations and bounds worst-case execution cost.",
      potentialRisks: ["May halt legitimate long multi-retry flows if set too tight."],
      affectedComponents: ["executionBudgets.maxSteps"],
      requiredScenarioIds: version.config.evaluationCriteria.requiredScenarioIds.slice(0, 1),
      approvalRequirement: "Standard candidate evaluation.",
      createdAt: nowIso,
    });
  }

  // 7. Human feedback annotations requesting review/failure
  const negativeFeedback = humanFeedback.filter((f) => f.verdict === "fail" || f.verdict === "needs_review");
  if (negativeFeedback.length > 0) {
    recs.push({
      schemaVersion: IMPROVEMENT_REC_SCHEMA_VERSION,
      recommendationId: `rec-human-feedback-${version.versionId}`,
      agentId: version.agentId,
      targetVersionId: version.versionId,
      category: "human-feedback",
      origin: "deterministic-rule",
      severity: "medium",
      title: "Incorporate reviewer feedback into agent instructions",
      observedProblem: `${negativeFeedback.length} human review annotation(s) flagged issues: "${negativeFeedback[0].comment}".`,
      supportingTraceIds: [],
      supportingEvalIds: negativeFeedback.map((f) => f.annotationId),
      proposedPatches: [
        {
          section: "agentDefinition",
          fieldPath: "agentDefinition.promptTemplate",
          currentValue: version.config.agentDefinition.promptTemplate,
          proposedValue: `${version.config.agentDefinition.promptTemplate}\nReviewer guidance: ${negativeFeedback[0].comment}`,
          description: "Append reviewer constraint to prompt template.",
        },
      ],
      expectedBenefit: "Aligns agent behavior directly with human reviewer expectations.",
      potentialRisks: ["Requires paired baseline vs. candidate verification to prevent regressions."],
      affectedComponents: ["agentDefinition.promptTemplate"],
      requiredScenarioIds: version.config.evaluationCriteria.requiredScenarioIds,
      approvalRequirement: "Reviewer sign-off recommended.",
      createdAt: nowIso,
    });
  }

  return recs;
}

export function applyPatchesToConfig(
  config: VersionConfigurationSnapshot,
  patches: ImprovementConfigPatch[]
): VersionConfigurationSnapshot {
  const next = deepCloneConfig(config);
  for (const patch of patches) {
    const parts = patch.fieldPath.split(".");
    if (parts.length !== 2) continue;
    const [section, key] = parts as [keyof VersionConfigurationSnapshot, string];
    const target = next[section] as unknown as Record<string, unknown>;
    if (target && typeof target === "object") {
      target[key] = deepCloneConfig(patch.proposedValue);
    }
    // Keep gov.budget node config synchronized when executionBudgets.spendingLimitInr is updated
    if (patch.fieldPath === "executionBudgets.spendingLimitInr" && typeof patch.proposedValue === "number") {
      const budgetNode = next.workflowGraph.nodes.find((n) => n.typeId === "gov.budget");
      if (budgetNode) {
        budgetNode.config = { ...budgetNode.config, maxBudgetInr: patch.proposedValue };
      }
    }
  }
  return next;
}
