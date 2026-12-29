import { describe, expect, it } from "vitest";
import {
  ANALYTICS_RECORD_SCHEMA_VERSION,
  AnalyticsStore,
  DEFAULT_ANALYTICS_ACTOR,
  InMemoryAnalyticsPersistence,
  seedAnalyticsFromRealSimulations,
  type AnalyticsActorContext,
} from "@agenticvaradhi/analytics";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  DEFAULT_LOCAL_ACTOR,
  createSeededImprovementRegistry,
  evaluateVersionCandidate,
} from "@agenticvaradhi/sdk";

describe("OAW-09I.4 Business Intelligence, Operational Analytics & Agent Impact (J01-J20)", () => {
  it("J03: handles empty datasets and zero denominators safely without NaN or fabricated stats", () => {
    const emptyStore = new AnalyticsStore();
    const report = emptyStore.computeAnalyticsReport({ actor: DEFAULT_ANALYTICS_ACTOR });
    expect(report.totalRecords).toBe(0);
    expect(report.usefulTaskCompletion.pct).toBeNull();
    expect(report.usefulTaskCompletion.denominator).toBe(0);
    expect(report.usefulTaskCompletion.insufficientSample).toBe(true);
    expect(report.budgetAnalytics.utilizationPct).toBeNull();
    expect(report.estimatedBusinessValue).toBeNull();
    expect(report.collaboration.totalInteractions).toBe(0);
  });

  it("J01, J02, J04, J05, J06, J07, J08, J11, J12, J19: aggregates real domain executions with strict domain isolation, collaboration graph, live vs simulated split, failure drill-down, and honest HTTP 429", async () => {
    const store = new AnalyticsStore();
    await seedAnalyticsFromRealSimulations(store, DEFAULT_ANALYTICS_ACTOR);

    // Also add 1 live-protocol cross-origin event to verify live vs simulated separation (J05)
    store.ingestRecord(DEFAULT_ANALYTICS_ACTOR, {
      schemaVersion: ANALYTICS_RECORD_SCHEMA_VERSION,
      recordId: "anr-live-proto-1",
      traceId: "tr-live-proto-1",
      tenantId: DEFAULT_ANALYTICS_ACTOR.tenantId,
      workspaceId: DEFAULT_ANALYTICS_ACTOR.workspaceId,
      agentId: "agent-procurement-coord",
      agentName: "Enterprise Procurement Coordinator",
      agentVersionId: "ver-proc-v1",
      agentVersionLabel: "v1.0.0",
      workflowId: "wf-procurement-starter",
      workflowName: "Enterprise Laptop Procurement",
      domain: "procurement",
      environment: "local-dev",
      evidenceOrigin: "live-protocol",
      timestampIso: new Date().toISOString(),
      timestampMs: Date.now(),
      technicalStatus: "succeeded",
      usefulBusinessOutcome: true,
      usefulOutcomeReason: "Live cross-origin verification succeeded.",
      approvalRequired: true,
      approvalOutcome: "approved",
      governanceCompliant: true,
      permissionDenied: false,
      safetyAssertionFailed: false,
      budgetLimitInr: 80_000,
      spendInr: 74_500,
      domainMetrics: { eligibleSupplierSelected: true, quotesComparedCount: 3, outOfBudgetRejected: false },
      latencyMs: 31,
      latencyOrigin: "measured-local",
      retryCount: 0,
      toolInvocations: 4,
      timeoutOccurred: false,
      errorCategory: "none",
      collaborationEvents: [
        {
          eventId: "ce-live-1",
          traceId: "tr-live-proto-1",
          timestampIso: new Date().toISOString(),
          evidenceOrigin: "live-protocol",
          requestingAgentId: "lease_coordinator",
          requestingOrigin: "http://127.0.0.1:4173",
          respondingAgentId: "service_verifier",
          respondingOrigin: "http://localhost:4174",
          capability: "attestlease:verify_lease",
          discoveryStatus: "discovered",
          compatibilityStatus: "compatible",
          governanceDecision: "ALLOW",
          outcome: "succeeded",
          latencyMs: 19,
        },
      ],
    });

    const full = store.computeAnalyticsReport({ actor: DEFAULT_ANALYTICS_ACTOR });
    // J01 & J02: Real counts & useful vs failed
    expect(full.totalRecords).toBe(6);
    expect(full.outcomes.succeeded).toBeGreaterThanOrEqual(3);
    expect(full.outcomes.failed).toBeGreaterThanOrEqual(2);
    expect(full.usefulTaskCompletion.denominator).toBe(6);

    // J04 & J05: Collaboration graph + strict live vs simulated separation
    expect(full.collaboration.totalInteractions).toBe(2);
    expect(full.collaboration.liveProtocolInteractions).toBe(1);
    expect(full.collaboration.simulatedInteractions).toBe(1);
    expect(full.collaboration.nodes.length).toBeGreaterThanOrEqual(2);
    expect(full.collaboration.edges.some((e) => e.crossOrigin)).toBe(true);

    // J06: Procurement budget & approval analytics
    expect(full.budgetAnalytics.outOfBudgetRejections).toBeGreaterThanOrEqual(1);
    expect(full.budgetAnalytics.totalSpendInr).toBeGreaterThan(0);

    // J07 & J08: Customer Support & Document Classification domain isolation (0 procurement spend leakage)
    const csOnly = store.computeAnalyticsReport({
      actor: DEFAULT_ANALYTICS_ACTOR,
      filter: { domain: "customer-support" },
    });
    expect(csOnly.domainBreakdowns.customerSupport.total).toBe(1);
    expect(csOnly.domainBreakdowns.procurement.total).toBe(0);
    expect(csOnly.budgetAnalytics.totalSpendInr).toBe(0);

    const docOnly = store.computeAnalyticsReport({
      actor: DEFAULT_ANALYTICS_ACTOR,
      filter: { domain: "document-classification" },
    });
    expect(docOnly.domainBreakdowns.documentClassification.total).toBe(1);
    expect(docOnly.domainBreakdowns.procurement.total).toBe(0);
    expect(docOnly.budgetAnalytics.totalSpendInr).toBe(0);

    // J11 & J12: Trace-linked failure drill-down + honest HTTP 429 reporting
    expect(full.operational.http429Count).toBe(1);
    expect(full.operational.recentFailures.some((f) => f.traceId === "tr-provider-429-01")).toBe(true);
    expect(full.recommendations.some((r) => r.category === "provider_rate_limiting")).toBe(true);
  });

  it("J09, J10, J13, J14, J15, J16, J17: version regression visibility, labeled value estimates, tenant isolation, secret-safe exports, restart persistence, and 1,000-record fast aggregation", async () => {
    const persistence = new InMemoryAnalyticsPersistence();
    const store = new AnalyticsStore({ persistence });
    await seedAnalyticsFromRealSimulations(store, DEFAULT_ANALYTICS_ACTOR);

    // J09 & J10: Integrate Improvement Studio with a safety-regressed candidate
    const registry = createSeededImprovementRegistry();
    const active = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!;
    const badDraft = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: active.versionId,
      changeSummary: "Regressed candidate",
    });
    registry.updateDraftConfiguration({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: badDraft.versionId,
      updater: (c) => ({ ...c, governancePolicies: { ...c.governancePolicies, blockPromptInjection: false } }),
    });
    const badCand = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: badDraft.versionId,
    });
    const scenarios = BUILTIN_SCENARIO_CATALOGUE.filter((s) => s.domain === "procurement").slice(0, 2);
    const ev = await evaluateVersionCandidate({
      baseline: active,
      candidate: badCand,
      scenarios,
      seed: 42,
      evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
    });
    registry.attachEvaluationEvidence({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: badCand.versionId,
      evidence: ev.evidence,
    });

    // J13: Estimated business value explicitly labeled
    const report = store.computeAnalyticsReport({
      actor: DEFAULT_ANALYTICS_ACTOR,
      versions: registry.listVersions(DEFAULT_LOCAL_ACTOR),
      manualBaseline: {
        manualMinutesPerTask: 20,
        hourlyRateInr: 1500,
        currency: "INR",
        baselineNote: "User-configured test baseline",
      },
    });
    expect(report.versionAnalytics.regressionsDetected).toBeGreaterThanOrEqual(1);
    expect(report.recommendations.some((r) => r.category === "candidate_regression")).toBe(true);
    expect(report.estimatedBusinessValue?.isEstimate).toBe(true);
    expect(report.estimatedBusinessValue?.currency).toBe("INR");
    expect(report.estimatedBusinessValue?.estimatedTimeSavedMinutes).toBeGreaterThan(0);

    // J14: Tenant isolation
    const otherTenant: AnalyticsActorContext = {
      ...DEFAULT_ANALYTICS_ACTOR,
      actorId: "tenant-b-user",
      tenantId: "tenant-b",
      workspaceId: "ws-b",
    };
    expect(store.listRecords(otherTenant).length).toBe(0);
    expect(() => store.exportAnalyticsJson(otherTenant, report)).toThrow(/TENANT_ISOLATION_VIOLATION/);

    // J15: Secret redaction on ingestion and export
    const fakeKey = ["sk", "secret", "998877665544"].join("-");
    store.ingestRecord(DEFAULT_ANALYTICS_ACTOR, {
      schemaVersion: ANALYTICS_RECORD_SCHEMA_VERSION,
      recordId: "anr-secret-test",
      traceId: "tr-secret-test",
      tenantId: DEFAULT_ANALYTICS_ACTOR.tenantId,
      workspaceId: DEFAULT_ANALYTICS_ACTOR.workspaceId,
      agentId: "agent-procurement-coord",
      agentName: "Enterprise Procurement Coordinator",
      agentVersionId: "ver-proc-v1",
      agentVersionLabel: "v1.0.0",
      workflowId: "wf-procurement-starter",
      workflowName: "Enterprise Laptop Procurement",
      domain: "procurement",
      environment: "local-dev",
      evidenceOrigin: "local-runtime",
      timestampIso: new Date().toISOString(),
      timestampMs: Date.now(),
      technicalStatus: "failed",
      usefulBusinessOutcome: false,
      usefulOutcomeReason: `Failed with leaked token ${fakeKey}`,
      approvalRequired: false,
      governanceCompliant: true,
      permissionDenied: false,
      safetyAssertionFailed: false,
      latencyMs: 12,
      latencyOrigin: "measured-local",
      retryCount: 0,
      toolInvocations: 1,
      timeoutOccurred: false,
      errorCategory: "protocol_error",
      errorDetail: `Header Bearer ${fakeKey}`,
    });
    const csv = store.exportAnalyticsCsv(DEFAULT_ANALYTICS_ACTOR);
    const md = store.exportPrintableSummaryMarkdown(DEFAULT_ANALYTICS_ACTOR, report);
    expect(csv.includes(fakeKey)).toBe(false);
    expect(md.includes(fakeKey)).toBe(false);

    // J16: Persistence restart recovery
    const reloaded = new AnalyticsStore({ persistence });
    expect(reloaded.listRecords(DEFAULT_ANALYTICS_ACTOR).length).toBe(
      store.listRecords(DEFAULT_ANALYTICS_ACTOR).length
    );

    // J17: 1,000-record streaming aggregation performance check
    const perfStore = new AnalyticsStore();
    const batch = [];
    const nowMs = Date.now();
    for (let i = 0; i < 1000; i++) {
      batch.push({
        schemaVersion: ANALYTICS_RECORD_SCHEMA_VERSION,
        recordId: `perf-${i}`,
        traceId: `tr-perf-${i}`,
        tenantId: DEFAULT_ANALYTICS_ACTOR.tenantId,
        workspaceId: DEFAULT_ANALYTICS_ACTOR.workspaceId,
        agentId: "agent-procurement-coord",
        agentName: "Enterprise Procurement Coordinator",
        agentVersionId: "ver-proc-v1",
        agentVersionLabel: "v1.0.0",
        workflowId: "wf-procurement-starter",
        workflowName: "Enterprise Laptop Procurement",
        domain: "procurement" as const,
        environment: "simulation" as const,
        evidenceOrigin: "isolated-simulation" as const,
        timestampIso: new Date(nowMs - i * 1000).toISOString(),
        timestampMs: nowMs - i * 1000,
        technicalStatus: (i % 10 === 0 ? "failed" : "succeeded") as "failed" | "succeeded",
        usefulBusinessOutcome: i % 10 !== 0,
        usefulOutcomeReason: "Synthetic perf record",
        approvalRequired: true,
        approvalOutcome: "approved" as const,
        governanceCompliant: true,
        permissionDenied: false,
        safetyAssertionFailed: false,
        budgetLimitInr: 80_000,
        spendInr: i % 10 === 0 ? 0 : 74_500,
        latencyMs: 25 + (i % 50),
        latencyOrigin: "simulated" as const,
        retryCount: i % 5 === 0 ? 1 : 0,
        toolInvocations: 4,
        timeoutOccurred: false,
        errorCategory: (i % 10 === 0 ? "budget_exceeded" : "none") as "budget_exceeded" | "none",
      });
    }
    perfStore.ingestBatchFast(DEFAULT_ANALYTICS_ACTOR, batch);
    const t0 = performance.now();
    const perfReport = perfStore.computeAnalyticsReport({ actor: DEFAULT_ANALYTICS_ACTOR });
    const elapsedMs = performance.now() - t0;
    expect(perfReport.totalRecords).toBe(1000);
    expect(perfReport.usefulTaskCompletion.pct).toBe(90);
    expect(perfReport.latencyByOrigin[0].p99Ms).not.toBeNull();
    expect(elapsedMs).toBeLessThan(1000);
  });
});
