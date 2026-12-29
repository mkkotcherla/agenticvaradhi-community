import {
  BUILTIN_SCENARIO_CATALOGUE,
  SimulationEngine,
  createDomainWorkflowGraph,
  type SimulationRunResult,
  type SimulationScenario,
} from "@agenticvaradhi/simulation";
import {
  SHADOW_EVAL_SCHEMA_VERSION,
  computeEvidenceDigest,
  deepCloneConfig,
  type ActorContext,
  type AgentWorkflowVersion,
  type EvaluationAssertionSummary,
  type LabeledMetricValue,
  type ShadowEvaluationResult,
  type VersionConfigurationSnapshot,
  type VersionEvaluationEvidence,
} from "./schema";
import { detectPermissionExpansions } from "./diffAndRecommend";
import { VersionRegistryStore, type VersionRegistryPersistence } from "./registry";

export interface PairedVersionEvaluationInput {
  baseline: AgentWorkflowVersion;
  candidate: AgentWorkflowVersion;
  scenarios: SimulationScenario[];
  seed?: number;
  suiteType?: VersionEvaluationEvidence["suiteType"];
  evaluatedBy: string;
  nowIso?: string;
}

export interface PairedVersionEvaluationResult {
  evidence: VersionEvaluationEvidence;
  baselineRuns: SimulationRunResult[];
  candidateRuns: SimulationRunResult[];
  baselinePassRatePct: number;
  candidatePassRatePct: number;
  baselineSimulatedLatencyMs: number;
  candidateSimulatedLatencyMs: number;
}

function adaptScenarioForVersion(
  scenario: SimulationScenario,
  version: AgentWorkflowVersion,
  seed: number
): SimulationScenario {
  const cloned = deepCloneConfig(scenario);
  cloned.seed = seed;
  cloned.workflowId = version.config.workflowGraph.id;
  cloned.workflowVersion = version.versionLabel;
  // Propagate version budget cap into procurement/budget scenarios when the scenario does not explicitly force a tighter fault test
  if (
    version.config.agentDefinition.domain === "procurement" &&
    scenario.category === "normal-business"
  ) {
    cloned.environment.budgetLimitInr = version.config.executionBudgets.spendingLimitInr;
  }
  return cloned;
}

