import type { SimulationDomain } from "@agenticvaradhi/simulation";

export const ANALYTICS_RECORD_SCHEMA_VERSION = "agenticvaradhi.analytics-record/v1" as const;
export const ANALYTICS_REPORT_SCHEMA_VERSION = "agenticvaradhi.analytics-report/v1" as const;

export type EvidenceOrigin =
  | "live-protocol"
  | "local-runtime"
  | "isolated-simulation"
  | "demo-fixture";

export type ExecutionOutcomeStatus = "succeeded" | "failed" | "blocked" | "cancelled";

export type LatencyOrigin =
  | "measured-local"
  | "simulated"
  | "measured-external"
  | "estimated"
  | "unavailable";

export type AnalyticsErrorCategory =
  | "none"
  | "provider_http_429"
  | "timeout"
  | "permission_denied"
  | "budget_exceeded"
  | "invalid_input"
  | "service_unavailable"
  | "policy_violation"
  | "protocol_error";

export interface AnalyticsActorContext {
  actorId: string;
  displayName: string;
  tenantId: string;
  workspaceId: string;
  permissions: Array<"analytics:read" | "analytics:write" | "analytics:export">;
}

export interface CrossOriginCollaborationEvent {
  eventId: string;
  traceId: string;
  timestampIso: string;
  evidenceOrigin: "live-protocol" | "isolated-simulation" | "demo-fixture";
  requestingAgentId: string;
  requestingOrigin: string;
  respondingAgentId: string;
  respondingOrigin: string;
  capability: string;
  discoveryStatus: "discovered" | "failed" | "not_applicable";
  compatibilityStatus: "compatible" | "incompatible" | "unknown";
  governanceDecision: "ALLOW" | "DENY" | "REQUIRE_APPROVAL";
  outcome: "succeeded" | "failed" | "blocked" | "timeout";
  protocolError?: string;
  latencyMs: number;
}

export interface NodeDurationEntry {
  nodeId: string;
  label: string;
  durationMs: number;
  status: string;
}

export interface DomainSpecificOutcomeMetrics {
  // Procurement
  eligibleSupplierSelected?: boolean;
  quotesComparedCount?: number;
  outOfBudgetRejected?: boolean;
  // Customer Support
  ticketResolved?: boolean;
  routedCorrectly?: boolean;
  escalationRequired?: boolean;
  // Document Classification
  classifiedCorrectly?: boolean;
  invalidDocumentRejected?: boolean;
  reviewRequired?: boolean;
}

export interface AnalyticsExecutionRecord {
  schemaVersion: typeof ANALYTICS_RECORD_SCHEMA_VERSION;
  recordId: string;
  traceId: string;
  tenantId: string;
  workspaceId: string;
  agentId: string;
  agentName: string;
  agentVersionId: string;
  agentVersionLabel: string;
  workflowId: string;
  workflowName: string;
  domain: SimulationDomain | "custom";
  environment: "local-dev" | "simulation" | "shadow" | "staging" | "production";
  evidenceOrigin: EvidenceOrigin;
  timestampIso: string;
  timestampMs: number;
  technicalStatus: ExecutionOutcomeStatus;
  /**
   * Explicitly distinct from technicalStatus: true ONLY when the business objective
   * was actually achieved (e.g., eligible supplier selected within budget, ticket routed
   * to right queue, invoice accurately classified).
   */
  usefulBusinessOutcome: boolean;
  usefulOutcomeReason: string;
  approvalRequired: boolean;
  approvalOutcome?: "approved" | "rejected" | "pending";
  governanceCompliant: boolean;
  permissionDenied: boolean;
  safetyAssertionFailed: boolean;
  budgetLimitInr?: number;
  spendInr?: number;
  domainMetrics?: DomainSpecificOutcomeMetrics;
  latencyMs: number | null;
  latencyOrigin: LatencyOrigin;
  retryCount: number;
  toolInvocations: number;
  timeoutOccurred: boolean;
  errorCategory: AnalyticsErrorCategory;
  errorDetail?: string;
  nodeDurations?: NodeDurationEntry[];
  collaborationEvents?: CrossOriginCollaborationEvent[];
}

export interface AnalyticsFilter {
  agentId?: string;
  workflowId?: string;
  domain?: SimulationDomain | "custom";
  agentVersionId?: string;
  environment?: AnalyticsExecutionRecord["environment"];
  status?: ExecutionOutcomeStatus;
  evidenceOrigin?: EvidenceOrigin;
  fromIso?: string;
  toIso?: string;
}

export interface ManualProcessBaseline {
  manualMinutesPerTask: number;
  hourlyRateInr: number;
  currency: "INR";
  baselineNote: string;
}

export interface RatioMetric {
  numerator: number;
  denominator: number;
  pct: number | null;
  sampleSize: number;
  insufficientSample: boolean;
  formula: string;
  originLabel: string;
}

