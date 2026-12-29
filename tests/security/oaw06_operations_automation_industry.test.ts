import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_AUTOMATION_RULES,
  IntelligentAutomationBuilder,
  PolicyAutomationEngine,
} from "@agenticvaradhi/automation";
import { NotificationCenter } from "@agenticvaradhi/notifications";
import {
  AgentHealthMonitor,
  ProactiveRiskIntelligenceEngine,
  IncidentResponseEngine,
  IntelligentAgentSelector,
  ResourceGovernanceEngine,
  ExplainableDecisionRegistry,
  BusinessImpactAnalyzer,
  AiSupervisorAgent,
  rupeesToPaise,
} from "@agenticvaradhi/sdk";

describe("OAW-06 Intelligent Automation Studio & 35 Executable Rules", () => {
  it("contains >=35 distinct executable automation rules and supports natural-language proposal + human approval", () => {
    expect(DEFAULT_AUTOMATION_RULES.length).toBeGreaterThanOrEqual(35);
    const ids = new Set(DEFAULT_AUTOMATION_RULES.map((r) => r.id));
    expect(ids.size).toBe(DEFAULT_AUTOMATION_RULES.length);

    const engine = new PolicyAutomationEngine();
    const res1 = engine.evaluateEvent({
      eventId: "ev-oaw06-1",
      correlationId: "corr-1",
      type: "free-quota-exhausted",
      agentId: "urn:orchesvyn:supervisor",
      detail: "OpenRouter free quota exhausted",
    });
    expect(res1[0]?.action).toBe("preserve-checkpoint-and-notify");
    expect(res1[0]?.outcome).toBe("EXECUTED");

    const builder = new IntelligentAutomationBuilder();
    const proposed = builder.proposeFromNaturalLanguage("When workflow deadline risk spikes, reassign task");
    expect(proposed.schemaVersion).toBe("orchesvyn.automation/v1");
    expect(proposed.approvalStatus).toBe("proposed");

    const approvedRule = builder.approveDefinition(proposed, "ops-lead@orchesvyn.local");
    expect(proposed.approvalStatus).toBe("approved");
    engine.addRule(approvedRule);
    expect(engine.listRules().length).toBe(DEFAULT_AUTOMATION_RULES.length + 1);
  });
});

describe("OAW-06 Notifications (33 Categories), Health Monitor, Proactive Risk & Incident Lifecycle", () => {
  it("supports escalation, assignment, deduplication, and OAW-06 notification categories", () => {
    const nc = new NotificationCenter(60_000);
    const first = nc.emit({
      correlationId: "corr-n1",
      dedupeKey: "quota-openrouter",
      severity: "high",
      category: "provider-quota-exhaustion",
      title: "Free quota exhausted",
      message: "Preserved checkpoint wf-101.",
    });
    expect(first.emitted).toBe(true);
    const dup = nc.emit({
      correlationId: "corr-n2",
      dedupeKey: "quota-openrouter",
      severity: "high",
      category: "provider-quota-exhaustion",
      title: "Free quota exhausted",
      message: "Duplicate.",
    });
    expect(dup.emitted).toBe(false);

    const assigned = nc.assign(first.notification!.id, "sre-oncall");
    expect(assigned?.assignedTo).toBe("sre-oncall");
    const escalated = nc.escalate(first.notification!.id);
    expect(escalated?.severity).toBe("critical");
    expect(escalated?.escalated).toBe(true);
  });

  it("tracks agent health transitions and distinguishes locally-controlled vs monitored-external agents", () => {
    const mon = new AgentHealthMonitor({ latencyDegradedMs: 1000, maxFailureRate: 0.35 });
    mon.registerAgent({
      agentId: "urn:ext:supplier-1",
      displayName: "External Supplier",
      controlScope: "monitored-external",
      origin: "http://127.0.0.1:4175",
      state: "active",
      lastInteractionAt: new Date().toISOString(),
      avgLatencyMs: 200,
      riskScore: 15,
      capabilities: ["attestlease:procurement:operations"],
    });
    const ok = mon.recordInteraction("urn:ext:supplier-1", { ok: true, latencyMs: 250 });
    expect(ok.state).toBe("active");
    const degraded = mon.recordInteraction("urn:ext:supplier-1", { ok: false, latencyMs: 2600 });
    expect(degraded.state).toBe("degraded");
    const unavail = mon.recordInteraction("urn:ext:supplier-1", { ok: false, latencyMs: 3000 });
    expect(unavail.state).toBe("unavailable");
  });

  it("computes EWMA/MAD statistical anomaly scores and grounded risk explanations", async () => {
    const risk = new ProactiveRiskIntelligenceEngine();
    const normal = risk.evaluateSignal("latency_ms", [200, 210, 205, 198, 212], 208);
    expect(normal.method).toBe("statistical-anomaly-detection");
    expect(normal.anomalous).toBe(false);

    const spike = risk.evaluateSignal("latency_ms", [200, 210, 205, 198, 212], 3800);
    expect(spike.anomalous).toBe(true);
    expect(spike.severity).toBe("critical");

    const exp = await risk.generateGroundedExplanation({
      incidentId: "inc-01",
      observedEvidence: ["Rogue Deals prompt-injection detected", "Attempted ₹250,000 bypass"],
      affectedAgents: ["urn:attestlease:supplier:rogue"],
      affectedWorkflows: ["wf-laptops-10"],
      businessImpact: "Zero unauthorized funds spent.",
      recommendedContainment: "Quarantine agent and revoke lease.",
      recommendedRecovery: "Reassign to Alpha Systems with fresh lease.",
    });
    expect(exp.mode).toBe("deterministic-grounded");
    expect(exp.narrative).toContain("inc-01");
  });

  it("enforces 8-stage incident lifecycle and blocks unapproved restoration of compromised identities", () => {
    const ir = new IncidentResponseEngine();
    ir.openIncident({
      incidentId: "inc-comp-1",
      affectedAgentId: "urn:rogue",
      workflowId: "wf-1",
      severity: "critical",
      compromisedIdentity: true,
      cause: "Prompt injection + replay attempt",
    });
    ir.advanceStage("inc-comp-1", "Validate", "validator", "Confirmed");
    ir.advanceStage("inc-comp-1", "Classify", "risk-agent", "Critical");
    ir.advanceStage("inc-comp-1", "Contain", "authority", "Quarantined");
    ir.advanceStage("inc-comp-1", "Notify", "notif-agent", "Alerted SOC");

    // Must reject restoration without human approval or self-approval
    expect(() => ir.advanceStage("inc-comp-1", "Recover", "urn:rogue", "Self restore")).toThrow(/RESTORATION_APPROVAL_REQUIRED/);
    expect(() =>
      ir.advanceStage("inc-comp-1", "Recover", "urn:rogue", "Self restore", { approverId: "urn:rogue" })
    ).toThrow(/RESTORATION_APPROVAL_REQUIRED/);

    // Authorized human approval allows Recover -> Verify -> Close
    ir.advanceStage("inc-comp-1", "Recover", "recovery-agent", "Reassigned", { approverId: "sec-officer@orchesvyn.local" });
    ir.advanceStage("inc-comp-1", "Verify", "verifier", "State verified");
    const closed = ir.advanceStage("inc-comp-1", "Close", "sec-officer@orchesvyn.local", "Closed");
    expect(closed.currentStage).toBe("Close");
    expect(closed.transitions.length).toBe(8);
  });
});