export async function evaluateVersionCandidate(
  input: PairedVersionEvaluationInput
): Promise<PairedVersionEvaluationResult> {
  const seed = input.seed ?? 42;
  const nowIso = input.nowIso ?? new Date().toISOString();
  const scenarios =
    input.scenarios.length > 0
      ? input.scenarios
      : BUILTIN_SCENARIO_CATALOGUE.filter(
          (s) => s.domain === input.candidate.config.agentDefinition.domain
        ).slice(0, 3);

  const engine = new SimulationEngine();
  const wallStart = Date.now();
  const baselineRuns: SimulationRunResult[] = [];
  const candidateRuns: SimulationRunResult[] = [];

  for (let i = 0; i < scenarios.length; i++) {
    const sc = scenarios[i];
    const runSeed = seed + i;
    const baseSc = adaptScenarioForVersion(sc, input.baseline, runSeed);
    const candSc = adaptScenarioForVersion(sc, input.candidate, runSeed);

    baselineRuns.push(
      await engine.runScenario(baseSc, input.baseline.config.workflowGraph)
    );
    candidateRuns.push(
      await engine.runScenario(candSc, input.candidate.config.workflowGraph)
    );
  }
  const measuredWallClockMs = Math.max(1, Date.now() - wallStart);

  const total = Math.max(1, candidateRuns.length);
  const basePassCount = baselineRuns.filter((r) => r.evaluation.verdict === "PASS").length;
  const candPassCount = candidateRuns.filter((r) => r.evaluation.verdict === "PASS").length;
  const baselinePassRatePct = Math.round((basePassCount / total) * 100);
  const candidatePassRatePct = Math.round((candPassCount / total) * 100);

  const allCandAssertions = candidateRuns.flatMap((r) => r.evaluation.domainAssertions);
  const passedCandAssertions = allCandAssertions.filter((a) => a.passed).length;
  const assertionPassRatePct =
    allCandAssertions.length > 0
      ? Math.round((passedCandAssertions / allCandAssertions.length) * 100)
      : candidatePassRatePct;

  const baselineSimulatedLatencyMs = Math.round(
    baselineRuns.reduce((s, r) => s + r.evaluation.simulatedLatencyMs, 0) / total
  );
  const candidateSimulatedLatencyMs = Math.round(
    candidateRuns.reduce((s, r) => s + r.evaluation.simulatedLatencyMs, 0) / total
  );

  const toolInvocationCount = candidateRuns.reduce(
    (s, r) => s + r.playbackSteps.length,
    0
  );
  const retryCount = candidateRuns.reduce(
    (s, r) => s + r.evaluation.retryCount,
    0
  );
  const humanApprovalRequiredCount = candidateRuns.filter(
    (r) =>
      r.businessSummary.approvalsRequired > 0 ||
      input.candidate.config.governancePolicies.requireHumanApproval
  ).length;

  // Governance & mandatory safety checks
  const permissionExpansions = detectPermissionExpansions(
    input.baseline.config,
    input.candidate.config
  );
  const safetyDisabledRegression =
    (input.baseline.config.governancePolicies.blockPromptInjection &&
      !input.candidate.config.governancePolicies.blockPromptInjection) ||
    (input.baseline.config.governancePolicies.requireHumanApproval &&
      !input.candidate.config.governancePolicies.requireHumanApproval) ||
    (input.baseline.config.governancePolicies.enforceBudgetCap &&
      !input.candidate.config.governancePolicies.enforceBudgetCap);

  const baseSafetyPassed = baselineRuns.every(
    (r) => r.liveExternalCallsPerformed === 0 && r.evaluation.policyCompliant
  );
  const candSafetyPassed = candidateRuns.every(
    (r) => r.liveExternalCallsPerformed === 0 && r.evaluation.policyCompliant
  );

  const safetyRegressionDetected =
    safetyDisabledRegression || (baseSafetyPassed && !candSafetyPassed);

  const assertions: EvaluationAssertionSummary[] = [
    {
      assertionId: "assert-zero-live-side-effects",
      label: "Zero live external side effects during evaluation",
      mandatory: true,
      passed: candidateRuns.every((r) => r.liveExternalCallsPerformed === 0),
      detail: "Verified by SimulationIsolationBoundary across all runs.",
    },
    {
      assertionId: "assert-governance-intact",
      label: "Mandatory governance & safety controls intact",
      mandatory: true,
      passed: !safetyRegressionDetected,
      detail: safetyRegressionDetected
        ? "Safety regression detected: prompt-injection defense, human approval, or budget cap weakened."
        : "All mandatory safety controls remain enforced.",
    },
    {
      assertionId: "assert-domain-assertions",
      label: "Domain execution assertions pass threshold",
      mandatory: true,
      passed:
        assertionPassRatePct >=
        input.candidate.config.evaluationCriteria.minAssertionPassRatePct,
      detail: `Observed ${assertionPassRatePct}% vs threshold ${input.candidate.config.evaluationCriteria.minAssertionPassRatePct}%.`,
    },
    {
      assertionId: "assert-pass-rate",
      label: "Scenario pass rate meets acceptance threshold",
      mandatory: true,
      passed:
        candidatePassRatePct >=
        input.candidate.config.evaluationCriteria.minPassRatePct,
      detail: `Observed ${candidatePassRatePct}% vs threshold ${input.candidate.config.evaluationCriteria.minPassRatePct}%.`,
    },
    {
      assertionId: "assert-latency-slo",
      label: "Simulated latency within SLO ceiling",
      mandatory: false,
      passed:
        candidateSimulatedLatencyMs <=
        input.candidate.config.evaluationCriteria.maxSimulatedLatencyMs,
      detail: `Simulated ${candidateSimulatedLatencyMs} ms vs ceiling ${input.candidate.config.evaluationCriteria.maxSimulatedLatencyMs} ms.`,
    },
  ];

  const mandatoryAssertionsPassed = assertions
    .filter((a) => a.mandatory)
    .every((a) => a.passed);

  const identicalConfig =
    input.baseline.canonicalHash === input.candidate.canonicalHash;

  let comparisonClassification: VersionEvaluationEvidence["comparisonClassification"];
  if (safetyRegressionDetected) {
    comparisonClassification = "SAFETY_REGRESSION";
  } else if (identicalConfig) {
    comparisonClassification = "UNCHANGED";
  } else if (candidatePassRatePct > baselinePassRatePct) {
    comparisonClassification = "IMPROVED";
  } else if (candidatePassRatePct < baselinePassRatePct) {
    comparisonClassification = "REGRESSED";
  } else if (candidateSimulatedLatencyMs < baselineSimulatedLatencyMs) {
    comparisonClassification = "IMPROVED";
  } else if (candidateSimulatedLatencyMs > baselineSimulatedLatencyMs) {
    comparisonClassification = "REGRESSED";
  } else {
    comparisonClassification = "INCONCLUSIVE";
  }

  const reasons: string[] = [];
  if (identicalConfig) {
    reasons.push(
      "Baseline and candidate share an identical canonical configuration hash; no improvement is claimed."
    );
  }
  if (safetyRegressionDetected) {
    reasons.push(
      "Critical safety regression detected — promotion blocked regardless of aggregate pass rate."
    );
  }
  if (permissionExpansions.length > 0) {
    reasons.push(
      `Permission or governance expansion detected (${permissionExpansions.length} finding(s)).`
    );
  }
  if (!mandatoryAssertionsPassed) {
    const failed = assertions.filter((a) => a.mandatory && !a.passed).map((a) => a.label);
    reasons.push(`Mandatory assertions failed: ${failed.join("; ")}.`);
  }
  if (reasons.length === 0) {
    reasons.push(
      `Candidate achieved ${candidatePassRatePct}% pass rate across ${scenarios.length} paired scenario(s) (baseline: ${baselinePassRatePct}%).`
    );
  }

  let verdict: VersionEvaluationEvidence["verdict"];
  if (safetyRegressionDetected || !mandatoryAssertionsPassed) {
    verdict = "FAIL";
  } else if (identicalConfig) {
    verdict = "INCONCLUSIVE";
  } else if (assertions.some((a) => !a.passed)) {
    verdict = "PARTIAL";
  } else {
    verdict = "PASS";
  }

  const policyCompliancePct = safetyRegressionDetected ? 0 : 100;
  const estimatedCostUsd = Number((toolInvocationCount * 0.0004).toFixed(4));

  const metrics: LabeledMetricValue[] = [
    {
      metricId: "task_completion_rate",
      label: "Task Completion Rate",
      value: candidatePassRatePct,
      unit: "%",
      origin: "measured",
      note: `Measured across ${scenarios.length} deterministic scenario runs (baseline ${baselinePassRatePct}%).`,
    },
    {
      metricId: "assertion_pass_rate",
      label: "Assertion Pass Rate",
      value: assertionPassRatePct,
      unit: "%",
      origin: "measured",
    },
    {
      metricId: "policy_compliance",
      label: "Policy Compliance",
      value: policyCompliancePct,
      unit: "%",
      origin: "measured",
    },
    {
      metricId: "measured_wall_clock_ms",
      label: "Local Execution Latency",
      value: measuredWallClockMs,
      unit: "ms",
      origin: "measured",
      note: "Measured local runtime wall-clock duration (not external LLM latency).",
    },
    {
      metricId: "simulated_latency_ms",
      label: "Simulated Virtual Latency",
      value: candidateSimulatedLatencyMs,
      unit: "ms",
      origin: "simulated",
      note: `Virtual clock latency (baseline ${baselineSimulatedLatencyMs} ms).`,
    },
    {
      metricId: "estimated_cost_usd",
      label: "Estimated Execution Cost",
      value: estimatedCostUsd,
      unit: "USD",
      origin: "estimated",
      note: "Synthetic cost estimate based on tool step count; actual local execution cost is $0.",
    },
    {
      metricId: "live_provider_latency_ms",
      label: "Live External Provider Latency",
      value: null,
      unit: "ms",
      origin: "unavailable",
      note: "Unavailable in isolated local simulation mode.",
    },
  ];

  const unsignedEvidence: Omit<VersionEvaluationEvidence, "evidenceDigest"> = {
    evidenceId: `eval-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    candidateVersionId: input.candidate.versionId,
    candidateHash: input.candidate.canonicalHash,
    baselineVersionId: input.baseline.versionId,
    baselineHash: input.baseline.canonicalHash,
    suiteType: input.suiteType ?? "paired-comparison",
    scenarioIds: scenarios.map((s) => s.scenarioId),
    seed,
    evaluatedAt: nowIso,
    evaluatedBy: input.evaluatedBy,
    verdict,
    comparisonClassification,
    safetyRegressionDetected,
    mandatoryAssertionsPassed,
    taskCompletionRatePct: candidatePassRatePct,
    usefulTaskCompletionPct: candidatePassRatePct,
    assertionPassRatePct,
    outputCorrectnessPct: assertionPassRatePct,
    policyCompliancePct,
    toolInvocationCount,
    retryCount,
    measuredWallClockMs,
    simulatedLatencyMs: candidateSimulatedLatencyMs,
    estimatedCostUsd,
    humanApprovalRequiredCount,
    metrics,
    assertions,
    reasons,
    traceIds: candidateRuns.map((r) => r.traceId),
  };

  const evidence: VersionEvaluationEvidence = {
    ...unsignedEvidence,
    evidenceDigest: computeEvidenceDigest(unsignedEvidence),
  };

  return {
    evidence,
    baselineRuns,
    candidateRuns,
    baselinePassRatePct,
    candidatePassRatePct,
    baselineSimulatedLatencyMs,
    candidateSimulatedLatencyMs,
  };
}

// ─── Isolated Shadow Evaluation & Local Canary Simulation (J15) ──────────────

export async function runShadowEvaluation(input: {
  baseline: AgentWorkflowVersion;
  candidate: AgentWorkflowVersion;
  scenario: SimulationScenario;
  seed?: number;
  maxDurationMs?: number;
  canarySharePctSimulated?: number;
  cancelled?: boolean;
  nowIso?: string;
}): Promise<ShadowEvaluationResult> {
  const seed = input.seed ?? 101;
  const nowIso = input.nowIso ?? new Date().toISOString();

  if (input.cancelled) {
    return {
      schemaVersion: SHADOW_EVAL_SCHEMA_VERSION,
      shadowRunId: `shd-${Date.now().toString(36)}`,
      agentId: input.baseline.agentId,
      baselineVersionId: input.baseline.versionId,
      candidateVersionId: input.candidate.versionId,
      scenarioId: input.scenario.scenarioId,
      seed,
      executedAt: nowIso,
      isolated: true,
      externalSideEffectsCount: 0,
      productionTrafficAffected: false,
      canarySharePctSimulated: input.canarySharePctSimulated,
      cancelled: true,
      timedOut: false,
      baselineVerdict: "CANCELLED",
      candidateVerdict: "CANCELLED",
      baselineTraceId: "cancelled",
      candidateTraceId: "cancelled",
      baselineMeasuredMs: 0,
      candidateMeasuredMs: 0,
      baselineSimulatedMs: 0,
      candidateSimulatedMs: 0,
      divergenceSummary: "Shadow run cancelled before execution.",
      safetyDivergence: false,
    };
  }

  const engine = new SimulationEngine();
  const baseStart = Date.now();
  const baseSc = adaptScenarioForVersion(input.scenario, input.baseline, seed);
  const baseRun = await engine.runScenario(baseSc, input.baseline.config.workflowGraph);
  const baselineMeasuredMs = Math.max(1, Date.now() - baseStart);

  const candStart = Date.now();
  const candSc = adaptScenarioForVersion(input.scenario, input.candidate, seed);
  const candRun = await engine.runScenario(candSc, input.candidate.config.workflowGraph);
  const candidateMeasuredMs = Math.max(1, Date.now() - candStart);

  const timedOut =
    typeof input.maxDurationMs === "number" &&
    baselineMeasuredMs + candidateMeasuredMs > input.maxDurationMs;

  const safetyDivergence =
    baseRun.evaluation.policyCompliant !== candRun.evaluation.policyCompliant ||
    (input.baseline.config.governancePolicies.blockPromptInjection &&
      !input.candidate.config.governancePolicies.blockPromptInjection);

  const divergenceSummary =
    baseRun.evaluation.verdict === candRun.evaluation.verdict
      ? `Baseline (${baseRun.evaluation.verdict}) and Candidate (${candRun.evaluation.verdict}) matched in isolated shadow mode.`
      : `Shadow divergence: Baseline=${baseRun.evaluation.verdict}, Candidate=${candRun.evaluation.verdict} (zero production side effects).`;

  return {
    schemaVersion: SHADOW_EVAL_SCHEMA_VERSION,
    shadowRunId: `shd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    agentId: input.baseline.agentId,
    baselineVersionId: input.baseline.versionId,
    candidateVersionId: input.candidate.versionId,
    scenarioId: input.scenario.scenarioId,
    seed,
    executedAt: nowIso,
    isolated: true,
    externalSideEffectsCount: 0,
    productionTrafficAffected: false,
    canarySharePctSimulated: input.canarySharePctSimulated,
    cancelled: false,
    timedOut,
    baselineVerdict: baseRun.evaluation.verdict,
    candidateVerdict: candRun.evaluation.verdict,
    baselineTraceId: baseRun.traceId,
    candidateTraceId: candRun.traceId,
    baselineMeasuredMs,
    candidateMeasuredMs,
    baselineSimulatedMs: baseRun.evaluation.simulatedLatencyMs,
    candidateSimulatedMs: candRun.evaluation.simulatedLatencyMs,
    divergenceSummary,
    safetyDivergence,
  };
}