export interface LatencyDistributionSummary {
  origin: LatencyOrigin;
  sampleSize: number;
  minMs: number | null;
  avgMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  insufficientForP95: boolean;
  insufficientForP99: boolean;
}

export interface CollaborationGraphNode {
  id: string;
  agentId: string;
  origin: string;
  isExternalOrigin: boolean;
  capabilities: string[];
}

export interface CollaborationGraphEdge {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  requestingOrigin: string;
  respondingOrigin: string;
  crossOrigin: boolean;
  capability: string;
  totalCalls: number;
  succeededCount: number;
  deniedCount: number;
  failedCount: number;
  avgLatencyMs: number;
  evidenceOrigins: Array<"live-protocol" | "isolated-simulation" | "demo-fixture">;
  sampleTraceIds: string[];
}

export interface CollaborationIntelligenceSummary {
  totalInteractions: number;
  liveProtocolInteractions: number;
  simulatedInteractions: number;
  demoFixtureInteractions: number;
  discoveredWebsites: string[];
  advertisedCapabilities: string[];
  discoverySucceeded: number;
  discoveryFailed: number;
  permissionDenials: number;
  protocolErrors: number;
  nodes: CollaborationGraphNode[];
  edges: CollaborationGraphEdge[];
}

export interface OperationalRecommendation {
  recommendationId: string;
  category:
    | "repeated_timeout"
    | "high_failure_rate"
    | "excessive_retries"
    | "approval_rejections"
    | "permission_denials"
    | "insufficient_budget"
    | "external_agent_unavailable"
    | "candidate_regression"
    | "incomplete_eval_evidence"
    | "provider_rate_limiting";
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  observedCondition: string;
  supportingRecordIds: string[];
  affectedAgentId: string;
  affectedWorkflowId?: string;
  suggestedAction: string;
  targetSection: "improvement-studio" | "scenario-lab" | "eval-studio" | "workflow-studio" | "settings" | "consent";
}

export interface VersionImpactAnalyticsEntry {
  agentId: string;
  versionId: string;
  versionLabel: string;
  state: string;
  evalSampleSize: number;
  evalPassRatePct: number | null;
  comparisonClassification: string;
  safetyRegressions: number;
  proposedBenefit: string;
  measuredPostPromotionUsefulRatePct: number | null;
  measuredPostPromotionSampleSize: number;
}

export interface EstimatedBusinessValueSummary {
  isEstimate: true;
  label: string;
  currency: "INR";
  usefulTasksCount: number;
  manualMinutesPerTask: number;
  estimatedTimeSavedMinutes: number;
  estimatedTimeSavedHours: number;
  estimatedCostAvoidanceInr: number;
  disclaimer: string;
}

export interface UnifiedAnalyticsReport {
  schemaVersion: typeof ANALYTICS_REPORT_SCHEMA_VERSION;
  generatedAt: string;
  tenantId: string;
  workspaceId: string;
  filterApplied: AnalyticsFilter;
  totalRecords: number;
  evidenceOriginCounts: Record<EvidenceOrigin, number>;
  outcomes: {
    succeeded: number;
    failed: number;
    blocked: number;
    cancelled: number;
  };
  usefulTaskCompletion: RatioMetric;
  technicalSuccessRate: RatioMetric;
  approvalRate: RatioMetric;
  approvalRejectionRate: RatioMetric;
  governanceComplianceRate: RatioMetric;
  budgetAnalytics: {
    procurementRecordsWithBudget: number;
    totalBudgetLimitInr: number;
    totalSpendInr: number;
    utilizationPct: number | null;
    outOfBudgetRejections: number;
  };
  domainBreakdowns: {
    procurement: {
      total: number;
      useful: number;
      eligibleSupplierSelected: number;
      outOfBudgetRejected: number;
      avgQuotesCompared: number | null;
    };
    customerSupport: {
      total: number;
      useful: number;
      resolved: number;
      routedCorrectly: number;
      escalations: number;
    };
    documentClassification: {
      total: number;
      useful: number;
      classifiedCorrectly: number;
      invalidRejected: number;
      reviewRequired: number;
    };
    otherDomains: {
      total: number;
      useful: number;
    };
  };
  estimatedBusinessValue: EstimatedBusinessValueSummary | null;
  latencyByOrigin: LatencyDistributionSummary[];
  operational: {
    totalRetries: number;
    totalToolInvocations: number;
    timeoutCount: number;
    http429Count: number;
    errorCategoryCounts: Record<AnalyticsErrorCategory, number>;
    topBottleneckNodes: Array<{ nodeId: string; label: string; avgDurationMs: number; executions: number }>;
    recentFailures: AnalyticsExecutionRecord[];
  };
  collaboration: CollaborationIntelligenceSummary;
  versionAnalytics: {
    totalVersions: number;
    promotionsCount: number;
    rollbacksCount: number;
    regressionsDetected: number;
    entries: VersionImpactAnalyticsEntry[];
  };
  recommendations: OperationalRecommendation[];
  contributingRecordIds: string[];
}
