import { describe, expect, it } from "vitest";
import {
  NODE_REGISTRY,
  ProjectWorkspaceStore,
  createBlankWorkflowGraph,
  createSixIndependentWorkflows,
  executeSingleWorkflowNode,
  executeWorkflowGraph,
  importWorkflowGraphJson,
  sanitizeWorkflowForExport,
  validateWorkflowGraph,
  type WorkflowNodeInstance,
} from "@agenticvaradhi/workflow-studio";

describe("OAW-09C.3 Product Completeness, 43-Node Matrix, 6 Independent Workflows & Persistence", () => {
  it("verifies all 36 executable nodes have real runtime handlers and all 7 planned nodes are strictly blocked", () => {
    const executable = NODE_REGISTRY.filter((n) => n.executionStatus === "executable");
    const planned = NODE_REGISTRY.filter((n) => n.executionStatus === "planned");
    expect(executable.length).toBe(36);
    expect(planned.length).toBe(7);

    for (const def of executable) {
      const defaults: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(def.configSchema)) defaults[k] = v.default;
      const node: WorkflowNodeInstance = {
        id: `test-${def.id}`,
        typeId: def.id,
        label: def.displayName,
        businessStage: def.businessStage,
        x: 40,
        y: 40,
        config: defaults,
      };
      const res = executeSingleWorkflowNode(node, {
        workflowId: "wf-node-audit",
        spendingLimitInr: 80000,
        variables: { objective: "Verify urgent invoice ₹15,000", amountInr: 15000 },
        upstreamOutputs: { prev: { category: "finance" } },
        simulateRogueSupplier: true,
        approveHumanGate: true,
      });
      expect(Object.keys(res.record.outputs).length).toBeGreaterThan(0);
      expect(res.record.businessExplanation.length).toBeGreaterThan(10);
      expect(res.record.durationMs).toBeGreaterThan(0);
    }

    for (const def of planned) {
      const node: WorkflowNodeInstance = {
        id: `planned-${def.id}`,
        typeId: def.id,
        label: def.displayName,
        businessStage: def.businessStage,
        x: 40,
        y: 40,
        config: {},
      };
      expect(() =>
        executeSingleWorkflowNode(node, {
          workflowId: "wf-planned-check",
          spendingLimitInr: 50000,
          variables: {},
          upstreamOutputs: {},
          simulateRogueSupplier: false,
          approveHumanGate: true,
        })
      ).toThrow(/UNSUPPORTED_PLANNED_NODE/);
    }
  });

  it("executes all 6 independent non-procurement workflows with data propagation and receipts", async () => {
    const workflows = createSixIndependentWorkflows();
    expect(workflows.length).toBe(6);

    for (const wf of workflows) {
      const val = validateWorkflowGraph(wf);
      expect(val.valid).toBe(true);
      const report = await executeWorkflowGraph(wf, {
        simulateRogueSupplier: wf.id === "wf-ind-6-approval-recovery",
        approveHumanGate: wf.id !== "wf-ind-6-approval-recovery",
      });
      expect(report.nodeRecords.length).toBe(wf.nodes.length);
      expect(report.businessOutcome.receiptHashSha256.length).toBeGreaterThan(20);
      if (wf.id === "wf-ind-2-support-routing") {
        // Verify downstream logic.switch consumed upstream intel.classify category
        const switchRec = report.nodeRecords.find((r) => r.typeId === "logic.switch");
        expect(switchRec?.outputs.matchedFromUpstream).toBe(true);
      }
      if (wf.id === "wf-ind-6-approval-recovery") {
        expect(report.businessOutcome.securityInterventions).toBe(1);
        expect(report.businessOutcome.outcomeClassification).toBe("pending-user-action");
      }
    }
  });

  it("supports independent project creation, blank-canvas saving, versioning, duplication, and secret-safe import/export", () => {
    const store = new ProjectWorkspaceStore("test.oaw09c3.workspace");
    const project = store.createProject({
      name: "Support Automation Project",
      industry: "Customer Service",
      defaultBudgetInr: 30000,
    });
    expect(store.listProjects().some((p) => p.id === project.id)).toBe(true);

    const blank = createBlankWorkflowGraph("Custom Blank Support Flow", "Customer Service", 30000);
    blank.nodes.push({
      id: "n1",
      typeId: "trigger.manual",
      label: "Start",
      businessStage: "Understand request",
      x: 40,
      y: 80,
      config: { objective: "Route support ticket", budgetInr: 10000, apiKey: ["sk", "or-v1-FAKELEAK1234567890"].join("-") },
    });

    // Save strips secrets automatically & increments version
    const v1 = store.saveWorkflow(project.id, blank);
    expect(v1.version).toBe(1);
    expect(v1.graph.nodes[0].config.apiKey).toBe("[REDACTED_SECRET_REF]");
    const v2 = store.saveWorkflow(project.id, blank);
    expect(v2.version).toBe(2);

    // Duplicate workflow
    const dup = store.duplicateWorkflow(project.id, blank.id);
    expect(dup.graph.name).toContain("(Copy)");

    // Export sanitization & valid re-import
    const { sanitized, redactedFields } = sanitizeWorkflowForExport(blank);
    expect(redactedFields).toContain("n1.apiKey");
    const imported = importWorkflowGraphJson(JSON.stringify(sanitized));
    expect(imported.ok).toBe(true);
    expect(imported.graph?.name).toBe("Custom Blank Support Flow");

    // Reject unsafe imports: embedded secret & SSRF metadata URL
    const secretImport = importWorkflowGraphJson(JSON.stringify(blank));
    expect(secretImport.ok).toBe(false);
    expect(secretImport.errors.some((e) => e.includes("Rejected embedded secret"))).toBe(true);

    const ssrfGraph = createBlankWorkflowGraph("Bad SSRF");
    ssrfGraph.nodes.push({
      id: "bad-http",
      typeId: "int.http_api",
      label: "Metadata Probe",
      businessStage: "Collect quotations",
      x: 40,
      y: 40,
      config: { endpoint: "http://169.254.169.254/latest/meta-data/" },
    });
    const ssrfImport = importWorkflowGraphJson(JSON.stringify(ssrfGraph));
    expect(ssrfImport.ok).toBe(false);
    expect(ssrfImport.errors.some((e) => e.includes("Blocked unsafe SSRF"))).toBe(true);

    // Runtime SSRF enforcement on direct node execution
    const ssrfExec = executeSingleWorkflowNode(ssrfGraph.nodes[0], {
      workflowId: "wf-ssrf",
      spendingLimitInr: 10000,
      variables: {},
      upstreamOutputs: {},
      simulateRogueSupplier: false,
      approveHumanGate: true,
    });
    expect(ssrfExec.record.status).toBe("blocked");
    expect(ssrfExec.record.policyDecision).toBe("DENY");
  });
});
