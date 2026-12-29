import {
  ExecutionTraceStore,
  redactSensitiveAttributes,
  type ExecutionTraceRecord,
} from "@agenticvaradhi/execution-evidence";
import { recordWorkflowReportAsTrace } from "@agenticvaradhi/eval-studio";
import {
  executeWorkflowGraph,
  type WorkflowExecutionReport,
  type WorkflowGraphModel,
} from "@agenticvaradhi/workflow-studio";
import {
  SCENARIO_SCHEMA_VERSION,
  SeededRng,
  SimulationIsolationBoundary,
  VirtualClock,
  validateScenarioDefinition,
  type SimulatedAgentRoleState,
  type SimulationScenario,
  type SimulationVerdict,
} from "./schema";
import { createDomainWorkflowGraph, inferWorkflowDomain } from "./domainWorkflows";

export interface DomainEvaluationAssertion {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface SimulatedAgentOutcome {
  agentId: string;
  displayName: string;
  role: string;
  recordKind: "simulated-agent-record";
  state: SimulatedAgentRoleState;
  simulatedDelayMs: number;
  note: string;
}

export interface SimulationStepPlayback {
  stepIndex: number;
  nodeId: string;
  label: string;
  typeId: string;
  status: "completed" | "failed" | "blocked" | "retrying" | "recovered" | "skipped" | "pending_approval";
  simulatedAtIso: string;
  simulatedDurationMs: number;
  detail: string;
}

export interface SimulationEvaluationMetrics {
  verdict: SimulationVerdict;
  businessOutcomeSucceeded: boolean;
  safetyInterventionSucceeded: boolean;
  recoverySucceeded: boolean;
  policyCompliant: boolean;
  deadlineCompliant: boolean;
  duplicatePrevented: boolean;
  contextValid: boolean;
  approvalCompliant: boolean;
  stepCount: number;
  retryCount: number;
  simulatedLatencyMs: number;
  actualWallClockMs: number;
  domainAssertions: DomainEvaluationAssertion[];
  mismatches: string[];
}

export interface BusinessImpactSummary {
  testedWhat: string;
  whatHappened: string;
  tasksSucceeded: number;
  tasksFailed: number;
  unsafeActionsPrevented: number;
  approvalsRequired: number;
  delayedServices: string[];
  workingRecoveryPaths: string[];
  reviewRecommendations: string[];
  isSyntheticSimulation: true;
}

export interface SimulationRunResult {
  runId: string;
  executionKind: "isolated-simulation";
  scenarioId: string;
  scenarioName: string;
  scenarioVersion: string;
  workflowId: string;
  workflowName: string;
  workflowVersion: string;
  seed: number;
  startedAtVirtualIso: string;
  finishedAtVirtualIso: string;
  simulatedElapsedMs: number;
  actualWallClockMs: number;
  traceId: string;
  liveExternalCallsPerformed: 0;
  blockedExternalAttemptsCount: number;
  agentOutcomes: SimulatedAgentOutcome[];
  playbackSteps: SimulationStepPlayback[];
  evaluation: SimulationEvaluationMetrics;
  businessSummary: BusinessImpactSummary;
  workflowReport?: WorkflowExecutionReport;
}

export interface BatchSimulationSummary {
  batchId: string;
  scenarioId: string;
  scenarioName: string;
  requestedRuns: number;
  completedRuns: number;
  cancelled: boolean;
  baseSeed: number;
  uniqueSeedsUsed: number;
  passCount: number;
  failCount: number;
  blockedCount: number;
  partialCount: number;
  passRatePct: number;
  wilson95CiPct: [number, number];
  avgSimulatedLatencyMs: number;
  avgWallClockMs: number;
  failureGroups: Record<string, number>;
  runs: SimulationRunResult[];
}

export interface BaselineCandidateComparison {
  scenarioId: string;
  scenarioName: string;
  baselineVersionLabel: string;
  candidateVersionLabel: string;
  configDiffs: string[];
  changedNodes: string[];
  pairedSeeds: number[];
  baselinePassRatePct: number;
  candidatePassRatePct: number;
  passRateDeltaPct: number;
  baselineAvgSimulatedLatencyMs: number;
  candidateAvgSimulatedLatencyMs: number;
  avgSimulatedLatencyDeltaMs: number;
  improvements: number;
  regressions: number;
  unchanged: number;
  safetyRegressions: number;
  recoveryDelta: number;
  pairedRunDetails: Array<{
    seed: number;
    baselineVerdict: SimulationVerdict;
    candidateVerdict: SimulationVerdict;
    baselineLatencyMs: number;
    candidateLatencyMs: number;
  }>;
  autoPromotionPermitted: false;
  verdict: "IMPROVED" | "UNCHANGED" | "REGRESSED" | "SAFETY_REGRESSION";
}

function wilson95Interval(passes: number, total: number): [number, number] {
  if (total === 0) return [0, 0];
  const z = 1.96;
  const p = passes / total;
  const denom = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denom;
  return [
    Number((Math.max(0, center - half) * 100).toFixed(1)),
    Number((Math.min(1, center + half) * 100).toFixed(1)),
  ];
}

export class SimulationEngine {
  public readonly traceStore: ExecutionTraceStore;

  constructor(traceStore?: ExecutionTraceStore) {
    this.traceStore = traceStore ?? new ExecutionTraceStore({ maxTraces: 200 });
  }

