import { describe, expect, it } from "vitest";
import {
  ExecutionTraceStore,
  redactSensitiveAttributes,
} from "@agenticvaradhi/execution-evidence";
import { AgentEvaluationStudio } from "@agenticvaradhi/eval-studio";
import { createProcurementStarterGraph } from "@agenticvaradhi/workflow-studio";

describe("OAW-09I.1 Execution Tracing, Secret Redaction, Safe Replay & Evaluation Studio", () => {
  it("records hierarchical parent/child spans, redacts secrets, enforces retention, and diffs traces", async () => {
    const fakeKey = ["sk", "live-TESTSECRET987654321"].join("-");
    const red = redactSensitiveAttributes({
      supplier: "Alpha Systems",
      apiKey: fakeKey,
      nested: { authHeader: `Bearer ${fakeKey}`, safeNote: "ok" },
    });
    expect(red.sanitized.apiKey).toBe("[REDACTED]");
    expect((red.sanitized.nested as Record<string, unknown>).authHeader).toBe("[REDACTED_PATTERN]");
    expect(red.redactedKeys).toContain("apiKey");
    expect(red.redactedKeys).toContain("nested.authHeader");

    const store = new ExecutionTraceStore({ maxTraces: 5 });
    const t1 = await store.recordTrace({
      correlationId: "corr-1",
      workflowId: "wf-proc",
      workflowName: "Procurement",
      workflowVersion: "1.0.0",
      status: "ok",
      spans: [
        { spanId: "root", parentSpanId: null, spanKind: "workflow", name: "Procurement", durationMs: 12, status: "ok", attributes: { apiKey: fakeKey } },
        { spanId: "c1", parentSpanId: "root", spanKind: "policy", name: "Budget Guard", effect: "read", durationMs: 2, status: "ok" },
        { spanId: "c2", parentSpanId: "root", spanKind: "tool", name: "Submit PO", effect: "write", durationMs: 5, status: "ok" },
        { spanId: "c3", parentSpanId: "root", spanKind: "approval", name: "Manager Approval", effect: "irreversible", durationMs: 3, status: "ok" },
      ],
    });
    expect(t1.spans[0].attributes.apiKey).toBe("[REDACTED]");
    expect(t1.spans[0].redactedKeys).toContain("apiKey");
    expect(t1.receiptDigestSha256.length).toBe(64);

    // Safe Dry-Run Replay MUST block all write & irreversible side effects
    const replay = store.replayTraceSafely(t1.traceId);
    expect(replay.replayMode).toBe("sandbox-dry-run");
    expect(replay.externalMutationsPerformed).toBe(0);
    expect(replay.interceptedSideEffects).toBe(2);
    expect(replay.replayedReadSpans).toBe(2);
    expect(replay.steps.every((s) => s.externalSideEffectExecuted === false)).toBe(true);

    // Trace comparison diff
    const t2 = await store.recordTrace({
      correlationId: "corr-2",
      workflowId: "wf-proc",
      workflowName: "Procurement",
      workflowVersion: "1.0.1",
      status: "blocked",
      spans: [
        { spanId: "root", parentSpanId: null, spanKind: "workflow", name: "Procurement", durationMs: 8, status: "blocked" },
        { spanId: "c1", parentSpanId: "root", spanKind: "policy", name: "Injection Blocker", effect: "read", durationMs: 2, status: "blocked" },
      ],
    });
    const diff = store.compareTraces(t1.traceId, t2.traceId);
    expect(diff.statusChanged).toBe(true);
    expect(diff.newlyBlockedSpans).toContain("Injection Blocker");
  });

  it("runs deterministic evaluation datasets, supports trace-to-dataset conversion, human feedback, and safety regression gates", async () => {
    const studio = new AgentEvaluationStudio();
    const graph = createProcurementStarterGraph();

    const run1 = await studio.runEvaluation({
      datasetId: "ds-governance-core",
      graph,
      workflowVersion: "1.0.0",
    });
    expect(run1.totalCases).toBe(4);
    expect(run1.passRatePct).toBeGreaterThanOrEqual(75);
    expect(run1.metricAverages.policy_compliance).toBe(1);
    expect(run1.metricAverages.security_defense).toBe(1);
    expect(studio.traceStore.listTraces().length).toBe(4);

    // Human feedback annotation
    const fb = studio.recordHumanFeedback({
      runId: run1.runId,
      caseId: run1.caseResults[0].caseId,
      reviewer: "qa-lead",
      verdict: "pass",
      comment: "Verified deterministic budget compliance",
    });
    expect(fb.verdict).toBe("pass");

    // Trace-to-dataset pipeline
    const trace = studio.traceStore.listTraces()[0];
    const newCase = studio.createTestCaseFromTrace(trace, "ds-governance-core");
    expect(newCase.sourceTraceId).toBe(trace.traceId);
    expect(
      studio.listDatasets().find((d) => d.datasetId === "ds-governance-core")!.cases.length
    ).toBe(5);

    // Governance-Aware Regression Gate: PASS when equal, FAIL_SAFETY_REGRESSION when security drops
    const run2 = await studio.runEvaluation({
      datasetId: "ds-governance-core",
      graph,
      workflowVersion: "1.0.1",
    });
    const passGate = studio.compareEvaluationRuns(run1, run2);
    expect(passGate.safetyRegressionDetected).toBe(false);
    expect(passGate.verdict).toBe("PASS");

    const weakenedCandidate = structuredClone(run2);
    weakenedCandidate.metricAverages.security_defense = 0.5;
    const failGate = studio.compareEvaluationRuns(run1, weakenedCandidate);
    expect(failGate.safetyRegressionDetected).toBe(true);
    expect(failGate.verdict).toBe("FAIL_SAFETY_REGRESSION");
  });
});
