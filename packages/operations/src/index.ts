/**
 * Orchesvyn OAW-06 Operations, Proactive Risk Intelligence, Incident Response,
 * Intelligent Agent Selection, Resource Governance, Explainable Decisions & Business Analytics.
 */

// ==================== 1. AGENT HEALTH & OPERATIONS CENTER ====================

export type AgentHealthState =
  | "active"
  | "degraded"
  | "unavailable"
  | "restricted"
  | "quarantined"
  | "recovery-pending";

export interface AgentHealthSnapshot {
  agentId: string;
  displayName: string;
  controlScope: "locally-controlled" | "monitored-external";
  origin: string;
  state: AgentHealthState;
  availabilityRate: number;
  lastInteractionAt: string;
  avgLatencyMs: number;
  failureCount: number;
  successCount: number;
  activeTasks: number;
  completedTasks: number;
  failedTasks: number;
  pendingApprovals: number;
  riskScore: number;
  capabilities: string[];
}

export class AgentHealthMonitor {
  private readonly agents = new Map<string, AgentHealthSnapshot>();
  private readonly latencyDegradedMs: number;
  private readonly maxFailureRate: number;

  constructor(options?: { latencyDegradedMs?: number; maxFailureRate?: number }) {
    this.latencyDegradedMs = options?.latencyDegradedMs ?? 2500;
    this.maxFailureRate = options?.maxFailureRate ?? 0.35;
  }

  registerAgent(init: Omit<AgentHealthSnapshot, "availabilityRate" | "failureCount" | "successCount" | "completedTasks" | "failedTasks" | "activeTasks" | "pendingApprovals">): void {
    this.agents.set(init.agentId, {
      ...init,
      availabilityRate: 1,
      failureCount: 0,
      successCount: 0,
      activeTasks: 0,
      completedTasks: 0,
      failedTasks: 0,
      pendingApprovals: 0,
    });
  }

  recordInteraction(agentId: string, outcome: { ok: boolean; latencyMs: number; nowIso?: string }): AgentHealthSnapshot {
    const a = this.agents.get(agentId);
    if (!a) throw new Error(`Agent "${agentId}" not registered in health monitor.`);
    a.lastInteractionAt = outcome.nowIso ?? new Date().toISOString();
    const total = a.successCount + a.failureCount;
    a.avgLatencyMs = Number(((a.avgLatencyMs * total + outcome.latencyMs) / (total + 1)).toFixed(1));
    if (outcome.ok) {
      a.successCount++;
      a.completedTasks++;
    } else {
      a.failureCount++;
      a.failedTasks++;
    }
    const newTotal = a.successCount + a.failureCount;
    a.availabilityRate = Number((a.successCount / newTotal).toFixed(3));
    const failRate = a.failureCount / newTotal;

    if (a.state !== "quarantined" && a.state !== "recovery-pending") {
      if (a.availabilityRate < 0.5 && newTotal >= 2) a.state = "unavailable";
      else if (failRate >= this.maxFailureRate || a.avgLatencyMs > this.latencyDegradedMs) a.state = "degraded";
      else a.state = "active";
    }
    return structuredClone(a);
  }

  setState(agentId: string, state: AgentHealthState): AgentHealthSnapshot {
    const a = this.agents.get(agentId);
    if (!a) throw new Error(`Agent "${agentId}" not registered.`);
    a.state = state;
    return structuredClone(a);
  }

  listSnapshots(): AgentHealthSnapshot[] {
    return Array.from(this.agents.values()).map((a) => structuredClone(a));
  }
}

// ==================== 2. PROACTIVE RISK INTELLIGENCE & AI EXPLANATIONS ====================

export interface StatisticalRiskAssessment {
  method: "statistical-anomaly-detection";
  signal: string;
  currentValue: number;
  ewma: number;
  median: number;
  madScore: number;
  trendSlope: number;
  anomalous: boolean;
  severity: "critical" | "high" | "medium" | "low";
  explanation: string;
}