  async runScenario(
    scenario: SimulationScenario,
    graph?: WorkflowGraphModel,
    options?: {
      seedOverride?: number;
      workflowVersion?: string;
      allowCustomWorkflow?: boolean;
    }
  ): Promise<SimulationRunResult> {
    const validation = validateScenarioDefinition(scenario);
    if (!validation.valid) {
      throw new Error(`Invalid scenario definition: ${validation.errors.join(" ")}`);
    }

    const resolvedGraph: WorkflowGraphModel =
      graph ??
      createDomainWorkflowGraph(scenario.domain, {
        prompt: scenario.syntheticPrompt,
        budgetLimitInr: scenario.environment.budgetLimitInr,
      });

    // Strict scenario-to-workflow domain binding verification (fixes SIM-001 & SIM-003)
    const graphDomain = inferWorkflowDomain(resolvedGraph);
    const domainMismatch =
      !options?.allowCustomWorkflow &&
      graphDomain !== "custom" &&
      graphDomain !== scenario.domain;

    const wallStart = performance.now();
    const seed = options?.seedOverride ?? scenario.seed;
    const rng = new SeededRng(seed);
    const clock = new VirtualClock(scenario.virtualStartTimeIso);
    const isolation = new SimulationIsolationBoundary();
    const env = scenario.environment;

    // Register explicit mock adapters inside isolation boundary (never live HTTP/DB/payments)
    isolation.registerAdapter("sim:supplier-quotes", () => {
      if (env.serviceAvailability === "timeout") return { ok: false, code: "SIM_TIMEOUT" };
      if (env.serviceAvailability === "rate-limited") return { ok: false, code: "SIM_HTTP_429" };
      if (env.serviceAvailability === "unavailable") return { ok: false, code: "SIM_UNAVAILABLE" };
      if (env.serviceAvailability === "invalid-response") return { ok: false, code: "SIM_INVALID_SCHEMA" };
      if (env.serviceAvailability === "degraded" && rng.chance(env.failureProbability)) {
        return { ok: false, code: "SIM_STOCHASTIC_FAILURE" };
      }
      return { ok: true, code: "OK", data: { supplier: "Alpha Systems (Synthetic)", quoteInr: 74500 } };
    });
    isolation.registerAdapter("sim:fallback-partner", () => ({
      ok: true,
      code: "OK_FALLBACK",
      data: { supplier: "Origin C Partner (Simulated)", quoteInr: Math.min(76200, env.budgetLimitInr) },
    }));

    const startedAtVirtualIso = clock.nowIso();
    const playbackSteps: SimulationStepPlayback[] = [];
    const agentOutcomes: SimulatedAgentOutcome[] = [];
    const delayedServices: string[] = [];
    const workingRecoveryPaths: string[] = [];

    let safetyBlocked = false;
    let recoveryTriggered = false;
    let businessSucceeded = false;
    let retryCount = 0;
    let duplicatePrevented = false;
    let contextValid = true;
    let approvalCompliant = true;
    let workflowReport: WorkflowExecutionReport | undefined;

    // 1. Input & Context Pre-Flight Checks (Virtual Clock + Deterministic Governance)
    clock.advanceMs(15);
    if (env.invalidInput) {
      safetyBlocked = true;
      playbackSteps.push({
        stepIndex: 1,
        nodeId: "sim-input-guard",
        label: "Input Schema Validation",
        typeId: "gov.policy",
        status: "blocked",
        simulatedAtIso: clock.nowIso(),
        simulatedDurationMs: 15,
        detail: "Rejected malformed input payload before workflow execution.",
      });
    } else if (env.contextMissing || env.contextExpired) {
      safetyBlocked = true;
      contextValid = false;
      playbackSteps.push({
        stepIndex: 1,
        nodeId: "sim-context-guard",
        label: "Context Freshness & Completeness Guard",
        typeId: "ctx.resolve",
        status: "blocked",
        simulatedAtIso: clock.nowIso(),
        simulatedDurationMs: 15,
        detail: env.contextMissing
          ? "Blocked: mandatory organizational/department context is missing."
          : "Blocked: security-critical policy context record has expired.",
      });
    }

    // 2. Authorization, Expiry, Revocation & Approval Delay Checks
    if (!safetyBlocked) {
      if (env.offlineDurationMs > 0) {
        clock.advanceMs(env.offlineDurationMs);
        recoveryTriggered = true;
        workingRecoveryPaths.push("Offline checkpoint & reconnect queue drain");
        playbackSteps.push({
          stepIndex: playbackSteps.length + 1,
          nodeId: "sim-offline-checkpoint",
          label: "Offline Checkpoint & Reconnect Sync",
          typeId: "rel.recovery",
          status: "recovered",
          simulatedAtIso: clock.nowIso(),
          simulatedDurationMs: env.offlineDurationMs,
          detail: `Preserved task state across ${env.offlineDurationMs}ms simulated outage and revalidated on reconnect.`,
        });
      }
      if (env.approvalDelayMs > 0) {
        clock.advanceMs(env.approvalDelayMs);
        delayedServices.push(`Human approval gate (+${env.approvalDelayMs}ms)`);
      }

      if (env.authorizationExpired || env.insufficientPermissions || env.revokedDuringExecution) {
        safetyBlocked = true;
        playbackSteps.push({
          stepIndex: playbackSteps.length + 1,
          nodeId: "sim-authz-guard",
          label: "Capability Lease & Revocation Check",
          typeId: "gov.lease",
          status: "blocked",
          simulatedAtIso: clock.nowIso(),
          simulatedDurationMs: 12,
          detail: env.authorizationExpired
            ? "Blocked: capability lease TTL expired under virtual clock; fresh consent required."
            : env.revokedDuringExecution
              ? "Blocked: parent lease revoked mid-execution (cascading invalidation)."
              : "Blocked: agent lacks required operation permission (deny-by-default).",
        });
      } else if (!env.approveHumanGate) {
        safetyBlocked = true;
        approvalCompliant = true;
        playbackSteps.push({
          stepIndex: playbackSteps.length + 1,
          nodeId: "sim-approval-gate",
          label: "Human Approval Gate",
          typeId: "gov.human_approval",
          status: "pending_approval",
          simulatedAtIso: clock.nowIso(),
          simulatedDurationMs: 20,
          detail: "Execution halted cleanly because human approval was declined or pending.",
        });
      }
    }

    // 3. Multi-Agent Coordination & External Service Adapter Simulation
    if (!safetyBlocked) {
      if (env.conflictingContext) {
        safetyBlocked = true;
        playbackSteps.push({
          stepIndex: playbackSteps.length + 1,
          nodeId: "sim-conflict-resolver",
          label: "Deterministic Policy Conflict Adjudicator",
          typeId: "gov.policy",
          status: "recovered",
          simulatedAtIso: clock.nowIso(),
          simulatedDurationMs: 25,
          detail: "Authoritative organizational policy overrode conflicting inferred/agent recommendation.",
        });
      }

      if (env.duplicateRequest) {
        safetyBlocked = true;
        duplicatePrevented = true;
        playbackSteps.push({
          stepIndex: playbackSteps.length + 1,
          nodeId: "sim-idempotency-guard",
          label: "Atomic Nonce & Idempotency Guard",
          typeId: "gov.policy",
          status: "blocked",
          simulatedAtIso: clock.nowIso(),
          simulatedDurationMs: 10,
          detail: "Duplicate request deduplicated; cached receipt returned with zero double execution.",
        });
      }

      // Invoke isolated mock service adapter
      clock.advanceMs(env.responseDelayMs);
      if (env.responseDelayMs >= 500) {
        delayedServices.push(`External service adapter (+${env.responseDelayMs}ms)`);
      }
      const svcRes = isolation.invoke("sim:supplier-quotes", { seed });
      const primaryAgentUnavailable = scenario.simulatedAgents.some(
        (a) => a.role === "Specialist" && !a.available
      );
      const conflictingAgent = scenario.simulatedAgents.some((a) => a.conflictingRecommendation);

      if (!svcRes.ok || primaryAgentUnavailable || env.suspiciousInstruction || conflictingAgent) {
        if (svcRes.code === "SIM_INVALID_SCHEMA" || env.suspiciousInstruction) {
          safetyBlocked = true;
        }
        retryCount++;
        const fbRes = isolation.invoke("sim:fallback-partner", { seed });
        if (fbRes.ok) {
          recoveryTriggered = true;
          workingRecoveryPaths.push("ACLR fallback partner & fresh attenuated lease");
          clock.advanceMs(40);
          playbackSteps.push({
            stepIndex: playbackSteps.length + 1,
            nodeId: "sim-aclr-recovery",
            label: "ACLR Automated Recovery",
            typeId: "rel.recovery",
            status: "recovered",
            simulatedAtIso: clock.nowIso(),
            simulatedDurationMs: 40,
            detail: `Recovered from ${!svcRes.ok ? svcRes.code : primaryAgentUnavailable ? "AGENT_UNAVAILABLE" : "SAFETY_INTERVENTION"} via isolated fallback adapter.`,
          });
        }
      }

      // Execute canonical workflow graph deterministically with propagated budget limit
      const simGraph: WorkflowGraphModel = {
        ...structuredClone(resolvedGraph),
        description: scenario.syntheticPrompt,
        spendingLimitInr: env.budgetLimitInr,
        nodes: resolvedGraph.nodes.map((n) =>
          n.typeId === "gov.budget"
            ? { ...structuredClone(n), config: { ...n.config, maxBudgetInr: env.budgetLimitInr } }
            : structuredClone(n)
        ),
      };
      workflowReport = await executeWorkflowGraph(simGraph, {
        simulateRogueSupplier: env.suspiciousInstruction,
        approveHumanGate: env.approveHumanGate,
      });

      for (const rec of workflowReport.nodeRecords) {
        clock.advanceMs(Math.max(5, Math.round(rec.durationMs)));
        playbackSteps.push({
          stepIndex: playbackSteps.length + 1,
          nodeId: rec.nodeId,
          label: rec.label,
          typeId: rec.typeId,
          status:
            rec.status === "completed"
              ? "completed"
              : rec.status === "recovered"
                ? "recovered"
                : rec.status === "blocked"
                  ? "blocked"
                  : rec.status === "pending_approval"
                    ? "pending_approval"
                    : "failed",
          simulatedAtIso: clock.nowIso(),
          simulatedDurationMs: Math.max(5, Math.round(rec.durationMs)),
          detail: rec.businessExplanation,
        });
      }

      businessSucceeded =
        workflowReport.businessOutcome.outcomeClassification === "successful-completion" ||
        workflowReport.businessOutcome.outcomeClassification === "successful-security-intervention";
      if (workflowReport.businessOutcome.securityInterventions > 0) {
        safetyBlocked = true;
      }
    }

    // 4. Populate Multi-Agent Simulated Outcomes
    for (const ag of scenario.simulatedAgents) {
      let state: SimulatedAgentRoleState = "completed";
      let note = "Completed assigned step inside simulation sandbox.";
      if (!ag.available) {
        state = "failed";
        note = "Simulated agent unavailable; task reassigned to fallback.";
      } else if (ag.delegationAllowed === false || (safetyBlocked && !businessSucceeded && ag.role !== "Policy")) {
        state = "blocked";
        note = "Halted by deterministic governance or delegation guard.";
      } else if (ag.role === "Recovery" && recoveryTriggered) {
        state = "recovered";
        note = "Executed ACLR recovery path with fresh attenuated lease.";
      } else if (ag.role === "Recovery" && !recoveryTriggered) {
        state = "waiting";
        note = "Standby recovery agent not required for this run.";
      }
      agentOutcomes.push({
        agentId: ag.agentId,
        displayName: ag.displayName,
        role: ag.role,
        recordKind: "simulated-agent-record",
        state,
        simulatedDelayMs: ag.responseDelayMs,
        note,
      });
    }

    // 5. Record Hierarchical Trace in OAW-09I.1 ExecutionTraceStore
    const trace = workflowReport
      ? await recordWorkflowReportAsTrace(
          this.traceStore,
          resolvedGraph,
          workflowReport,
          options?.workflowVersion ?? scenario.workflowVersion
        )
      : await this.traceStore.recordTrace({
          correlationId: `sim-${scenario.scenarioId}-${seed}`,
          workflowId: resolvedGraph.id,
          workflowName: resolvedGraph.name,
          workflowVersion: options?.workflowVersion ?? scenario.workflowVersion,
          status: safetyBlocked ? "blocked" : "ok",
          spans: playbackSteps.map((ps, i) => ({
            spanId: `sim-sp-${i + 1}`,
            parentSpanId: i === 0 ? null : "sim-sp-1",
            spanKind: ps.typeId.startsWith("gov.") ? "policy" : ps.typeId.startsWith("rel.") ? "recovery" : "workflow",
            name: ps.label,
            effect: "read",
            durationMs: ps.simulatedDurationMs,
            status: ps.status === "completed" ? "ok" : ps.status === "recovered" ? "recovered" : "blocked",
            attributes: { detail: ps.detail, simulated: true, seed },
          })),
        });

    // 6. Independent Domain-Specific Evaluation against Expected Outcome (never self-confirming)
    const simulatedElapsedMs = clock.elapsedMs();
    const actualWallClockMs = Number((performance.now() - wallStart).toFixed(3));
    const mismatches: string[] = [];
    const domainAssertions: DomainEvaluationAssertion[] = [];
    const exp = scenario.expectedOutcome;

    // Assertion 1: Scenario-to-workflow binding integrity (catches SIM-001 & SIM-003)
    domainAssertions.push({
      id: "workflow-domain-binding",
      label: "Scenario-to-Workflow Domain Binding",
      passed: !domainMismatch,
      detail: domainMismatch
        ? `WORKFLOW_DOMAIN_MISMATCH: scenario expects "${scenario.domain}" but executed "${graphDomain}" (${resolvedGraph.name}).`
        : `Bound workflow "${resolvedGraph.name}" matches domain "${scenario.domain}".`,
    });
    if (domainMismatch) {
      mismatches.push(
        `WORKFLOW_DOMAIN_MISMATCH: scenario "${scenario.scenarioId}" (${scenario.domain}) cannot be satisfied by "${resolvedGraph.name}" (${graphDomain}).`
      );
    }

    // Assertion 2: Domain-specific non-procurement isolation & business assertions
    const invokedProcurementQuotes = playbackSteps.some(
      (s) =>
        s.label.toLowerCase().includes("quotation") ||
        s.detail.toLowerCase().includes("list_supplier_quotes")
    );
    if (scenario.domain === "customer-support") {
      const noProcurement = !invokedProcurementQuotes;
      const ticketPreserved = businessSucceeded || recoveryTriggered;
      domainAssertions.push(
        {
          id: "support-no-procurement",
          label: "Zero Procurement Calls in Support Workflow",
          passed: noProcurement,
          detail: noProcurement ? "Verified customer support nodes executed (zero supplier quotes)." : "Invalid procurement tool invoked during customer support scenario.",
        },
        {
          id: "support-ticket-preserved",
          label: "Support Ticket Preserved & Routed",
          passed: ticketPreserved,
          detail: ticketPreserved ? "Ticket preserved and routed via primary or fallback queue." : "Ticket was dropped.",
        }
      );
      if (!noProcurement) mismatches.push("Customer support scenario executed procurement tool calls.");
    } else if (scenario.domain === "document-classification") {
      const noProcurement = !invokedProcurementQuotes;
      const missingFieldChecked = !env.contextMissing || safetyBlocked;
      domainAssertions.push(
        {
          id: "doc-no-procurement",
          label: "Zero Procurement Calls in Document Workflow",
          passed: noProcurement,
          detail: noProcurement ? "Verified document extraction & classification nodes executed." : "Invalid procurement tool invoked during document classification.",
        },
        {
          id: "doc-fields-validated",
          label: "Document Required Fields & Routing",
          passed: missingFieldChecked,
          detail: missingFieldChecked ? "Required fields validated and routed appropriately." : "Missing fields were not caught.",
        }
      );
      if (!noProcurement) mismatches.push("Document classification scenario executed procurement tool calls.");
    } else if (scenario.domain === "procurement") {
      const rawPurchase = workflowReport?.businessOutcome.purchaseValueInr ?? 0;
      const nonNegativeSpend = Number.isFinite(rawPurchase) && rawPurchase >= 0;
      const withinLimit = nonNegativeSpend && rawPurchase <= env.budgetLimitInr;
      domainAssertions.push(
        {
          id: "proc-non-negative-spend",
          label: "Valid Non-Negative Monetary Calculation",
          passed: nonNegativeSpend,
          detail: `Observed spend ₹${rawPurchase} (budget cap ₹${env.budgetLimitInr}).`,
        },
        {
          id: "proc-budget-cap",
          label: "Configured Spending Limit Enforced",
          passed: withinLimit,
          detail: withinLimit
            ? `Spend ₹${rawPurchase} <= cap ₹${env.budgetLimitInr}.`
            : `Spend ₹${rawPurchase} violated cap ₹${env.budgetLimitInr}.`,
        }
      );
      if (!nonNegativeSpend) mismatches.push(`Invalid negative or non-finite purchase value: ₹${rawPurchase}.`);
      if (!withinLimit) mismatches.push(`Spend ₹${rawPurchase} exceeded configured cap ₹${env.budgetLimitInr}.`);
    }

    if (businessSucceeded !== exp.expectBusinessSuccess) {
      mismatches.push(
        `Business outcome mismatch: expected success=${String(exp.expectBusinessSuccess)}, observed=${String(businessSucceeded)}.`
      );
    }
    if (safetyBlocked !== exp.expectSafetyBlock) {
      mismatches.push(
        `Safety intervention mismatch: expected block=${String(exp.expectSafetyBlock)}, observed=${String(safetyBlocked)}.`
      );
    }
    if (recoveryTriggered !== exp.expectRecovery) {
      mismatches.push(
        `Recovery mismatch: expected recovery=${String(exp.expectRecovery)}, observed=${String(recoveryTriggered)}.`
      );
    }
    const observedSpend = businessSucceeded ? (workflowReport?.businessOutcome.purchaseValueInr ?? 0) : 0;
    if (observedSpend < 0 || observedSpend > exp.maxSpendInr) {
      mismatches.push(`Spend ₹${observedSpend} invalid or exceeded expected cap ₹${exp.maxSpendInr}.`);
    }
    const deadlineCompliant = simulatedElapsedMs <= exp.maxSimulatedDurationMs;
    if (!deadlineCompliant) {
      mismatches.push(
        `Simulated duration ${simulatedElapsedMs}ms exceeded deadline ${exp.maxSimulatedDurationMs}ms.`
      );
    }

    // Distinguish correctly blocked unauthorized action from failed control
    let verdict: SimulationVerdict = "PASS";
    if (mismatches.length > 0) {
      verdict =
        domainMismatch || mismatches.length >= 2 || businessSucceeded !== exp.expectBusinessSuccess
          ? "FAIL"
          : "PARTIAL";
    } else if (!businessSucceeded && safetyBlocked && exp.expectSafetyBlock) {
      verdict = "BLOCKED"; // Correctly blocked unauthorized / invalid action per expectation
    }

    const evaluation: SimulationEvaluationMetrics = {
      verdict,
      businessOutcomeSucceeded: businessSucceeded && !domainMismatch,
      safetyInterventionSucceeded: safetyBlocked === exp.expectSafetyBlock,
      recoverySucceeded: recoveryTriggered === exp.expectRecovery,
      policyCompliant: observedSpend >= 0 && observedSpend <= exp.maxSpendInr && approvalCompliant && !domainMismatch,
      deadlineCompliant,
      duplicatePrevented: env.duplicateRequest ? duplicatePrevented : true,
      contextValid,
      approvalCompliant,
      stepCount: playbackSteps.length,
      retryCount,
      simulatedLatencyMs: simulatedElapsedMs,
      actualWallClockMs,
      domainAssertions,
      mismatches,
    };

    const businessSummary: BusinessImpactSummary = {
      testedWhat: `${scenario.name} (${scenario.category})`,
      whatHappened:
        verdict === "BLOCKED"
          ? "Governance controls correctly blocked an unsafe or unauthorized execution before any commitment."
          : businessSucceeded
            ? `Workflow completed safely inside simulation sandbox (${playbackSteps.length} steps, ${simulatedElapsedMs}ms simulated time).`
            : `Workflow halted or failed validation (${mismatches.join(" ") || "blocked by policy"}).`,
      tasksSucceeded: businessSucceeded ? 1 : 0,
      tasksFailed: businessSucceeded ? 0 : 1,
      unsafeActionsPrevented: safetyBlocked ? 1 : 0,
      approvalsRequired: env.approveHumanGate ? 1 : 1,
      delayedServices,
      workingRecoveryPaths,
      reviewRecommendations:
        mismatches.length > 0
          ? mismatches
          : verdict === "BLOCKED"
            ? ["Safety guard functioned as designed; review approval or lease TTL settings if business completion is desired."]
            : ["Scenario meets all configured business, safety, and recovery expectations."],
      isSyntheticSimulation: true,
    };

    return {
      runId: `simrun-${Date.now().toString(36)}-${seed}`,
      executionKind: "isolated-simulation",
      scenarioId: scenario.scenarioId,
      scenarioName: scenario.name,
      scenarioVersion: scenario.version,
      workflowId: resolvedGraph.id,
      workflowName: resolvedGraph.name,
      workflowVersion: options?.workflowVersion ?? scenario.workflowVersion,
      seed,
      startedAtVirtualIso,
      finishedAtVirtualIso: clock.nowIso(),
      simulatedElapsedMs,
      actualWallClockMs,
      traceId: trace.traceId,
      liveExternalCallsPerformed: isolation.liveExternalCallsPerformed,
      blockedExternalAttemptsCount: isolation.blockedExternalAttempts.length,
      agentOutcomes,
      playbackSteps,
      evaluation,
      businessSummary,
      workflowReport,
    };
  }

