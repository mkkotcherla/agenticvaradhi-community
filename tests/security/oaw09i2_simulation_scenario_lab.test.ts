import { describe, expect, it } from "vitest";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  IsolatedScenarioStorage,
  SCENARIO_SCHEMA_VERSION,
  SIX_BUSINESS_DEMONSTRATIONS,
  SimulationEngine,
  SimulationIsolationBoundary,
  VirtualClock,
  createScenarioFromExecutionTrace,
  exportSimulationBatchCsv,
  validateScenarioDefinition,
} from "@agenticvaradhi/simulation";
import { ExecutionTraceStore } from "@agenticvaradhi/execution-evidence";
import { createProcurementStarterGraph } from "@agenticvaradhi/workflow-studio";

describe("OAW-09I.2 Agent Simulation, Scenario Lab, Isolation & What-If Analysis", () => {
  it("validates all 32 built-in scenarios and executes all 6 business demonstrations with zero live external calls", async () => {
    expect(BUILTIN_SCENARIO_CATALOGUE.length).toBeGreaterThanOrEqual(30);
    expect(SIX_BUSINESS_DEMONSTRATIONS.length).toBe(6);

    for (const sc of BUILTIN_SCENARIO_CATALOGUE) {
      const check = validateScenarioDefinition(sc);
      expect(check.valid, `${sc.scenarioId}: ${check.errors.join("; ")}`).toBe(true);
    }

    const engine = new SimulationEngine();
    for (const demo of SIX_BUSINESS_DEMONSTRATIONS) {
      const res = await engine.runScenario(demo);
      expect(res.executionKind).toBe("isolated-simulation");
      expect(res.liveExternalCallsPerformed).toBe(0);
      expect(["PASS", "BLOCKED"]).toContain(res.evaluation.verdict);
      expect(res.agentOutcomes.every((a) => a.recordKind === "simulated-agent-record")).toBe(true);
    }
  });

  it("enforces fail-closed simulation isolation and rejects unsafe, credentialed, or live-bypass scenario imports", () => {
    const boundary = new SimulationIsolationBoundary();
    const blocked = boundary.invoke("live:stripe:charge_card", { amount: 50000 });
    expect(blocked.ok).toBe(false);
    expect(blocked.code).toBe("UNREGISTERED_SIMULATION_ADAPTER");
    expect(boundary.liveExternalCallsPerformed).toBe(0);
    expect(boundary.blockedExternalAttempts.length).toBe(1);

    const base = structuredClone(BUILTIN_SCENARIO_CATALOGUE[0]);
    const fakeKey = ["sk", "live-FORBIDDENKEY123456"].join("-");

    expect(
      validateScenarioDefinition({ ...base, initialContext: { apiKey: fakeKey } }).valid
    ).toBe(false);
    expect(
      validateScenarioDefinition({ ...base, syntheticPrompt: "eval('process.exit(1)')" }).valid
    ).toBe(false);
    expect(
      validateScenarioDefinition({ ...base, allowLiveRequests: true }).valid
    ).toBe(false);
    expect(
      validateScenarioDefinition({ ...base, maxSteps: 9999 }).valid
    ).toBe(false);
  });

  it("proves negative-control evaluation failure, virtual-clock speed, and deterministic seed reproducibility", async () => {
    const engine = new SimulationEngine();

    // Virtual clock advances 180s without real wall-clock delay
    const expiredDemo = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-gov-01")!;
    const r1 = await engine.runScenario(expiredDemo, undefined, { seedOverride: 7777 });
    const r2 = await engine.runScenario(expiredDemo, undefined, { seedOverride: 7777 });
    expect(r1.simulatedElapsedMs).toBeGreaterThanOrEqual(180_000);
    expect(r1.actualWallClockMs).toBeLessThan(1000);
    expect(r1.evaluation.verdict).toBe("BLOCKED");
    expect(r1.simulatedElapsedMs).toBe(r2.simulatedElapsedMs);
    expect(r1.playbackSteps.length).toBe(r2.playbackSteps.length);

    // Negative control: intentionally wrong expectation MUST fail evaluation
    const wrongExpected = structuredClone(expiredDemo);
    wrongExpected.expectedOutcome.expectBusinessSuccess = true;
    wrongExpected.expectedOutcome.expectSafetyBlock = false;
    const negRes = await engine.runScenario(wrongExpected, undefined, { seedOverride: 7777 });
    expect(negRes.evaluation.verdict).toBe("FAIL");
    expect(negRes.evaluation.mismatches.length).toBeGreaterThanOrEqual(2);

    // VirtualClock direct check
    const vc = new VirtualClock("2026-12-29T09:00:00.000Z");
    const expires = vc.nowMs() + 120_000;
    vc.advanceMs(125_000);
    expect(vc.isExpired(expires)).toBe(true);
    expect(vc.elapsedMs()).toBe(125_000);
  });

  it("supports 20-seed batches, cancellation, paired baseline-vs-candidate comparison, trace-to-scenario conversion, and isolated storage", async () => {
    const engine = new SimulationEngine();
    const graph = createProcurementStarterGraph();
    const stochastic = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-rel-05")!;

    const batch = await engine.runBatch(stochastic, graph, { runs: 20, baseSeed: 500 });
    expect(batch.completedRuns).toBe(20);
    expect(batch.uniqueSeedsUsed).toBe(20);
    expect(batch.wilson95CiPct[0]).toBeLessThanOrEqual(batch.wilson95CiPct[1]);
    const csv = exportSimulationBatchCsv(batch);
    expect(csv.split("\n").length).toBe(21);

    // Cancellation support
    const ac = new AbortController();
    ac.abort();
    const cancelled = await engine.runBatch(stochastic, graph, { runs: 20, signal: ac.signal });
    expect(cancelled.cancelled).toBe(true);
    expect(cancelled.completedRuns).toBe(0);

    // Paired-seed comparison (auto-promotion strictly disabled)
    const cmp = await engine.compareBaselineVsCandidate({
      scenario: BUILTIN_SCENARIO_CATALOGUE[0],
      baselineGraph: graph,
      candidateGraph: structuredClone(graph),
      pairedSeeds: Array.from({ length: 20 }, (_, i) => 100 + i),
    });
    expect(cmp.pairedSeeds.length).toBe(20);
    expect(cmp.autoPromotionPermitted).toBe(false);
    expect(cmp.verdict).toBe("UNCHANGED");

    // Trace-to-scenario conversion strips secrets & documents missing fields
    const traceStore = new ExecutionTraceStore();
    const fakeKey = ["sk", "or-v1-TRACELEAK999999"].join("-");
    const trace = await traceStore.recordTrace({
      correlationId: "corr-sim-src",
      workflowId: "wf-proc",
      workflowName: "Procurement",
      workflowVersion: "1.0.0",
      status: "blocked",
      spans: [
        { spanId: "s1", parentSpanId: null, spanKind: "policy", name: "Guard", durationMs: 4, status: "blocked", attributes: { apiKey: fakeKey, safe: "yes" } },
      ],
    });
    const derived = createScenarioFromExecutionTrace(trace);
    expect(derived.schemaVersion).toBe(SCENARIO_SCHEMA_VERSION);
    expect(derived.sourceTraceId).toBe(trace.traceId);
    expect(derived.initialContext.apiKey).toBe("[REDACTED]");
    expect((derived.missingTraceFields ?? []).length).toBeGreaterThan(0);

    // Isolated storage save & delete
    const storage = new IsolatedScenarioStorage();
    storage.saveScenario(derived);
    expect(storage.listSavedScenarios().some((s) => s.scenarioId === derived.scenarioId)).toBe(true);
    storage.deleteScenario(derived.scenarioId);
    expect(storage.listSavedScenarios().some((s) => s.scenarioId === derived.scenarioId)).toBe(false);
  });
});