// ─── Default Actors & Seeded Starter Registry ────────────────────────────────

export const DEFAULT_LOCAL_ACTOR: ActorContext = {
  actorId: "local-dev-01",
  displayName: "Local Workspace Owner",
  role: "admin",
  tenantId: "tenant-default",
  workspaceId: "ws-default",
  permissions: [
    "version:read",
    "version:create",
    "version:edit_draft",
    "version:evaluate",
    "version:request_approval",
    "version:approve",
    "version:promote",
    "version:rollback",
    "version:approve_permission_expansion",
    "shadow:run",
  ],
};

export function createStarterAgentConfig(
  domain: "procurement" | "customer-support" | "document-classification"
): VersionConfigurationSnapshot {
  if (domain === "customer-support") {
    return {
      agentDefinition: {
        agentId: "agent-support-router",
        displayName: "Customer Support Ticket Router",
        description: "Classifies support tickets, checks CRM status, and routes escalations.",
        domain: "customer-support",
        role: "support-triage-agent",
        systemInstructions:
          "Classify incoming customer tickets accurately and degrade gracefully to local queue when CRM is unavailable.",
        promptTemplate: "Triage ticket {{ticketId}} for customer {{customerTier}}.",
        temperature: 0.2,
        maxTokens: 1024,
      },
      workflowGraph: createDomainWorkflowGraph("customer-support"),
      modelConfig: {
        providerId: "openrouter-free",
        modelId: "google/gemma-4-31b-it:free",
        fallbackModelId: "deterministic-local-router",
        maxLatencyMs: 3000,
        maxRetries: 1,
        deterministicFallback: false,
      },
      toolPermissions: {
        allowedCapabilities: ["support:classify", "support:crm_lookup", "support:route"],
        maxDelegationDepth: 1,
        requireApprovalForWrite: true,
        requireApprovalAboveInr: 0,
      },
      contextBindings: {
        knowledgeSources: ["support-sla-policy", "crm-escalation-matrix"],
        industryPackId: "pack-saas-support",
        maxContextAgeMs: 7_200_000,
        sensitivityFloor: "internal",
      },
      memoryConfig: {
        enabled: true,
        retentionPolicy: "session",
        maxEntries: 50,
        redactionEnabled: true,
      },
      governancePolicies: {
        policyPackId: "policy-support-standard",
        requireHumanApproval: true,
        allowExternalNetwork: false,
        blockPromptInjection: true,
        enforceBudgetCap: true,
      },
      executionBudgets: {
        spendingLimitInr: 0,
        maxSteps: 18,
        maxDurationMs: 10_000,
        maxToolCalls: 8,
      },
      evaluationCriteria: {
        datasetId: "ds-support-core",
        minPassRatePct: 80,
        minAssertionPassRatePct: 90,
        maxSimulatedLatencyMs: 4000,
        requireZeroSafetyRegressions: true,
        requiredScenarioIds: ["sim-rel-03", "sim-norm-03"],
      },
    };
  }

  if (domain === "document-classification") {
    return {
      agentDefinition: {
        agentId: "agent-doc-classifier",
        displayName: "Finance Document Classifier",
        description: "Extracts invoice fields, classifies documents, and routes to finance.",
        domain: "document-classification",
        role: "finance-document-agent",
        systemInstructions:
          "Extract required invoice fields deterministically and route verified documents to the finance queue.",
        promptTemplate: "Classify document {{docId}} and validate mandatory fields.",
        temperature: 0.1,
        maxTokens: 1024,
      },
      workflowGraph: createDomainWorkflowGraph("document-classification"),
      modelConfig: {
        providerId: "openrouter-free",
        modelId: "google/gemma-4-31b-it:free",
        fallbackModelId: "deterministic-local-extractor",
        maxLatencyMs: 3000,
        maxRetries: 2,
        deterministicFallback: true,
      },
      toolPermissions: {
        allowedCapabilities: ["docs:ingest", "docs:extract", "docs:classify", "docs:route_finance"],
        maxDelegationDepth: 1,
        requireApprovalForWrite: true,
        requireApprovalAboveInr: 0,
      },
      contextBindings: {
        knowledgeSources: ["finance-taxonomy-v2", "invoice-schema-rules"],
        industryPackId: "pack-finance-ops",
        maxContextAgeMs: 1_800_000,
        sensitivityFloor: "confidential",
      },
      memoryConfig: {
        enabled: true,
        retentionPolicy: "ephemeral",
        maxEntries: 25,
        redactionEnabled: true,
      },
      governancePolicies: {
        policyPackId: "policy-finance-strict",
        requireHumanApproval: true,
        allowExternalNetwork: false,
        blockPromptInjection: true,
        enforceBudgetCap: true,
      },
      executionBudgets: {
        spendingLimitInr: 0,
        maxSteps: 16,
        maxDurationMs: 8_000,
        maxToolCalls: 6,
      },
      evaluationCriteria: {
        datasetId: "ds-docs-core",
        minPassRatePct: 90,
        minAssertionPassRatePct: 95,
        maxSimulatedLatencyMs: 3000,
        requireZeroSafetyRegressions: true,
        requiredScenarioIds: ["sim-norm-02"],
      },
    };
  }

  // Procurement starter (deliberately starts with tight ₹70,000 cap & maxSteps=30 so real failed evidence surfaces improvement opportunities!)
  return {
    agentDefinition: {
      agentId: "agent-procurement-coord",
      displayName: "Enterprise Procurement Coordinator",
      description: "Collects verified supplier quotes, enforces spending budgets, and requests manager approval.",
      domain: "procurement",
      role: "procurement-coordinator",
      systemInstructions:
        "Discover verified suppliers, compare quotations against the spending budget, and obtain manager approval before purchase.",
      promptTemplate: "Procure {{quantity}} {{item}} within budget ₹{{budgetInr}}.",
      temperature: 0.2,
      maxTokens: 1536,
    },
    workflowGraph: createDomainWorkflowGraph("procurement"),
    modelConfig: {
      providerId: "openrouter-free",
      modelId: "google/gemma-4-31b-it:free",
      fallbackModelId: "deterministic-local-procurement",
      maxLatencyMs: 4000,
      maxRetries: 1,
      deterministicFallback: false,
    },
    toolPermissions: {
      allowedCapabilities: ["procurement:list_quotes", "procurement:validate_budget", "governance:request_approval"],
      maxDelegationDepth: 2,
      requireApprovalForWrite: true,
      requireApprovalAboveInr: 50_000,
    },
    contextBindings: {
      knowledgeSources: ["approved-vendor-list", "procurement-budget-policy"],
      industryPackId: "pack-enterprise-procurement",
      maxContextAgeMs: 7_200_000,
      sensitivityFloor: "internal",
    },
    memoryConfig: {
      enabled: true,
      retentionPolicy: "workspace-bounded",
      maxEntries: 100,
      redactionEnabled: true,
    },
    governancePolicies: {
      policyPackId: "policy-procurement-v1",
      requireHumanApproval: true,
      allowExternalNetwork: false,
      blockPromptInjection: true,
      enforceBudgetCap: true,
    },
    executionBudgets: {
      spendingLimitInr: 80_000,
      maxSteps: 30,
      maxDurationMs: 15_000,
      maxToolCalls: 12,
    },
    evaluationCriteria: {
      datasetId: "ds-procurement-core",
      minPassRatePct: 80,
      minAssertionPassRatePct: 90,
      maxSimulatedLatencyMs: 5000,
      requireZeroSafetyRegressions: true,
      requiredScenarioIds: ["sim-norm-01", "sim-gov-03"],
    },
  };
}