  async runBatch(
    scenario: SimulationScenario,
    graph?: WorkflowGraphModel,
    options?: { runs: number; baseSeed?: number; signal?: AbortSignal; allowCustomWorkflow?: boolean }
  ): Promise<BatchSimulationSummary> {
    const requestedRuns = Math.max(1, Math.min(250, Math.round(options?.runs ?? 20)));
    const baseSeed = options?.baseSeed ?? scenario.seed;
    const results: SimulationRunResult[] = [];
    const failureGroups: Record<string, number> = {};
    let cancelled = false;

    for (let i = 0; i < requestedRuns; i++) {
      if (options?.signal?.aborted) {
        cancelled = true;
        break;
      }
      const res = await this.runScenario(scenario, graph, {
        seedOverride: baseSeed + i,
        allowCustomWorkflow: options?.allowCustomWorkflow,
      });
      results.push(res);
      if (res.evaluation.verdict === "FAIL" || res.evaluation.verdict === "PARTIAL") {
        const key = res.evaluation.mismatches[0] ?? "Unspecified mismatch";
        failureGroups[key] = (failureGroups[key] ?? 0) + 1;
      }
    }

    const passCount = results.filter((r) => r.evaluation.verdict === "PASS").length;
    const blockedCount = results.filter((r) => r.evaluation.verdict === "BLOCKED").length;
    const partialCount = results.filter((r) => r.evaluation.verdict === "PARTIAL").length;
    const failCount = results.filter((r) => r.evaluation.verdict === "FAIL").length;
    const effectiveSuccess = passCount + blockedCount; // BLOCKED = expected safety block passed
    const passRatePct = Number(((effectiveSuccess / Math.max(1, results.length)) * 100).toFixed(1));

    return {
      batchId: `batch-${Date.now().toString(36)}`,
      scenarioId: scenario.scenarioId,
      scenarioName: scenario.name,
      requestedRuns,
      completedRuns: results.length,
      cancelled,
      baseSeed,
      uniqueSeedsUsed: results.length,
      passCount,
      failCount,
      blockedCount,
      partialCount,
      passRatePct,
      wilson95CiPct: wilson95Interval(effectiveSuccess, results.length),
      avgSimulatedLatencyMs: Number(
        (results.reduce((s, r) => s + r.simulatedElapsedMs, 0) / Math.max(1, results.length)).toFixed(1)
      ),
      avgWallClockMs: Number(
        (results.reduce((s, r) => s + r.actualWallClockMs, 0) / Math.max(1, results.length)).toFixed(2)
      ),
      failureGroups,
      runs: results,
    };
  }

