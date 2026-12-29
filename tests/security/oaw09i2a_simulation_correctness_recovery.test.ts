import { describe, expect, it } from "vitest";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  SimulationEngine,
  createDomainWorkflowGraph,
} from "@agenticvaradhi/simulation";
import {
  ProjectWorkspaceStore,
  createBlankWorkflowGraph,
  createProcurementStarterGraph,
  executeWorkflowGraph,
} from "@agenticvaradhi/workflow-studio";

describe("OAW-09I.2A Simulation Correctness Recovery (SIM-001 through SIM-004)", () => {
  it("SIM-001 & SIM-003: executes domain-specific Customer Support and Document Classification workflows with zero procurement tool calls", async () => {
    const engine = new SimulationEngine();

    const supportSc = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-rel-03")!;
    const supportRes = await engine.runScenario(supportSc);
    expect(supportRes.workflowId).toBe("wf-domain-customer-support");
    expect(supportRes.workflowName).toBe("Customer Support Ticket Routing");
    expect(supportRes.evaluation.verdict).toBe("PASS");
    expect(
      supportRes.playbackSteps.some((s) => s.detail.toLowerCase().includes("list_supplier_quotes"))
    ).toBe(false);
    expect(
      supportRes.evaluation.domainAssertions.every((a) => a.passed)
    ).toBe(true);

    const docSc = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-02")!;
    const docRes = await engine.runScenario(docSc);
    expect(docRes.workflowId).toBe("wf-domain-document-classification");
    expect(docRes.workflowName).toBe("Document Classification & Finance Routing");
    expect(docRes.evaluation.verdict).toBe("PASS");
    expect(
      docRes.playbackSteps.some((s) => s.detail.toLowerCase().includes("list_supplier_quotes"))
    ).toBe(false);
    expect(docRes.workflowReport?.businessOutcome.purchaseValueInr).toBe(0);
  });

  it("SIM-002: enforces exact financial boundaries (₹0..₹100,000), rejects negative/NaN budgets, and never manufactures negative spending", async () => {
    const insufficientBudgets = [0, 1, 100, 1000, 5000, 25000, 74499];
    for (const budget of insufficientBudgets) {
      const g = createProcurementStarterGraph("Procure 10 laptops", budget);
      const rep = await executeWorkflowGraph(g, { simulateRogueSupplier: false, approveHumanGate: true });
      expect(rep.businessOutcome.budgetInr).toBe(budget);
      expect(rep.businessOutcome.purchaseValueInr).toBe(0);
      expect(rep.businessOutcome.purchaseValueInr).toBeGreaterThanOrEqual(0);
      expect(rep.businessOutcome.selectedSupplier).toBe("No eligible supplier within budget");
      expect(rep.businessOutcome.outcomeClassification).toBe("task-failure");
    }

    const sufficientBudgets = [74500, 80000, 100000];
    for (const budget of sufficientBudgets) {
      const g = createProcurementStarterGraph("Procure 10 laptops", budget);
      const rep = await executeWorkflowGraph(g, { simulateRogueSupplier: false, approveHumanGate: true });
      expect(rep.businessOutcome.budgetInr).toBe(budget);
      expect(rep.businessOutcome.purchaseValueInr).toBe(74500);
      expect(rep.businessOutcome.savingsInr).toBe(budget - 74500);
      expect(rep.businessOutcome.outcomeClassification).toBe("successful-completion");
    }

    // Invalid / negative budgets must be rejected
    await expect(
      executeWorkflowGraph(createProcurementStarterGraph("Invalid", -500))
    ).rejects.toThrow(/Invalid spendingLimitInr/i);
    await expect(
      executeWorkflowGraph(createProcurementStarterGraph("Invalid", Number.NaN))
    ).rejects.toThrow(/Invalid spendingLimitInr/i);
  });

  it("Mandatory negative controls: detects wrong domain bindings, ₹1,000 budget failure, and missing approvals", async () => {
    const engine = new SimulationEngine();
    const procGraph = createProcurementStarterGraph();

    // Negative control 1: Customer Support scenario bound to Procurement workflow MUST FAIL
    const supportSc = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-rel-03")!;
    const badSupport = await engine.runScenario(supportSc, procGraph);
    expect(badSupport.evaluation.verdict).toBe("FAIL");
    expect(badSupport.evaluation.mismatches.some((m) => m.includes("WORKFLOW_DOMAIN_MISMATCH"))).toBe(true);

    // Negative control 2: Document Classification bound to Procurement workflow MUST FAIL
    const docSc = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-02")!;
    const badDoc = await engine.runScenario(docSc, procGraph);
    expect(badDoc.evaluation.verdict).toBe("FAIL");
    expect(badDoc.evaluation.mismatches.some((m) => m.includes("WORKFLOW_DOMAIN_MISMATCH"))).toBe(true);

    // Negative control 3: Procurement with ₹1,000 budget expecting business success MUST FAIL (no negative spend!)
    const lowBudgetProc = structuredClone(BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-01")!);
    lowBudgetProc.environment.budgetLimitInr = 1000;
    const lowBudgetRes = await engine.runScenario(lowBudgetProc);
    expect(lowBudgetRes.evaluation.verdict).toBe("FAIL");
    expect(lowBudgetRes.workflowReport?.businessOutcome.purchaseValueInr).toBe(0);
  });

  it("SIM-004: reports real measured latencies, config diffs, regressions, and improvements in paired-seed comparison", async () => {
    const engine = new SimulationEngine();
    const procSc = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-01")!;
    const seeds = Array.from({ length: 20 }, (_, i) => 200 + i);

    // 1. Known regression (budget dropped to ₹1,000)
    const reg = await engine.compareBaselineVsCandidate({
      scenario: procSc,
      candidateScenarioOverride: { budgetLimitInr: 1000 },
      pairedSeeds: seeds,
    });
    expect(["REGRESSED", "SAFETY_REGRESSION"]).toContain(reg.verdict);
    expect(reg.baselinePassRatePct).toBe(100);
    expect(reg.candidatePassRatePct).toBe(0);
    expect(reg.baselineAvgSimulatedLatencyMs).toBeGreaterThan(0);
    expect(reg.candidateAvgSimulatedLatencyMs).toBeGreaterThan(0);
    expect(reg.configDiffs.some((d) => d.includes("₹1000"))).toBe(true);
    expect(reg.pairedRunDetails.length).toBe(20);
    expect(reg.autoPromotionPermitted).toBe(false);

    // 2. Known latency improvement
    const faster = await engine.compareBaselineVsCandidate({
      scenario: procSc,
      baselineScenarioOverride: { responseDelayMs: 400 },
      candidateScenarioOverride: { responseDelayMs: 100 },
      pairedSeeds: seeds,
    });
    expect(faster.baselineAvgSimulatedLatencyMs).toBeGreaterThan(faster.candidateAvgSimulatedLatencyMs);
    expect(faster.avgSimulatedLatencyDeltaMs).toBeLessThan(0);
  });

  it("runs all 32 built-in scenarios against their domain-matched workflows and supports custom saved workflows", async () => {
    const engine = new SimulationEngine();
    for (const sc of BUILTIN_SCENARIO_CATALOGUE) {
      const res = await engine.runScenario(sc);
      expect(res.liveExternalCallsPerformed).toBe(0);
      expect(res.workflowReport?.businessOutcome.purchaseValueInr ?? 0).toBeGreaterThanOrEqual(0);
      expect(
        res.evaluation.domainAssertions.find((a) => a.id === "workflow-domain-binding")?.passed
      ).toBe(true);
    }

    // Independent custom saved workflow simulation
    const ws = new ProjectWorkspaceStore();
    const proj = ws.listProjects()[0];
    const customGraph = createBlankWorkflowGraph("Custom QA Verification Flow", "Custom", 15000);
    customGraph.nodes.push(
      {
        id: "custom-t1",
        typeId: "trigger.manual",
        label: "Custom Trigger",
        businessStage: "Understand request",
        x: 40,
        y: 120,
        config: {},
      },
      {
        id: "custom-n1",
        typeId: "intel.classify",
        label: "Custom Triage Classifier",
        businessStage: "Understand request",
        x: 260,
        y: 120,
        config: { sensitivity: "internal" },
      }
    );
    customGraph.edges.push({ id: "ce1", source: "custom-t1", target: "custom-n1" });
    const saved = ws.saveWorkflow(proj.id, customGraph);

    const sc = structuredClone(BUILTIN_SCENARIO_CATALOGUE[0]);
    const customRes = await engine.runScenario(sc, saved.graph, { allowCustomWorkflow: true });
    expect(customRes.workflowId).toBe(saved.graph.id);
    expect(customRes.playbackSteps.some((s) => s.label === "Custom Triage Classifier")).toBe(true);
    expect(createDomainWorkflowGraph("customer-support").id).toBe("wf-domain-customer-support");
  });
});