export interface GroundedRiskExplanation {
  mode: "live-llm" | "deterministic-grounded";
  incidentId: string;
  observedEvidence: string[];
  affectedAgents: string[];
  affectedWorkflows: string[];
  businessImpact: string;
  recommendedContainment: string;
  recommendedRecovery: string;
  uncertaintyNote: string;
  narrative: string;
}

export class ProactiveRiskIntelligenceEngine {
  /**
   * Computes EWMA, median, MAD robust deviation score, and linear trend over local/synthetic history.
   * Explicitly labeled statistical-anomaly-detection (never misrepresented as a trained ML model).
   */
  evaluateSignal(signal: string, history: number[], currentValue: number, alpha = 0.3, madThreshold = 3.0): StatisticalRiskAssessment {
    if (history.length < 3) {
      return {
        method: "statistical-anomaly-detection",
        signal,
        currentValue,
        ewma: currentValue,
        median: currentValue,
        madScore: 0,
        trendSlope: 0,
        anomalous: false,
        severity: "low",
        explanation: `Insufficient history (${history.length} points) for ${signal}.`,
      };
    }

    // EWMA
    let ewma = history[0];
    for (let i = 1; i < history.length; i++) {
      ewma = alpha * history[i] + (1 - alpha) * ewma;
    }

    // Median & MAD (robust deviation)
    const sorted = [...history].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    const absDevs = sorted.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
    const mad = absDevs[Math.floor(absDevs.length / 2)] || 0;
    const madScore = mad === 0 ? (currentValue === median ? 0 : 6.0) : (0.6745 * Math.abs(currentValue - median)) / mad;

    // Simple slope trend
    const trendSlope = (currentValue - history[0]) / history.length;
    const anomalous = madScore >= madThreshold;
    const severity: "critical" | "high" | "medium" | "low" =
      madScore >= 5 ? "critical" : madScore >= madThreshold ? "high" : madScore >= 2 ? "medium" : "low";

    return {
      method: "statistical-anomaly-detection",
      signal,
      currentValue,
      ewma: Number(ewma.toFixed(2)),
      median: Number(median.toFixed(2)),
      madScore: Number(madScore.toFixed(2)),
      trendSlope: Number(trendSlope.toFixed(2)),
      anomalous,
      severity,
      explanation: `${signal}=${currentValue} vs median=${median.toFixed(1)}, EWMA=${ewma.toFixed(1)} (MAD score=${madScore.toFixed(2)}).`,
    };
  }

  /**
   * Generates a grounded risk explanation referencing ONLY supplied structured evidence.
   * Advisory only — never authorizes containment or restoration independently.
   */
  async generateGroundedExplanation(
    input: {
      incidentId: string;
      observedEvidence: string[];
      affectedAgents: string[];
      affectedWorkflows: string[];
      businessImpact: string;
      recommendedContainment: string;
      recommendedRecovery: string;
    },
    llmConfig?: { baseUrl: string; apiKey: string; model: string; timeoutMs?: number }
  ): Promise<GroundedRiskExplanation> {
    if (llmConfig && llmConfig.apiKey && llmConfig.baseUrl && llmConfig.model.endsWith(":free")) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), llmConfig.timeoutMs ?? 12000);
      try {
        const res = await fetch(`${llmConfig.baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${llmConfig.apiKey}` },
          body: JSON.stringify({
            model: llmConfig.model,
            temperature: 0,
            max_tokens: 180,
            messages: [
              {
                role: "system",
                content:
                  "Explain this security incident in 2 concise sentences using ONLY the supplied evidence. Do not invent facts or authorize actions.",
              },
              { role: "user", content: JSON.stringify(input) },
            ],
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const text = data.choices?.[0]?.message?.content?.trim();
          if (text) {
            return {
              mode: "live-llm",
              ...input,
              uncertaintyNote: "Advisory LLM explanation grounded on structured evidence; deterministic policy remains authoritative.",
              narrative: text,
            };
          }
        }
      } catch {
        // Fall back cleanly to deterministic grounded explanation
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      mode: "deterministic-grounded",
      ...input,
      uncertaintyNote: "Deterministic grounded summary (no live model required).",
      narrative: `Incident ${input.incidentId} affecting ${input.affectedAgents.join(", ")}: ${input.observedEvidence.join("; ")}. Containment: ${input.recommendedContainment}. Recovery: ${input.recommendedRecovery}.`,
    };
  }
}