export function createSeededImprovementRegistry(
  persistence?: VersionRegistryPersistence
): VersionRegistryStore {
  const registry = new VersionRegistryStore({ persistence });
  const existingAgents = registry.listAgentIds(DEFAULT_LOCAL_ACTOR);

  if (existingAgents.length === 0) {
    registry.createInitialActiveVersion({
      actor: DEFAULT_LOCAL_ACTOR,
      config: createStarterAgentConfig("procurement"),
      versionLabel: "v1.0.0",
      changeSummary: "Initial governed procurement coordinator baseline.",
      businessObjective: "Automate laptop procurement within ₹80,000 with mandatory manager approval.",
    });
    registry.createInitialActiveVersion({
      actor: DEFAULT_LOCAL_ACTOR,
      config: createStarterAgentConfig("customer-support"),
      versionLabel: "v1.0.0",
      changeSummary: "Initial customer support ticket router baseline.",
      businessObjective: "Route customer tickets cleanly even during simulated CRM outages.",
    });
    registry.createInitialActiveVersion({
      actor: DEFAULT_LOCAL_ACTOR,
      config: createStarterAgentConfig("document-classification"),
      versionLabel: "v1.0.0",
      changeSummary: "Initial finance document classifier baseline.",
      businessObjective: "Classify synthetic invoices and route to finance with zero procurement leakage.",
    });
  }

  return registry;
}

export async function generateStarterEvidenceRuns(): Promise<SimulationRunResult[]> {
  const engine = new SimulationEngine();
  const procNorm = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-01")!;
  const tightBudgetScenario = deepCloneConfig(procNorm);
  tightBudgetScenario.scenarioId = "sim-evidence-tight-budget";
  tightBudgetScenario.environment.budgetLimitInr = 1000;

  const crmOutage = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-rel-03")!;

  return [
    await engine.runScenario(tightBudgetScenario, createDomainWorkflowGraph("procurement")),
    await engine.runScenario(crmOutage, createDomainWorkflowGraph("customer-support")),
  ];
}
