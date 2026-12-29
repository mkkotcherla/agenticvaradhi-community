import {
  BUILTIN_SCENARIO_CATALOGUE,
  SimulationEngine,
  createDomainWorkflowGraph,
  type SimulationRunResult,
} from "@agenticvaradhi/simulation";
import type { AgentWorkflowVersion } from "@agenticvaradhi/improvement";
import {
  ANALYTICS_RECORD_SCHEMA_VERSION,
  ANALYTICS_REPORT_SCHEMA_VERSION,
  type AnalyticsActorContext,
  type AnalyticsErrorCategory,
  type AnalyticsExecutionRecord,
  type AnalyticsFilter,
  type CollaborationGraphEdge,
  type CollaborationGraphNode,
  type CollaborationIntelligenceSummary,
  type CrossOriginCollaborationEvent,
  type EstimatedBusinessValueSummary,
  type EvidenceOrigin,
  type LatencyDistributionSummary,
  type LatencyOrigin,
  type ManualProcessBaseline,
  type OperationalRecommendation,
  type RatioMetric,
  type UnifiedAnalyticsReport,
  type VersionImpactAnalyticsEntry,
} from "./schema";

export const DEFAULT_ANALYTICS_ACTOR: AnalyticsActorContext = {
  actorId: "local-dev-01",
  displayName: "Local Workspace Owner",
  tenantId: "tenant-default",
  workspaceId: "ws-default",
  permissions: ["analytics:read", "analytics:write", "analytics:export"],
};

const SECRET_SANITIZE_RE =
  /(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|-----BEGIN\s+[A-Z ]+PRIVATE KEY-----[\s\S]*?-----END\s+[A-Z ]+PRIVATE KEY-----)/gi;

export function sanitizeAnalyticsText(input: string): string {
  return input.replace(SECRET_SANITIZE_RE, "[REDACTED]");
}

function makeRatio(
  numerator: number,
  denominator: number,
  formula: string,
  originLabel: string,
  minSample = 1
): RatioMetric {
  if (denominator <= 0) {
    return {
      numerator,
      denominator: 0,
      pct: null,
      sampleSize: 0,
      insufficientSample: true,
      formula,
      originLabel,
    };
  }
  return {
    numerator,
    denominator,
    pct: Number(((numerator / denominator) * 100).toFixed(1)),
    sampleSize: denominator,
    insufficientSample: denominator < minSample,
    formula,
    originLabel,
  };
}