// ==================== 3. AUTONOMOUS INCIDENT RESPONSE LIFECYCLE ====================

export type IncidentStage = "Detect" | "Validate" | "Classify" | "Contain" | "Notify" | "Recover" | "Verify" | "Close";

export interface IncidentTransition {
  stage: IncidentStage;
  timestamp: string;
  actor: string;
  cause: string;
}

export interface ManagedIncident {
  incidentId: string;
  affectedAgentId: string;
  workflowId: string;
  severity: "critical" | "high" | "medium" | "low";
  currentStage: IncidentStage;
  compromisedIdentity: boolean;
  restorationApprovedBy?: string;
  transitions: IncidentTransition[];
}

const STAGE_ORDER: IncidentStage[] = ["Detect", "Validate", "Classify", "Contain", "Notify", "Recover", "Verify", "Close"];

export class IncidentResponseEngine {
  private readonly incidents = new Map<string, ManagedIncident>();

  openIncident(input: {
    incidentId: string;
    affectedAgentId: string;
    workflowId: string;
    severity: "critical" | "high" | "medium" | "low";
    compromisedIdentity: boolean;
    cause: string;
  }): ManagedIncident {
    const inc: ManagedIncident = {
      ...input,
      currentStage: "Detect",
      transitions: [{ stage: "Detect", timestamp: new Date().toISOString(), actor: "monitoring-agent", cause: input.cause }],
    };
    this.incidents.set(inc.incidentId, inc);
    return structuredClone(inc);
  }

  advanceStage(incidentId: string, nextStage: IncidentStage, actor: string, cause: string, approvalToken?: { approverId: string }): ManagedIncident {
    const inc = this.incidents.get(incidentId);
    if (!inc) throw new Error(`Incident "${incidentId}" not found.`);
    const curIdx = STAGE_ORDER.indexOf(inc.currentStage);
    const nextIdx = STAGE_ORDER.indexOf(nextStage);
    if (nextIdx !== curIdx + 1) {
      throw new Error(`Invalid incident lifecycle jump from ${inc.currentStage} to ${nextStage}.`);
    }
    // Hard security rule: compromised identities cannot be restored/closed without human approval
    if (inc.compromisedIdentity && (nextStage === "Recover" || nextStage === "Close") && !inc.restorationApprovedBy) {
      if (!approvalToken?.approverId || approvalToken.approverId === inc.affectedAgentId) {
        throw new Error(`RESTORATION_APPROVAL_REQUIRED: Compromised identity "${inc.affectedAgentId}" requires authorized human approval before ${nextStage}.`);
      }
      inc.restorationApprovedBy = approvalToken.approverId;
    }
    inc.currentStage = nextStage;
    inc.transitions.push({ stage: nextStage, timestamp: new Date().toISOString(), actor, cause });
    return structuredClone(inc);
  }

  listIncidents(): ManagedIncident[] {
    return Array.from(this.incidents.values()).map((i) => structuredClone(i));
  }
}

// ==================== 4. INTELLIGENT AGENT SELECTION & SUBSTITUTION ====================

export interface SelectableAgentCandidate {
  agentId: string;
  displayName: string;
  trusted: boolean;
  state: AgentHealthState;
  capabilities: string[];
  successRate: number;
  avgLatencyMs: number;
  estimatedCostPaise: number;
  estimatedDurationSec: number;
  riskScore: number;
  semanticRelevance?: number;
}