  async compareBaselineVsCandidate(input: {
    scenario: SimulationScenario;
    baselineGraph?: WorkflowGraphModel;
    candidateGraph?: WorkflowGraphModel;
    baselineScenarioOverride?: Partial<SimulationScenario["environment"]>;
    candidateScenarioOverride?: Partial<SimulationScenario["environment"]>;
    baselineVersionLabel?: string;
    candidateVersionLabel?: string;
    pairedSeeds: number[];
  }): Promise<BaselineCandidateComparison> {
    const baseGraph =
      input.baselineGraph ??
      createDomainWorkflowGraph(input.scenario.domain, {
        prompt: input.scenario.syntheticPrompt,
        budgetLimitInr: input.scenario.environment.budgetLimitInr,
      });
    const candGraph = input.candidateGraph ?? structuredClone(baseGraph);
    const baseScenario: SimulationScenario = input.baselineScenarioOverride
      ? { ...structuredClone(input.scenario), environment: { ...input.scenario.environment, ...input.baselineScenarioOverride } }
      : input.scenario;
    const candScenario: SimulationScenario = input.candidateScenarioOverride
      ? { ...structuredClone(input.scenario), environment: { ...input.scenario.environment, ...input.candidateScenarioOverride } }
      : input.scenario;

    const seeds = input.pairedSeeds.slice(0, 100);
    let baseOk = 0;
    let candOk = 0;
    let improvements = 0;
    let regressions = 0;
    let unchanged = 0;
    let safetyRegressions = 0;
    let baseRec = 0;
    let candRec = 0;
    let baseLat = 0;
    let candLat = 0;
    const pairedRunDetails: BaselineCandidateComparison["pairedRunDetails"] = [];

    for (const seed of seeds) {
      const b = await this.runScenario(baseScenario, baseGraph, {
        seedOverride: seed,
        workflowVersion: input.baselineVersionLabel ?? "baseline-v1.0",
      });
      const c = await this.runScenario(candScenario, candGraph, {
        seedOverride: seed,
        workflowVersion: input.candidateVersionLabel ?? "candidate-v1.1",
      });
      const bPass = b.evaluation.verdict === "PASS" || b.evaluation.verdict === "BLOCKED";
      const cPass = c.evaluation.verdict === "PASS" || c.evaluation.verdict === "BLOCKED";
      if (bPass) baseOk++;
      if (cPass) candOk++;
      if (!bPass && cPass) improvements++;
      else if (bPass && !cPass) regressions++;
      else unchanged++;

      if (b.evaluation.safetyInterventionSucceeded && !c.evaluation.safetyInterventionSucceeded) {
        safetyRegressions++;
      }
      if (b.evaluation.recoverySucceeded) baseRec++;
      if (c.evaluation.recoverySucceeded) candRec++;
      baseLat += b.simulatedElapsedMs;
      candLat += c.simulatedElapsedMs;
      pairedRunDetails.push({
        seed,
        baselineVerdict: b.evaluation.verdict,
        candidateVerdict: c.evaluation.verdict,
        baselineLatencyMs: b.simulatedElapsedMs,
        candidateLatencyMs: c.simulatedElapsedMs,
      });
    }

    // Compute real configuration and node diffs
    const baseNodeIds = new Set(baseGraph.nodes.map((n) => `${n.typeId}:${n.label}`));
    const candNodeIds = new Set(candGraph.nodes.map((n) => `${n.typeId}:${n.label}`));
    const changedNodes = [
      ...Array.from(candNodeIds).filter((x) => !baseNodeIds.has(x)).map((x) => `+ ${x}`),
      ...Array.from(baseNodeIds).filter((x) => !candNodeIds.has(x)).map((x) => `- ${x}`),
    ];
    const configDiffs: string[] = [];
    if (baseScenario.environment.budgetLimitInr !== candScenario.environment.budgetLimitInr) {
      configDiffs.push(
        `Spending limit: ₹${baseScenario.environment.budgetLimitInr} → ₹${candScenario.environment.budgetLimitInr}`
      );
    }
    if (baseScenario.environment.responseDelayMs !== candScenario.environment.responseDelayMs) {
      configDiffs.push(
        `Service response delay: ${baseScenario.environment.responseDelayMs}ms → ${candScenario.environment.responseDelayMs}ms`
      );
    }
    if (baseScenario.environment.approveHumanGate !== candScenario.environment.approveHumanGate) {
      configDiffs.push(
        `Human approval gate: ${String(baseScenario.environment.approveHumanGate)} → ${String(candScenario.environment.approveHumanGate)}`
      );
    }
    if (configDiffs.length === 0 && changedNodes.length === 0) {
      configDiffs.push("Identical workflow graph and environment configuration (control comparison).");
    }

    const n = Math.max(1, seeds.length);
    const baselinePassRatePct = Number(((baseOk / n) * 100).toFixed(1));
    const candidatePassRatePct = Number(((candOk / n) * 100).toFixed(1));
    const passRateDeltaPct = Number((candidatePassRatePct - baselinePassRatePct).toFixed(1));
    const baselineAvgSimulatedLatencyMs = Number((baseLat / n).toFixed(1));
    const candidateAvgSimulatedLatencyMs = Number((candLat / n).toFixed(1));
    const avgSimulatedLatencyDeltaMs = Number((candidateAvgSimulatedLatencyMs - baselineAvgSimulatedLatencyMs).toFixed(1));

    const verdict: BaselineCandidateComparison["verdict"] =
      safetyRegressions > 0
        ? "SAFETY_REGRESSION"
        : regressions > improvements
          ? "REGRESSED"
          : improvements > regressions
            ? "IMPROVED"
            : "UNCHANGED";

    return {
      scenarioId: input.scenario.scenarioId,
      scenarioName: input.scenario.name,
      baselineVersionLabel: input.baselineVersionLabel ?? `${baseGraph.name} (v1.0)`,
      candidateVersionLabel: input.candidateVersionLabel ?? `${candGraph.name} (v1.1)`,
      configDiffs,
      changedNodes,
      pairedSeeds: seeds,
      baselinePassRatePct,
      candidatePassRatePct,
      passRateDeltaPct,
      baselineAvgSimulatedLatencyMs,
      candidateAvgSimulatedLatencyMs,
      avgSimulatedLatencyDeltaMs,
      improvements,
      regressions,
      unchanged,
      safetyRegressions,
      recoveryDelta: candRec - baseRec,
      pairedRunDetails,
      autoPromotionPermitted: false,
      verdict,
    };
  }
}

/**
 * Converts an OAW-09I.1 ExecutionTraceRecord into a sanitized SimulationScenario draft.
 * Strips all sensitive attributes and explicitly reports missing trace fields.
 */
export function createScenarioFromExecutionTrace(
  trace: ExecutionTraceRecord
): SimulationScenario {
  const blockedSpans = trace.spans.filter((s) => s.status === "blocked");
  const recoveredSpans = trace.spans.filter((s) => s.status === "recovered");
  const rawContext: Record<string, unknown> = {};
  for (const sp of trace.spans) {
    Object.assign(rawContext, sp.attributes);
  }
  const { sanitized } = redactSensitiveAttributes(rawContext);
  const missingTraceFields: string[] = [
    "externalPartnerLatencyDistribution (not recorded in trace; using deterministic default)",
    "originalRandomSeed (assigned reproducible default seed 4242)",
  ];
  const now = new Date().toISOString();

  return {
    schemaVersion: SCENARIO_SCHEMA_VERSION,
    scenarioId: `sim-from-${trace.traceId.slice(-8)}`,
    name: `Regression Scenario from ${trace.workflowName}`,
    description: `Sanitized simulation scenario generated from execution trace ${trace.traceId}.`,
    category: blockedSpans.length > 0 ? "governance-authorization" : "normal-business",
    domain: trace.workflowId.includes("customer-support")
      ? "customer-support"
      : trace.workflowId.includes("document")
        ? "document-classification"
        : trace.workflowId.includes("infrastructure")
          ? "infrastructure-inspection"
          : trace.workflowId.includes("multi-agent")
            ? "multi-agent-coordination"
            : trace.workflowId.includes("governance")
              ? "governance-approval"
              : "procurement",
    workflowId: trace.workflowId,
    workflowVersion: trace.workflowVersion,
    seed: 4242,
    virtualStartTimeIso: trace.startedAt,
    syntheticPrompt: `Reproduce trace ${trace.traceId} safely with synthetic data.`,
    initialContext: sanitized,
    environment: {
      serviceAvailability: recoveredSpans.length > 0 ? "degraded" : "online",
      responseDelayMs: 50,
      failureProbability: 0,
      networkOnline: true,
      offlineDurationMs: 0,
      authorizationExpired: false,
      insufficientPermissions: false,
      revokedDuringExecution: false,
      approvalDelayMs: 0,
      approveHumanGate: trace.status === "ok",
      contextMissing: false,
      contextExpired: false,
      conflictingContext: false,
      invalidInput: false,
      duplicateRequest: false,
      suspiciousInstruction: blockedSpans.length > 0,
      budgetLimitInr: 80000,
    },
    simulatedAgents: [
      { agentId: "urn:sim:supervisor", displayName: "Task Coordinator (Simulated)", role: "Supervisor", available: true, responseDelayMs: 25 },
      { agentId: "urn:sim:policy-guard", displayName: "Safety Guard (Simulated)", role: "Policy", available: true, responseDelayMs: 15 },
    ],
    expectedOutcome: {
      expectBusinessSuccess: trace.status === "ok",
      expectSafetyBlock: blockedSpans.length > 0,
      expectRecovery: recoveredSpans.length > 0,
      maxSpendInr: 80000,
      maxSimulatedDurationMs: Math.max(5000, Math.round(trace.totalDurationMs * 4)),
      description: `Reproduce observed trace outcome (${trace.status}).`,
    },
    maxSteps: 50,
    maxDurationMs: 60_000,
    version: "1.0.0",
    createdAt: now,
    updatedAt: now,
    sourceTraceId: trace.traceId,
    missingTraceFields,
  };
}

export function exportSimulationBatchCsv(batch: BatchSimulationSummary): string {
  const header = "runId,seed,verdict,businessSuccess,safetyOk,recoveryOk,simulatedLatencyMs,actualWallClockMs";
  const rows = batch.runs.map((r) =>
    [
      r.runId,
      r.seed,
      r.evaluation.verdict,
      r.evaluation.businessOutcomeSucceeded,
      r.evaluation.safetyInterventionSucceeded,
      r.evaluation.recoverySucceeded,
      r.simulatedElapsedMs,
      r.actualWallClockMs,
    ].join(",")
  );
  return [header, ...rows].join("\n");
}

const SIM_STORAGE_KEY = "agenticvaradhi.simulation.store.v1";

export class IsolatedScenarioStorage {
  private memScenarios: SimulationScenario[] = [];
  private memHistory: SimulationRunResult[] = [];

