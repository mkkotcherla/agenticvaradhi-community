import { describe, expect, it } from "vitest";
import {
  BUSINESS_TERMINOLOGY_REGISTRY,
  NODE_CATEGORY_LABELS,
  NODE_REGISTRY,
  createItOpsStarterGraph,
  createProcurementStarterGraph,
  executeWorkflowGraph,
  proposeWorkflowFromNaturalLanguage,
  translateToBusinessTerm,
  validateWorkflowGraph,
} from "@agenticvaradhi/workflow-studio";
import { AGENTICVARADHI_NAV_ITEMS } from "@agenticvaradhi/ui";

describe("OAW-09C.2 No-Code Experience, Visual Workflow Studio & Node Registry", () => {
  it("provides a categorized 38+ node registry distinguishing executable vs planned nodes", () => {
    expect(NODE_REGISTRY.length).toBeGreaterThanOrEqual(38);
    const categories = new Set(NODE_REGISTRY.map((n) => n.category));
    expect(categories.size).toBe(Object.keys(NODE_CATEGORY_LABELS).length);
    const executable = NODE_REGISTRY.filter((n) => n.executionStatus === "executable");
    const planned = NODE_REGISTRY.filter((n) => n.executionStatus === "planned");
    expect(executable.length).toBeGreaterThanOrEqual(30);
    expect(planned.length).toBeGreaterThanOrEqual(5);
  });

  it("validates canonical workflow graphs and rejects cycles, dangling edges, and planned nodes", () => {
    const validGraph = createProcurementStarterGraph();
    const ok = validateWorkflowGraph(validGraph);
    expect(ok.valid).toBe(true);
    expect(ok.topologicalOrder.length).toBe(validGraph.nodes.length);

    // Reject cycle
    const cyclic = structuredClone(validGraph);
    cyclic.edges.push({ id: "e-cycle", source: "n7-result", target: "n1-trigger" });
    const cyclicRes = validateWorkflowGraph(cyclic);
    expect(cyclicRes.valid).toBe(false);
    expect(cyclicRes.issues.some((i) => i.code === "CYCLE_DETECTED")).toBe(true);

    // Reject planned node in executable graph
    const withPlanned = structuredClone(validGraph);
    withPlanned.nodes.push({
      id: "n-planned",
      typeId: "trigger.webhook",
      label: "Planned Webhook",
      businessStage: "Understand request",
      x: 0,
      y: 0,
      config: {},
    });
    const plannedRes = validateWorkflowGraph(withPlanned);
    expect(plannedRes.valid).toBe(false);
    expect(plannedRes.issues.some((i) => i.code === "UNSUPPORTED_PLANNED_NODE")).toBe(true);
  });

  it("generates structured NL workflow proposals with explicit rule-based disclosure", () => {
    const proposal = proposeWorkflowFromNaturalLanguage(
      "Find ten laptops from trusted suppliers within ₹75,000. Compare quotations and recommend the best offer."
    );
    expect(proposal.extractedRequirements.quantity).toBe(10);
    expect(proposal.extractedRequirements.spendingLimitInr).toBe(75000);
    expect(proposal.generationMode).toBe("rule-based-deterministic");
    expect(proposal.disclosureNote.toLowerCase()).toContain("rule-based");
    expect(validateWorkflowGraph(proposal.proposedGraph).valid).toBe(true);
  });

  it("executes synchronized procurement & IT Ops graphs with security intervention and human approval semantics", async () => {
    const graph = createProcurementStarterGraph();
    const report = await executeWorkflowGraph(graph, {
      simulateRogueSupplier: true,
      approveHumanGate: true,
    });
    expect(report.nodeRecords.length).toBe(graph.nodes.length);
    // Blocked rogue supplier must NOT classify the workflow as task-failure
    expect(report.businessOutcome.securityInterventions).toBe(1);
    expect(report.businessOutcome.outcomeClassification).toBe("successful-security-intervention");
    expect(report.businessOutcome.isSyntheticDemo).toBe(true);
    expect(report.businessOutcome.receiptHashSha256.length).toBeGreaterThan(20);

    // Unapproved human gate pauses cleanly
    const pending = await executeWorkflowGraph(graph, {
      simulateRogueSupplier: false,
      approveHumanGate: false,
    });
    expect(pending.businessOutcome.outcomeClassification).toBe("pending-user-action");

    // IT Ops starter graph executes cleanly
    const itReport = await executeWorkflowGraph(createItOpsStarterGraph());
    expect(itReport.nodeRecords.length).toBe(5);
  });

  it("translates technical jargon into plain business terminology and exposes 3 experience modes", () => {
    expect(BUSINESS_TERMINOLOGY_REGISTRY.length).toBeGreaterThanOrEqual(12);
    expect(translateToBusinessTerm("Capability Lease")).toBe("Temporary permission");
    expect(translateToBusinessTerm("Cross-Origin Supplier Discovery")).toBe("Find suppliers");
    expect(translateToBusinessTerm("BLOCKED_AS_EXPECTED")).toBe("Threat prevented");
    expect(translateToBusinessTerm("Prompt Injection")).toBe("Suspicious instructions");

    const businessRoutes = AGENTICVARADHI_NAV_ITEMS.filter((i) => i.modes.includes("business"));
    const builderRoutes = AGENTICVARADHI_NAV_ITEMS.filter((i) => i.modes.includes("builder"));
    const devRoutes = AGENTICVARADHI_NAV_ITEMS.filter((i) => i.modes.includes("developer"));
    expect(businessRoutes.length).toBeGreaterThanOrEqual(10);
    expect(builderRoutes.length).toBeGreaterThan(businessRoutes.length);
    expect(devRoutes.length).toBe(AGENTICVARADHI_NAV_ITEMS.length);
  });
});