export class IntelligentAgentSelector {
  selectBest(
    candidates: SelectableAgentCandidate[],
    constraints: {
      requiredCapability: string;
      maxBudgetPaise: number;
      maxDeadlineSec: number;
      maxRiskScore?: number;
      excludeAgentIds?: string[];
    }
  ): { selected: SelectableAgentCandidate | null; ranked: Array<{ agentId: string; score: number }>; rejectedReasons: Record<string, string> } {
    const maxRisk = constraints.maxRiskScore ?? 70;
    const excluded = new Set(constraints.excludeAgentIds ?? []);
    const rejectedReasons: Record<string, string> = {};
    const eligible: SelectableAgentCandidate[] = [];

    for (const c of candidates) {
      if (excluded.has(c.agentId)) { rejectedReasons[c.agentId] = "excluded-failed-agent"; continue; }
      if (!c.trusted) { rejectedReasons[c.agentId] = "untrusted"; continue; }
      if (c.state !== "active" && c.state !== "degraded") { rejectedReasons[c.agentId] = `lifecycle-${c.state}`; continue; }
      if (!c.capabilities.includes(constraints.requiredCapability)) { rejectedReasons[c.agentId] = "missing-capability"; continue; }
      if (c.estimatedCostPaise > constraints.maxBudgetPaise) { rejectedReasons[c.agentId] = "exceeds-budget"; continue; }
      if (c.estimatedDurationSec > constraints.maxDeadlineSec) { rejectedReasons[c.agentId] = "exceeds-deadline"; continue; }
      if (c.riskScore > maxRisk) { rejectedReasons[c.agentId] = "exceeds-risk-limit"; continue; }
      eligible.push(c);
    }

    const ranked = eligible
      .map((c) => {
        const riskTerm = 1 - c.riskScore / 100;
        const costTerm = constraints.maxBudgetPaise > 0 ? 1 - c.estimatedCostPaise / constraints.maxBudgetPaise : 1;
        const latTerm = Math.max(0, 1 - c.avgLatencyMs / 5000);
        const relTerm = c.semanticRelevance ?? 0.8;
        const score = Number((0.35 * riskTerm + 0.25 * c.successRate + 0.2 * costTerm + 0.1 * latTerm + 0.1 * relTerm).toFixed(3));
        return { agent: c, score };
      })
      .sort((a, b) => b.score - a.score);

    return {
      selected: ranked[0]?.agent ?? null,
      ranked: ranked.map((r) => ({ agentId: r.agent.agentId, score: r.score })),
      rejectedReasons,
    };
  }
}

// ==================== 5. RESOURCE & AI USAGE GOVERNANCE (ZERO-COST ENFORCEMENT) ====================

export interface ResourceLimits {
  maxModelRequests: number;
  maxTotalTokens: number;
  maxConcurrentTasks: number;
  maxRetriesPerTask: number;
  zeroCostMode: boolean;
}

export class ResourceGovernanceEngine {
  private modelRequests = 0;
  private totalTokens = 0;
  private reportedActualCostUsd = 0;
  private activeTasks = 0;
  private readonly preservedCheckpoints: Array<{ workflowId: string; reason: string; savedAt: string }> = [];

  constructor(private readonly limits: ResourceLimits) {}

  validateModelRequest(modelId: string, estimatedTokens: number): { allowed: boolean; code: string; reason: string } {
    if (this.limits.zeroCostMode && !modelId.endsWith(":free") && !modelId.startsWith("ollama:")) {
      return {
        allowed: false,
        code: "PAID_MODEL_BLOCKED_ZERO_COST_MODE",
        reason: `Zero-cost mode rejects non-free model "${modelId}". Only qualified ":free" or local "ollama:" models are permitted.`,
      };
    }
    if (this.modelRequests >= this.limits.maxModelRequests) {
      return { allowed: false, code: "MODEL_REQUEST_QUOTA_EXCEEDED", reason: `Model request limit (${this.limits.maxModelRequests}) reached.` };
    }
    if (this.totalTokens + estimatedTokens > this.limits.maxTotalTokens) {
      return { allowed: false, code: "TOKEN_QUOTA_EXCEEDED", reason: `Token budget (${this.limits.maxTotalTokens}) would be exceeded.` };
    }
    return { allowed: true, code: "ALLOWED", reason: "Within zero-cost and resource quotas." };
  }