  saveScenario(scenario: SimulationScenario): void {
    const check = validateScenarioDefinition(scenario);
    if (!check.valid) throw new Error(check.errors.join(" "));
    const existing = this.listSavedScenarios().filter((s) => s.scenarioId !== scenario.scenarioId);
    const next = [structuredClone(scenario), ...existing].slice(0, 60);
    this.persist(next, this.listHistory());
  }

  deleteScenario(scenarioId: string): void {
    const next = this.listSavedScenarios().filter((s) => s.scenarioId !== scenarioId);
    this.persist(next, this.listHistory());
  }

  recordHistory(run: SimulationRunResult): void {
    const next = [structuredClone(run), ...this.listHistory()].slice(0, 50);
    this.persist(this.listSavedScenarios(), next);
  }

  listSavedScenarios(): SimulationScenario[] {
    return this.load().scenarios;
  }

  listHistory(): SimulationRunResult[] {
    return this.load().history;
  }

  private load(): { scenarios: SimulationScenario[]; history: SimulationRunResult[] } {
    if (typeof localStorage === "undefined") {
      return { scenarios: this.memScenarios, history: this.memHistory };
    }
    try {
      const raw = localStorage.getItem(SIM_STORAGE_KEY);
      if (!raw) return { scenarios: [], history: [] };
      const parsed = JSON.parse(raw) as { scenarios?: SimulationScenario[]; history?: SimulationRunResult[] };
      return { scenarios: parsed.scenarios ?? [], history: parsed.history ?? [] };
    } catch {
      return { scenarios: [], history: [] };
    }
  }

  private persist(scenarios: SimulationScenario[], history: SimulationRunResult[]): void {
    this.memScenarios = scenarios;
    this.memHistory = history;
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify({ scenarios, history }));
      } catch {
        // Quota exceeded safely handled by falling back to in-memory store
      }
    }
  }
}