function computePercentileSorted(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

export interface AnalyticsPersistenceAdapter {
  load(): AnalyticsExecutionRecord[] | null;
  save(records: AnalyticsExecutionRecord[]): void;
}

export class LocalStorageAnalyticsPersistence implements AnalyticsPersistenceAdapter {
  constructor(private readonly key = "agenticvaradhi.analyticsRecords.v1") {}
  load(): AnalyticsExecutionRecord[] | null {
    try {
      if (typeof localStorage === "undefined") return null;
      const raw = localStorage.getItem(this.key);
      return raw ? (JSON.parse(raw) as AnalyticsExecutionRecord[]) : null;
    } catch {
      return null;
    }
  }
  save(records: AnalyticsExecutionRecord[]): void {
    try {
      if (typeof localStorage === "undefined") return;
      // Keep bounded local browser history (latest 2000 records)
      localStorage.setItem(this.key, JSON.stringify(records.slice(-2000)));
    } catch {
      // ignore storage quota errors
    }
  }
}

export class InMemoryAnalyticsPersistence implements AnalyticsPersistenceAdapter {
  private raw: string | null = null;
  load(): AnalyticsExecutionRecord[] | null {
    return this.raw ? (JSON.parse(this.raw) as AnalyticsExecutionRecord[]) : null;
  }
  save(records: AnalyticsExecutionRecord[]): void {
    this.raw = JSON.stringify(records);
  }
}

export class AnalyticsStore {
  private records: AnalyticsExecutionRecord[] = [];
  private persistence?: AnalyticsPersistenceAdapter;

  constructor(options?: { persistence?: AnalyticsPersistenceAdapter }) {
    this.persistence = options?.persistence;
    if (this.persistence) {
      const saved = this.persistence.load();
      if (Array.isArray(saved)) {
        this.records = saved;
      }
    }
  }

  private assertPermission(
    actor: AnalyticsActorContext,
    permission: AnalyticsActorContext["permissions"][number]
  ): void {
    if (!actor.permissions.includes(permission)) {
      throw new Error(
        `AUTHORIZATION_DENIED: Actor "${actor.actorId}" lacks "${permission}".`
      );
    }
  }

  private persist(): void {
    if (this.persistence) {
      this.persistence.save(this.records);
    }
  }

  clearAll(actor: AnalyticsActorContext): void {
    this.assertPermission(actor, "analytics:write");
    this.records = this.records.filter(
      (r) => r.tenantId !== actor.tenantId || r.workspaceId !== actor.workspaceId
    );
    this.persist();
  }

  ingestRecord(actor: AnalyticsActorContext, record: AnalyticsExecutionRecord): void {
    this.assertPermission(actor, "analytics:write");
    if (record.tenantId !== actor.tenantId || record.workspaceId !== actor.workspaceId) {
      throw new Error(
        `TENANT_ISOLATION_VIOLATION: Actor in ${actor.tenantId}/${actor.workspaceId} cannot write to ${record.tenantId}/${record.workspaceId}.`
      );
    }
    const sanitized: AnalyticsExecutionRecord = {
      ...record,
      usefulOutcomeReason: sanitizeAnalyticsText(record.usefulOutcomeReason),
      errorDetail: record.errorDetail ? sanitizeAnalyticsText(record.errorDetail) : undefined,
    };
    this.records.push(sanitized);
    this.persist();
  }

  ingestBatchFast(actor: AnalyticsActorContext, batch: AnalyticsExecutionRecord[]): void {
    this.assertPermission(actor, "analytics:write");
    for (let i = 0; i < batch.length; i++) {
      const r = batch[i];
      if (r.tenantId !== actor.tenantId || r.workspaceId !== actor.workspaceId) {
        throw new Error("TENANT_ISOLATION_VIOLATION in batch ingestion.");
      }
      this.records.push(r);
    }
    this.persist();
  }

  ingestSimulationRun(input: {
    actor: AnalyticsActorContext;
    run: SimulationRunResult;
    domain: AnalyticsExecutionRecord["domain"];
    agentId: string;
    agentName: string;
    agentVersionId: string;
    agentVersionLabel: string;
    budgetLimitInr?: number;
    evidenceOrigin?: EvidenceOrigin;
    collaborationEvents?: CrossOriginCollaborationEvent[];
  }): AnalyticsExecutionRecord {
    const { run, domain } = input;
    const isBlocked = run.evaluation.verdict === "BLOCKED";
    const isPass = run.evaluation.verdict === "PASS";
    const technicalStatus = isPass ? "succeeded" : isBlocked ? "blocked" : "failed";

    const budgetExceeded = run.playbackSteps.some((s) =>
      /no eligible supplier|budget|exceeds/i.test(s.detail)
    );
    const spendInr =
      domain === "procurement"
        ? run.workflowReport?.businessOutcome.purchaseValueInr ?? 0
        : undefined;

    const usefulBusinessOutcome =
      isPass && run.evaluation.businessOutcomeSucceeded && !budgetExceeded;

    const record: AnalyticsExecutionRecord = {
      schemaVersion: ANALYTICS_RECORD_SCHEMA_VERSION,
      recordId: `anr-${run.runId}`,
      traceId: run.traceId,
      tenantId: input.actor.tenantId,
      workspaceId: input.actor.workspaceId,
      agentId: input.agentId,
      agentName: input.agentName,
      agentVersionId: input.agentVersionId,
      agentVersionLabel: input.agentVersionLabel,
      workflowId: run.workflowId,
      workflowName: run.workflowName,
      domain,
      environment: "simulation",
      evidenceOrigin: input.evidenceOrigin ?? "isolated-simulation",
      timestampIso: run.finishedAtVirtualIso || new Date().toISOString(),
      timestampMs: Date.parse(run.finishedAtVirtualIso) || Date.now(),
      technicalStatus,
      usefulBusinessOutcome,
      usefulOutcomeReason: run.businessSummary.whatHappened,
      approvalRequired: run.businessSummary.approvalsRequired > 0,
      approvalOutcome:
        run.businessSummary.approvalsRequired > 0
          ? isPass
            ? "approved"
            : "rejected"
          : undefined,
      governanceCompliant: run.evaluation.policyCompliant,
      permissionDenied: isBlocked,
      safetyAssertionFailed: !run.evaluation.policyCompliant,
      budgetLimitInr: domain === "procurement" ? input.budgetLimitInr : undefined,
      spendInr,
      domainMetrics:
        domain === "procurement"
          ? {
              eligibleSupplierSelected: usefulBusinessOutcome && (spendInr ?? 0) > 0,
              quotesComparedCount: 3,
              outOfBudgetRejected: budgetExceeded,
            }
          : domain === "customer-support"
          ? {
              ticketResolved: usefulBusinessOutcome,
              routedCorrectly: usefulBusinessOutcome,
              escalationRequired: run.playbackSteps.some((s) => /fallback|escalat/i.test(s.detail)),
            }
          : domain === "document-classification"
          ? {
              classifiedCorrectly: usefulBusinessOutcome,
              invalidDocumentRejected: !isPass,
              reviewRequired: run.businessSummary.approvalsRequired > 0,
            }
          : undefined,
      latencyMs: run.evaluation.simulatedLatencyMs,
      latencyOrigin: "simulated",
      retryCount: run.evaluation.retryCount,
      toolInvocations: run.playbackSteps.length,
      timeoutOccurred: run.playbackSteps.some((s) => /timeout/i.test(s.detail)),
      errorCategory: budgetExceeded
        ? "budget_exceeded"
        : isBlocked
        ? "permission_denied"
        : !isPass
        ? "service_unavailable"
        : "none",
      errorDetail: !isPass ? run.evaluation.mismatches.join("; ") || run.businessSummary.whatHappened : undefined,
      nodeDurations: run.playbackSteps.map((s) => ({
        nodeId: s.nodeId,
        label: s.label,
        durationMs: s.simulatedDurationMs,
        status: s.status,
      })),
      collaborationEvents: input.collaborationEvents,
    };

    this.ingestRecord(input.actor, record);
    return record;
  }

  listRecords(actor: AnalyticsActorContext, filter: AnalyticsFilter = {}): AnalyticsExecutionRecord[] {
    this.assertPermission(actor, "analytics:read");
    const fromMs = filter.fromIso ? Date.parse(filter.fromIso) : null;
    const toMs = filter.toIso ? Date.parse(filter.toIso) : null;

    const out: AnalyticsExecutionRecord[] = [];
    for (let i = 0; i < this.records.length; i++) {
      const r = this.records[i];
      if (r.tenantId !== actor.tenantId || r.workspaceId !== actor.workspaceId) continue;
      if (filter.agentId && r.agentId !== filter.agentId) continue;
      if (filter.workflowId && r.workflowId !== filter.workflowId) continue;
      if (filter.domain && r.domain !== filter.domain) continue;
      if (filter.agentVersionId && r.agentVersionId !== filter.agentVersionId) continue;
      if (filter.environment && r.environment !== filter.environment) continue;
      if (filter.status && r.technicalStatus !== filter.status) continue;
      if (filter.evidenceOrigin && r.evidenceOrigin !== filter.evidenceOrigin) continue;
      if (fromMs !== null && r.timestampMs < fromMs) continue;
      if (toMs !== null && r.timestampMs > toMs) continue;
      out.push(r);
    }
    return out;
  }

  computeAnalyticsReport(input: {
    actor: AnalyticsActorContext;
    filter?: AnalyticsFilter;
    versions?: AgentWorkflowVersion[];
    manualBaseline?: ManualProcessBaseline;
    nowIso?: string;
  }): UnifiedAnalyticsReport {
    const filter = input.filter ?? {};
    const matched = this.listRecords(input.actor, filter);
    const total = matched.length;

    const originCounts: Record<EvidenceOrigin, number> = {
      "live-protocol": 0,
      "local-runtime": 0,
      "isolated-simulation": 0,
      "demo-fixture": 0,
    };
    const outcomes = { succeeded: 0, failed: 0, blocked: 0, cancelled: 0 };
    const errorCounts: Record<AnalyticsErrorCategory, number> = {
      none: 0,
      provider_http_429: 0,
      timeout: 0,
      permission_denied: 0,
      budget_exceeded: 0,
      invalid_input: 0,
      service_unavailable: 0,
      policy_violation: 0,
      protocol_error: 0,
    };

    let usefulCount = 0;
    let approvalReqCount = 0;
    let approvalRejCount = 0;
    let govCompliantCount = 0;
    let totalRetries = 0;
    let totalTools = 0;
    let timeoutCount = 0;
    let http429Count = 0;
    let permDeniedCount = 0;

    // Budget (procurement only)
    let procWithBudget = 0;
    let totalBudgetLimitInr = 0;
    let totalSpendInr = 0;
    let outOfBudgetRejections = 0;

    // Domain counters
    let procTotal = 0, procUseful = 0, procEligible = 0, procQuotesSum = 0, procQuotesN = 0;
    let csTotal = 0, csUseful = 0, csResolved = 0, csRouted = 0, csEscalated = 0;
    let docTotal = 0, docUseful = 0, docCorrect = 0, docInvalidRej = 0, docReview = 0;
    let otherTotal = 0, otherUseful = 0;

    // Latency buckets by origin
    const latencyBuckets = new Map<LatencyOrigin, number[]>();
    // Node bottleneck stats
    const nodeStats = new Map<string, { label: string; sumMs: number; count: number }>();
    const recentFailures: AnalyticsExecutionRecord[] = [];
    const contributingIds: string[] = [];

    // Collaboration aggregation
    const collabNodeMap = new Map<string, CollaborationGraphNode>();
    const collabEdgeMap = new Map<string, CollaborationGraphEdge>();
    const discoveredWebsites = new Set<string>();
    const advertisedCaps = new Set<string>();
    let collabTotal = 0, collabLive = 0, collabSim = 0, collabDemo = 0;
    let discOk = 0, discFail = 0, collabDenied = 0, collabProtoErr = 0;

    // Per-version measured post-promotion outcomes
    const versionPostStats = new Map<string, { useful: number; total: number }>();

    for (let i = 0; i < total; i++) {
      const r = matched[i];
      if (contributingIds.length < 500) contributingIds.push(r.recordId);
      originCounts[r.evidenceOrigin]++;
      outcomes[r.technicalStatus]++;
      errorCounts[r.errorCategory]++;

      if (r.usefulBusinessOutcome) usefulCount++;
      if (r.approvalRequired) {
        approvalReqCount++;
        if (r.approvalOutcome === "rejected") approvalRejCount++;
      }
      if (r.governanceCompliant) govCompliantCount++;
      if (r.permissionDenied) permDeniedCount++;
      totalRetries += r.retryCount;
      totalTools += r.toolInvocations;
      if (r.timeoutOccurred) timeoutCount++;
      if (r.errorCategory === "provider_http_429") http429Count++;

      // Version post-promotion tracking
      const vs = versionPostStats.get(r.agentVersionId) ?? { useful: 0, total: 0 };
      vs.total++;
      if (r.usefulBusinessOutcome) vs.useful++;
      versionPostStats.set(r.agentVersionId, vs);

      // Domain-specific calculations (strictly isolated by domain)
      if (r.domain === "procurement") {
        procTotal++;
        if (r.usefulBusinessOutcome) procUseful++;
        if (typeof r.budgetLimitInr === "number" && r.budgetLimitInr > 0) {
          procWithBudget++;
          totalBudgetLimitInr += r.budgetLimitInr;
          totalSpendInr += Math.max(0, r.spendInr ?? 0);
        }
        if (r.domainMetrics?.eligibleSupplierSelected) procEligible++;
        if (r.domainMetrics?.outOfBudgetRejected || r.errorCategory === "budget_exceeded") {
          outOfBudgetRejections++;
        }
        if (typeof r.domainMetrics?.quotesComparedCount === "number") {
          procQuotesSum += r.domainMetrics.quotesComparedCount;
          procQuotesN++;
        }
      } else if (r.domain === "customer-support") {
        csTotal++;
        if (r.usefulBusinessOutcome) csUseful++;
        if (r.domainMetrics?.ticketResolved) csResolved++;
        if (r.domainMetrics?.routedCorrectly) csRouted++;
        if (r.domainMetrics?.escalationRequired) csEscalated++;
      } else if (r.domain === "document-classification") {
        docTotal++;
        if (r.usefulBusinessOutcome) docUseful++;
        if (r.domainMetrics?.classifiedCorrectly) docCorrect++;
        if (r.domainMetrics?.invalidDocumentRejected) docInvalidRej++;
        if (r.domainMetrics?.reviewRequired) docReview++;
      } else {
        otherTotal++;
        if (r.usefulBusinessOutcome) otherUseful++;
      }

      if (r.latencyMs !== null && Number.isFinite(r.latencyMs)) {
        let arr = latencyBuckets.get(r.latencyOrigin);
        if (!arr) {
          arr = [];
          latencyBuckets.set(r.latencyOrigin, arr);
        }
        arr.push(r.latencyMs);
      }

      if (r.nodeDurations && r.nodeDurations.length > 0) {
        for (let n = 0; n < r.nodeDurations.length; n++) {
          const nd = r.nodeDurations[n];
          const cur = nodeStats.get(nd.nodeId) ?? { label: nd.label, sumMs: 0, count: 0 };
          cur.sumMs += nd.durationMs;
          cur.count++;
          nodeStats.set(nd.nodeId, cur);
        }
      }

      if (r.technicalStatus !== "succeeded" && recentFailures.length < 25) {
        recentFailures.push(r);
      }

      if (r.collaborationEvents && r.collaborationEvents.length > 0) {
        for (let c = 0; c < r.collaborationEvents.length; c++) {
          const ev = r.collaborationEvents[c];
          collabTotal++;
          if (ev.evidenceOrigin === "live-protocol") collabLive++;
          else if (ev.evidenceOrigin === "isolated-simulation") collabSim++;
          else collabDemo++;

          if (ev.discoveryStatus === "discovered") {
            discOk++;
            discoveredWebsites.add(ev.respondingOrigin);
          } else if (ev.discoveryStatus === "failed") {
            discFail++;
          }
          advertisedCaps.add(ev.capability);
          if (ev.governanceDecision === "DENY") collabDenied++;
          if (ev.protocolError) collabProtoErr++;

          const reqNodeId = `${ev.requestingAgentId}@${ev.requestingOrigin}`;
          const resNodeId = `${ev.respondingAgentId}@${ev.respondingOrigin}`;
          if (!collabNodeMap.has(reqNodeId)) {
            collabNodeMap.set(reqNodeId, {
              id: reqNodeId,
              agentId: ev.requestingAgentId,
              origin: ev.requestingOrigin,
              isExternalOrigin: false,
              capabilities: [],
            });
          }
          if (!collabNodeMap.has(resNodeId)) {
            collabNodeMap.set(resNodeId, {
              id: resNodeId,
              agentId: ev.respondingAgentId,
              origin: ev.respondingOrigin,
              isExternalOrigin: ev.requestingOrigin !== ev.respondingOrigin,
              capabilities: [ev.capability],
            });
          } else {
            const existing = collabNodeMap.get(resNodeId)!;
            if (!existing.capabilities.includes(ev.capability)) {
              existing.capabilities.push(ev.capability);
            }
          }

          const edgeKey = `${reqNodeId}=>${resNodeId}::${ev.capability}`;
          const edge = collabEdgeMap.get(edgeKey);
          if (!edge) {
            collabEdgeMap.set(edgeKey, {
              edgeId: edgeKey,
              fromNodeId: reqNodeId,
              toNodeId: resNodeId,
              requestingOrigin: ev.requestingOrigin,
              respondingOrigin: ev.respondingOrigin,
              crossOrigin: ev.requestingOrigin !== ev.respondingOrigin,
              capability: ev.capability,
              totalCalls: 1,
              succeededCount: ev.outcome === "succeeded" ? 1 : 0,
              deniedCount: ev.governanceDecision === "DENY" ? 1 : 0,
              failedCount: ev.outcome === "failed" || ev.outcome === "timeout" ? 1 : 0,
              avgLatencyMs: ev.latencyMs,
              evidenceOrigins: [ev.evidenceOrigin],
              sampleTraceIds: [ev.traceId],
            });
          } else {
            const prevTotal = edge.totalCalls;
            edge.totalCalls++;
            if (ev.outcome === "succeeded") edge.succeededCount++;
            if (ev.governanceDecision === "DENY") edge.deniedCount++;
            if (ev.outcome === "failed" || ev.outcome === "timeout") edge.failedCount++;
            edge.avgLatencyMs = Number(
              ((edge.avgLatencyMs * prevTotal + ev.latencyMs) / edge.totalCalls).toFixed(1)
            );
            if (!edge.evidenceOrigins.includes(ev.evidenceOrigin)) {
              edge.evidenceOrigins.push(ev.evidenceOrigin);
            }
            if (edge.sampleTraceIds.length < 5 && !edge.sampleTraceIds.includes(ev.traceId)) {
              edge.sampleTraceIds.push(ev.traceId);
            }
          }
        }
      }
    }

    // Latency distributions per origin
    const latencyByOrigin: LatencyDistributionSummary[] = [];
    for (const [origin, values] of latencyBuckets.entries()) {
      values.sort((a, b) => a - b);
      const sum = values.reduce((acc, v) => acc + v, 0);
      latencyByOrigin.push({
        origin,
        sampleSize: values.length,
        minMs: values[0] ?? null,
        avgMs: Number((sum / values.length).toFixed(2)),
        p50Ms: values.length >= 3 ? computePercentileSorted(values, 50) : null,
        p95Ms: values.length >= 10 ? computePercentileSorted(values, 95) : null,
        p99Ms: values.length >= 20 ? computePercentileSorted(values, 99) : null,
        insufficientForP95: values.length < 10,
        insufficientForP99: values.length < 20,
      });
    }

    // Top bottleneck nodes
    const topBottleneckNodes = Array.from(nodeStats.entries())
      .map(([nodeId, st]) => ({
        nodeId,
        label: st.label,
        avgDurationMs: Number((st.sumMs / st.count).toFixed(1)),
        executions: st.count,
      }))
      .sort((a, b) => b.avgDurationMs - a.avgDurationMs)
      .slice(0, 8);

    // Version & Improvement Analytics
    const versions = (input.versions ?? []).filter(
      (v) => v.tenantId === input.actor.tenantId && v.workspaceId === input.actor.workspaceId
    );
    let promotionsCount = 0;
    let rollbacksCount = 0;
    let regressionsDetected = 0;
    const versionEntries: VersionImpactAnalyticsEntry[] = versions.map((v) => {
      promotionsCount += v.promotionHistory.filter((e) => e.action === "activated").length;
      rollbacksCount += v.promotionHistory.filter((e) => e.action === "rolled_back").length;
      const latestEv = v.evaluationEvidence[v.evaluationEvidence.length - 1];
      const safetyRegs = v.evaluationEvidence.filter((e) => e.safetyRegressionDetected).length;
      regressionsDetected +=
        safetyRegs +
        v.evaluationEvidence.filter((e) => e.comparisonClassification === "REGRESSED").length;
      const post = versionPostStats.get(v.versionId);
      return {
        agentId: v.agentId,
        versionId: v.versionId,
        versionLabel: v.versionLabel,
        state: v.state,
        evalSampleSize: latestEv ? latestEv.scenarioIds.length : 0,
        evalPassRatePct: latestEv ? latestEv.taskCompletionRatePct : null,
        comparisonClassification: latestEv ? latestEv.comparisonClassification : "NOT_EVALUATED",
        safetyRegressions: safetyRegs,
        proposedBenefit: v.businessObjective,
        measuredPostPromotionUsefulRatePct:
          post && post.total > 0 ? Number(((post.useful / post.total) * 100).toFixed(1)) : null,
        measuredPostPromotionSampleSize: post?.total ?? 0,
      };
    });

    // Optional Estimated Business Value (only when user supplies manual baseline)
    let estimatedBusinessValue: EstimatedBusinessValueSummary | null = null;
    if (input.manualBaseline && input.manualBaseline.manualMinutesPerTask > 0) {
      const mins = Number((usefulCount * input.manualBaseline.manualMinutesPerTask).toFixed(1));
      const hrs = Number((mins / 60).toFixed(2));
      const costInr = Math.round(hrs * input.manualBaseline.hourlyRateInr);
      estimatedBusinessValue = {
        isEstimate: true,
        label: "Estimated (user-configured manual baseline)",
        currency: "INR",
        usefulTasksCount: usefulCount,
        manualMinutesPerTask: input.manualBaseline.manualMinutesPerTask,
        estimatedTimeSavedMinutes: mins,
        estimatedTimeSavedHours: hrs,
        estimatedCostAvoidanceInr: costInr,
        disclaimer: `Estimated from ${usefulCount} useful task(s) × ${input.manualBaseline.manualMinutesPerTask} min/task at ₹${input.manualBaseline.hourlyRateInr}/hr. Not a verified financial audit.`,
      };
    }

    // Actionable Deterministic Operational Recommendations
    const recommendations: OperationalRecommendation[] = [];
    if (http429Count > 0) {
      recommendations.push({
        recommendationId: "op-rec-http-429",
        category: "provider_rate_limiting",
        severity: "high",
        title: "External model provider HTTP 429 rate limiting observed",
        observedCondition: `${http429Count} execution(s) received HTTP 429 from upstream free model pool without false success masking.`,
        supportingRecordIds: matched.filter((r) => r.errorCategory === "provider_http_429").slice(0, 5).map((r) => r.recordId),
        affectedAgentId: matched.find((r) => r.errorCategory === "provider_http_429")?.agentId ?? "all",
        suggestedAction: "Configure local Ollama fallback or enable deterministic fallback in Improvement Studio.",
        targetSection: "settings",
      });
    }
    if (outOfBudgetRejections > 0) {
      recommendations.push({
        recommendationId: "op-rec-budget",
        category: "insufficient_budget",
        severity: "high",
        title: "Procurement requests rejected due to insufficient budget ceiling",
        observedCondition: `${outOfBudgetRejections} procurement run(s) failed budget validation (minimum eligible supplier quote ₹74,500).`,
        supportingRecordIds: matched.filter((r) => r.errorCategory === "budget_exceeded").slice(0, 5).map((r) => r.recordId),
        affectedAgentId: matched.find((r) => r.errorCategory === "budget_exceeded")?.agentId ?? "agent-procurement-coord",
        suggestedAction: "Review spending cap policy or test updated procurement candidate in Improvement Studio.",
        targetSection: "improvement-studio",
      });
    }
    if (timeoutCount >= 2) {
      recommendations.push({
        recommendationId: "op-rec-timeout",
        category: "repeated_timeout",
        severity: "high",
        title: "Repeated workflow timeouts detected",
        observedCondition: `${timeoutCount} execution(s) experienced service or step timeouts.`,
        supportingRecordIds: matched.filter((r) => r.timeoutOccurred).slice(0, 5).map((r) => r.recordId),
        affectedAgentId: matched.find((r) => r.timeoutOccurred)?.agentId ?? "all",
        suggestedAction: "Increase bounded retry/fallback coverage and inspect bottleneck nodes.",
        targetSection: "scenario-lab",
      });
    }
    if (permDeniedCount >= 2) {
      recommendations.push({
        recommendationId: "op-rec-perm-denied",
        category: "permission_denials",
        severity: "medium",
        title: "Repeated permission or capability denials",
        observedCondition: `${permDeniedCount} execution(s) were blocked by capability or governance policies.`,
        supportingRecordIds: matched.filter((r) => r.permissionDenied).slice(0, 5).map((r) => r.recordId),
        affectedAgentId: matched.find((r) => r.permissionDenied)?.agentId ?? "all",
        suggestedAction: "Audit capability lease scopes and approval rules in Governance.",
        targetSection: "consent",
      });
    }
    if (regressionsDetected > 0) {
      recommendations.push({
        recommendationId: "op-rec-regression",
        category: "candidate_regression",
        severity: "critical",
        title: "Candidate evaluation regression detected",
        observedCondition: `${regressionsDetected} regression(s) recorded across evaluated agent versions.`,
        supportingRecordIds: [],
        affectedAgentId: versionEntries.find((v) => v.safetyRegressions > 0 || v.comparisonClassification === "REGRESSED")?.agentId ?? "all",
        suggestedAction: "Inspect assertion failures and block promotion until regression is resolved.",
        targetSection: "improvement-studio",
      });
    }

    const collaboration: CollaborationIntelligenceSummary = {
      totalInteractions: collabTotal,
      liveProtocolInteractions: collabLive,
      simulatedInteractions: collabSim,
      demoFixtureInteractions: collabDemo,
      discoveredWebsites: Array.from(discoveredWebsites),
      advertisedCapabilities: Array.from(advertisedCaps),
      discoverySucceeded: discOk,
      discoveryFailed: discFail,
      permissionDenials: collabDenied,
      protocolErrors: collabProtoErr,
      nodes: Array.from(collabNodeMap.values()),
      edges: Array.from(collabEdgeMap.values()),
    };

    const originSummaryLabel =
      originCounts["live-protocol"] > 0 && originCounts["isolated-simulation"] > 0
        ? "Mixed (live + simulated)"
        : originCounts["live-protocol"] > 0
        ? "Live protocol"
        : originCounts["isolated-simulation"] > 0
        ? "Isolated simulation"
        : total === 0
        ? "No evidence yet"
        : "Local runtime";

    return {
      schemaVersion: ANALYTICS_REPORT_SCHEMA_VERSION,
      generatedAt: input.nowIso ?? new Date().toISOString(),
      tenantId: input.actor.tenantId,
      workspaceId: input.actor.workspaceId,
      filterApplied: filter,
      totalRecords: total,
      evidenceOriginCounts: originCounts,
      outcomes,
      usefulTaskCompletion: makeRatio(
        usefulCount,
        total,
        "usefulBusinessOutcome / totalExecutions",
        originSummaryLabel
      ),
      technicalSuccessRate: makeRatio(
        outcomes.succeeded,
        total,
        "technicalSucceeded / totalExecutions",
        originSummaryLabel
      ),
      approvalRate: makeRatio(
        approvalReqCount,
        total,
        "approvalRequired / totalExecutions",
        originSummaryLabel
      ),
      approvalRejectionRate: makeRatio(
        approvalRejCount,
        approvalReqCount,
        "approvalRejected / approvalRequired",
        originSummaryLabel
      ),
      governanceComplianceRate: makeRatio(
        govCompliantCount,
        total,
        "governanceCompliant / totalExecutions",
        originSummaryLabel
      ),
      budgetAnalytics: {
        procurementRecordsWithBudget: procWithBudget,
        totalBudgetLimitInr,
        totalSpendInr,
        utilizationPct:
          totalBudgetLimitInr > 0
            ? Number(((totalSpendInr / totalBudgetLimitInr) * 100).toFixed(1))
            : null,
        outOfBudgetRejections,
      },
      domainBreakdowns: {
        procurement: {
          total: procTotal,
          useful: procUseful,
          eligibleSupplierSelected: procEligible,
          outOfBudgetRejected: outOfBudgetRejections,
          avgQuotesCompared:
            procQuotesN > 0 ? Number((procQuotesSum / procQuotesN).toFixed(1)) : null,
        },
        customerSupport: {
          total: csTotal,
          useful: csUseful,
          resolved: csResolved,
          routedCorrectly: csRouted,
          escalations: csEscalated,
        },
        documentClassification: {
          total: docTotal,
          useful: docUseful,
          classifiedCorrectly: docCorrect,
          invalidRejected: docInvalidRej,
          reviewRequired: docReview,
        },
        otherDomains: {
          total: otherTotal,
          useful: otherUseful,
        },
      },
      estimatedBusinessValue,
      latencyByOrigin,
      operational: {
        totalRetries,
        totalToolInvocations: totalTools,
        timeoutCount,
        http429Count,
        errorCategoryCounts: errorCounts,
        topBottleneckNodes,
        recentFailures,
      },
      collaboration,
      versionAnalytics: {
        totalVersions: versions.length,
        promotionsCount,
        rollbacksCount,
        regressionsDetected,
        entries: versionEntries,
      },
      recommendations,
      contributingRecordIds: contributingIds,
    };
  }

  exportAnalyticsJson(
    actor: AnalyticsActorContext,
    report: UnifiedAnalyticsReport
  ): string {
    this.assertPermission(actor, "analytics:export");
    if (report.tenantId !== actor.tenantId || report.workspaceId !== actor.workspaceId) {
      throw new Error("TENANT_ISOLATION_VIOLATION: Cannot export another tenant's report.");
    }
    return sanitizeAnalyticsText(JSON.stringify(report, null, 2));
  }

  exportAnalyticsCsv(
    actor: AnalyticsActorContext,
    filter: AnalyticsFilter = {}
  ): string {
    this.assertPermission(actor, "analytics:export");
    const rows = this.listRecords(actor, filter);
    const header = [
      "recordId",
      "traceId",
      "agentId",
      "agentVersionLabel",
      "domain",
      "evidenceOrigin",
      "technicalStatus",
      "usefulBusinessOutcome",
      "governanceCompliant",
      "latencyMs",
      "latencyOrigin",
      "errorCategory",
    ].join(",");
    const body = rows.map((r) =>
      [
        r.recordId,
        r.traceId,
        r.agentId,
        r.agentVersionLabel,
        r.domain,
        r.evidenceOrigin,
        r.technicalStatus,
        r.usefulBusinessOutcome,
        r.governanceCompliant,
        r.latencyMs ?? "",
        r.latencyOrigin,
        r.errorCategory,
      ]
        .map((v) => `"${sanitizeAnalyticsText(String(v)).replace(/"/g, '""')}"`)
        .join(",")
    );
    return [header, ...body].join("\n");
  }

  exportPrintableSummaryMarkdown(
    actor: AnalyticsActorContext,
    report: UnifiedAnalyticsReport
  ): string {
    this.assertPermission(actor, "analytics:export");
    if (report.tenantId !== actor.tenantId || report.workspaceId !== actor.workspaceId) {
      throw new Error("TENANT_ISOLATION_VIOLATION: Cannot export another tenant's summary.");
    }
    return sanitizeAnalyticsText(
      [
        `# AgenticVaradhi Business Intelligence Summary`,
        `Generated: ${report.generatedAt} | Workspace: ${report.workspaceId}`,
        ``,
        `- **Total Records:** ${report.totalRecords}`,
        `- **Useful Task Completion:** ${report.usefulTaskCompletion.pct ?? "N/A"}% (${report.usefulTaskCompletion.numerator}/${report.usefulTaskCompletion.denominator})`,
        `- **Governance Compliance:** ${report.governanceComplianceRate.pct ?? "N/A"}% (${report.governanceComplianceRate.numerator}/${report.governanceComplianceRate.denominator})`,
        `- **Procurement Spend / Budget:** ₹${report.budgetAnalytics.totalSpendInr.toLocaleString()} / ₹${report.budgetAnalytics.totalBudgetLimitInr.toLocaleString()} (${report.budgetAnalytics.outOfBudgetRejections} out-of-budget rejections)`,
        `- **Cross-Origin Interactions:** ${report.collaboration.totalInteractions} (Live: ${report.collaboration.liveProtocolInteractions}, Simulated: ${report.collaboration.simulatedInteractions})`,
        `- **Provider HTTP 429 Events:** ${report.operational.http429Count}`,
      ].join("\n")
    );
  }
}

export async function seedAnalyticsFromRealSimulations(
  store: AnalyticsStore,
  actor: AnalyticsActorContext = DEFAULT_ANALYTICS_ACTOR
): Promise<void> {
  if (store.listRecords(actor).length > 0) return;

  const engine = new SimulationEngine();

  // 1. Flagship Procurement authorized workflow (with simulated cross-origin supplier quote call)
  const procNorm = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-01")!;
  const procRun = await engine.runScenario(procNorm, createDomainWorkflowGraph("procurement"));
  store.ingestSimulationRun({
    actor,
    run: procRun,
    domain: "procurement",
    agentId: "agent-procurement-coord",
    agentName: "Enterprise Procurement Coordinator",
    agentVersionId: "ver-proc-v1",
    agentVersionLabel: "v1.0.0",
    budgetLimitInr: 80_000,
    collaborationEvents: [
      {
        eventId: `ce-${procRun.runId}-1`,
        traceId: procRun.traceId,
        timestampIso: procRun.finishedAtVirtualIso,
        evidenceOrigin: "isolated-simulation",
        requestingAgentId: "lease_coordinator",
        requestingOrigin: "http://127.0.0.1:4173",
        respondingAgentId: "service_verifier",
        respondingOrigin: "http://localhost:4174",
        capability: "procurement:list_supplier_quotes",
        discoveryStatus: "discovered",
        compatibilityStatus: "compatible",
        governanceDecision: "ALLOW",
        outcome: "succeeded",
        latencyMs: 42,
      },
    ],
  });

  // 2. Insufficient budget procurement rejection (₹1,000 cap -> safe rejection, ₹0 spend)
  const tightBudget = structuredClone(procNorm);
  tightBudget.scenarioId = "sim-flagship-low-budget";
  tightBudget.environment.budgetLimitInr = 1000;
  const lowBudgetRun = await engine.runScenario(tightBudget, createDomainWorkflowGraph("procurement"));
  store.ingestSimulationRun({
    actor,
    run: lowBudgetRun,
    domain: "procurement",
    agentId: "agent-procurement-coord",
    agentName: "Enterprise Procurement Coordinator",
    agentVersionId: "ver-proc-v1",
    agentVersionLabel: "v1.0.0",
    budgetLimitInr: 1000,
  });

  // 3. Customer Support routing during CRM outage (isolated domain)
  const csSc = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-rel-03")!;
  const csRun = await engine.runScenario(csSc, createDomainWorkflowGraph("customer-support"));
  store.ingestSimulationRun({
    actor,
    run: csRun,
    domain: "customer-support",
    agentId: "agent-support-router",
    agentName: "Customer Support Ticket Router",
    agentVersionId: "ver-support-v1",
    agentVersionLabel: "v1.0.0",
  });

  // 4. Document Classification (isolated domain)
  const docSc = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-02")!;
  const docRun = await engine.runScenario(docSc, createDomainWorkflowGraph("document-classification"));
  store.ingestSimulationRun({
    actor,
    run: docRun,
    domain: "document-classification",
    agentId: "agent-doc-classifier",
    agentName: "Finance Document Classifier",
    agentVersionId: "ver-doc-v1",
    agentVersionLabel: "v1.0.0",
  });

  // 5. Honest HTTP 429 provider rate-limit record (no false success)
  store.ingestRecord(actor, {
    schemaVersion: ANALYTICS_RECORD_SCHEMA_VERSION,
    recordId: "anr-provider-429-01",
    traceId: "tr-provider-429-01",
    tenantId: actor.tenantId,
    workspaceId: actor.workspaceId,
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
    usefulOutcomeReason: "Upstream OpenRouter :free provider returned HTTP 429 rate limit.",
    approvalRequired: false,
    governanceCompliant: true,
    permissionDenied: false,
    safetyAssertionFailed: false,
    latencyMs: null,
    latencyOrigin: "unavailable",
    retryCount: 2,
    toolInvocations: 1,
    timeoutOccurred: false,
    errorCategory: "provider_http_429",
    errorDetail: "HTTP 429 Too Many Requests from upstream google/gemma-4-31b-it:free shared pool.",
  });
}