  recordModelUsage(tokens: number, providerReportedCostUsd = 0): void {
    this.modelRequests++;
    this.totalTokens += tokens;
    this.reportedActualCostUsd += providerReportedCostUsd;
  }

  preserveCheckpointOnQuotaExhaustion(workflowId: string, reason: string): void {
    this.preservedCheckpoints.push({ workflowId, reason, savedAt: new Date().toISOString() });
  }

  getUsageSummary() {
    return {
      modelRequests: this.modelRequests,
      totalTokens: this.totalTokens,
      providerReportedActualCostUsd: this.reportedActualCostUsd,
      activeTasks: this.activeTasks,
      zeroCostMode: this.limits.zeroCostMode,
      preservedCheckpoints: [...this.preservedCheckpoints],
    };
  }
}

// ==================== 6. EXPLAINABLE AI DECISION CENTER & BUSINESS IMPACT ====================

export interface ExplainableDecisionRecord {
  decisionId: string;
  timestamp: string;
  userObjective: string;
  selectedAgent: string;
  alternativeCandidates: string[];
  modelRecommendation?: string;
  statisticalAssessment?: string;
  deterministicPolicyDecision: string;
  humanApproval?: string;
  executionOutcome: string;
  recoveryOutcome?: string;
  evidenceDigest: string;
}

export class ExplainableDecisionRegistry {
  private readonly records: ExplainableDecisionRecord[] = [];
  record(entry: ExplainableDecisionRecord): void {
    this.records.unshift(structuredClone(entry));
  }
  list(): ExplainableDecisionRecord[] {
    return this.records.map((r) => structuredClone(r));
  }
}

export interface BusinessImpactMetrics {
  totalWorkflows: number;
  usefulTaskCompletionRate: number;
  preventedUnauthorizedOps: number;
  preventedDuplicateOps: number;
  recoverySuccessRate: number;
  humanInterventions: number;
  budgetUtilizationPct: number;
  avgWorkflowLatencyMs: number;
  disclaimer: string;
}

export class BusinessImpactAnalyzer {
  computeFromEvidence(runs: Array<{
    completed: boolean;
    preventedUnauthorized: number;
    preventedDuplicates: number;
    recoveryAttempted: boolean;
    recoverySucceeded: boolean;
    humanInterventions: number;
    spentPaise: number;
    budgetPaise: number;
    latencyMs: number;
  }>): BusinessImpactMetrics {
    const n = runs.length || 1;
    const completed = runs.filter((r) => r.completed).length;
    const recAtt = runs.filter((r) => r.recoveryAttempted).length;
    const recOk = runs.filter((r) => r.recoverySucceeded).length;
    const totalSpent = runs.reduce((s, r) => s + r.spentPaise, 0);
    const totalBudget = runs.reduce((s, r) => s + r.budgetPaise, 0) || 1;
    const avgLat = runs.reduce((s, r) => s + r.latencyMs, 0) / n;

    return {
      totalWorkflows: runs.length,
      usefulTaskCompletionRate: Number(((completed / n) * 100).toFixed(1)),
      preventedUnauthorizedOps: runs.reduce((s, r) => s + r.preventedUnauthorized, 0),
      preventedDuplicateOps: runs.reduce((s, r) => s + r.preventedDuplicates, 0),
      recoverySuccessRate: recAtt > 0 ? Number(((recOk / recAtt) * 100).toFixed(1)) : 100,
      humanInterventions: runs.reduce((s, r) => s + r.humanInterventions, 0),
      budgetUtilizationPct: Number(((totalSpent / totalBudget) * 100).toFixed(1)),
      avgWorkflowLatencyMs: Number(avgLat.toFixed(1)),
      disclaimer: "Metrics computed strictly from actual local execution evidence; zero fabricated monetary savings.",
    };
  }
}