describe("OAW-06 Agent Selection, Zero-Cost Governance, Industry Workflows & Origin C SDK Site", () => {
  it("enforces hard constraints before ranking, blocks paid models in zero-cost mode, and computes real business impact", () => {
    const sel = new IntelligentAgentSelector();
    const res = sel.selectBest(
      [
        { agentId: "a-rogue", displayName: "Rogue", trusted: false, state: "quarantined", capabilities: ["cap1"], successRate: 0.99, avgLatencyMs: 50, estimatedCostPaise: 1000, estimatedDurationSec: 30, riskScore: 95 },
        { agentId: "a-safe", displayName: "Safe", trusted: true, state: "active", capabilities: ["cap1"], successRate: 0.96, avgLatencyMs: 180, estimatedCostPaise: rupeesToPaise(74500), estimatedDurationSec: 120, riskScore: 18 },
      ],
      { requiredCapability: "cap1", maxBudgetPaise: rupeesToPaise(80000), maxDeadlineSec: 600 }
    );
    expect(res.selected?.agentId).toBe("a-safe");
    expect(res.rejectedReasons["a-rogue"]).toBe("untrusted");

    const gov = new ResourceGovernanceEngine({ maxModelRequests: 2, maxTotalTokens: 1000, maxConcurrentTasks: 2, maxRetriesPerTask: 1, zeroCostMode: true });
    expect(gov.validateModelRequest("openai/gpt-4o", 200).allowed).toBe(false);
    expect(gov.validateModelRequest("particle-ai/particle-1:free", 200).allowed).toBe(true);
    gov.recordModelUsage(200, 0);
    gov.preserveCheckpointOnQuotaExhaustion("wf-q1", "429 free quota");
    expect(gov.getUsageSummary().providerReportedActualCostUsd).toBe(0);
    expect(gov.getUsageSummary().preservedCheckpoints.length).toBe(1);

    const decReg = new ExplainableDecisionRegistry();
    decReg.record({
      decisionId: "dec-1",
      timestamp: new Date().toISOString(),
      userObjective: "Procure 10 laptops",
      selectedAgent: "a-safe",
      alternativeCandidates: ["a-beta"],
      modelRecommendation: "Alpha Systems",
      statisticalAssessment: "MAD=0.4 (normal)",
      deterministicPolicyDecision: "ALLOW_WITH_APPROVAL",
      humanApproval: "finance-controller",
      executionOutcome: "COMMITTED_SYNTHETIC",
      evidenceDigest: "sha256:abc",
    });
    expect(decReg.list().length).toBe(1);

    const metrics = new BusinessImpactAnalyzer().computeFromEvidence([
      { completed: true, preventedUnauthorized: 2, preventedDuplicates: 1, recoveryAttempted: true, recoverySucceeded: true, humanInterventions: 1, spentPaise: rupeesToPaise(74500), budgetPaise: rupeesToPaise(80000), latencyMs: 3.2 },
    ]);
    expect(metrics.usefulTaskCompletionRate).toBe(100);
    expect(metrics.preventedUnauthorizedOps).toBe(2);
  });

  it("executes functional IT Operations & Healthcare Administration workflows and validates Origin C partner manifest", async () => {
    const sup = new AiSupervisorAgent();
    const itops = await sup.runItOperationsIncidentWorkflow();
    expect(itops.steps.length).toBe(6);
    expect(itops.humanApprovalRequired).toBe(true);
    expect(itops.receiptDigestSha256).toMatch(/^[0-9a-f]{64}$/);

    const hc = await sup.runHealthcareAdminWorkflow();
    expect(hc.steps.length).toBe(5);
    expect(hc.phiExportBlocked).toBe(true);
    expect(hc.dataMinimizationEnforced).toBe(true);

    const manifestPath = path.resolve(import.meta.dirname, "../../apps/partner-demo/public/agent-manifest.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    expect(manifest.networks[0].name).toBe("orchesvyn_partner_demo");
    expect(manifest.llm_router.base_url).toBe("https://openrouter.ai/api/v1");
  });
});
