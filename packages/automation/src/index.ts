export type AutomationEventType =
  | "high-risk-request"
  | "unauthorized-operation"
  | "excessive-permissions"
  | "risk-increase"
  | "agent-paused"
  | "approval-expired"
  | "policy-violation"
  | "spending-limit-violation"
  // OAW-04 Incident Containment Triggers
  | "replay-attempt"
  | "repeated-replay-attempts"
  | "parent-lease-revoked"
  | "consent-withdrawn"
  | "shared-budget-exhausted"
  | "signing-key-revoked"
  | "agent-quarantined"
  | "stale-revocation-state"
  | "authority-unavailable"
  | "emergency-suspension"
  | "repeated-invalid-signatures"
  | "budget-reservation-expired"
  // OAW-06 Intelligent Business & Operational Triggers (15 new)
  | "agent-availability-degraded"
  | "agent-latency-degraded"
  | "repeated-model-validation-failure"
  | "suspicious-capability-combination"
  | "unexpected-resource-consumption"
  | "model-provider-unavailable"
  | "free-quota-exhausted"
  | "workflow-deadline-risk"
  | "alternative-agent-needed"
  | "authorization-expiring-soon"
  | "task-reassignment-required"
  | "abnormal-budget-reservation"
  | "pending-approval-overdue"
  | "workflow-failure-recoverable"
  | "scheduled-outcome-report"
  // OAW-07 Ecosystem & Integration Triggers (10 new -> 45 total)
  | "new-agent-discovered"
  | "agent-metadata-changed"
  | "capability-version-changed"
  | "integration-health-degraded"
  | "compatibility-check-failed"
  | "trust-passport-expiring"
  | "cross-org-trust-withdrawn"
  | "org-policy-conflict"
  | "provider-availability-changed"
  | "eligible-integration-substitution";

export type PermittedAutomationAction =
  | "require-approval"
  | "emit-security-alert"
  | "trigger-attenuation"
  | "restrict-lease-duration"
  | "deny-new-operations"
  | "block-execution"
  | "local-quarantine-agent"
  | "emit-escalation-event"
  // OAW-04 Containment Actions
  | "reject-replay-and-alert"
  | "trigger-quarantine-evaluation"
  | "cascade-invalidate-descendants"
  | "block-subsequent-actions"
  | "suspend-purchase-execution"
  | "restrict-key-authorizations"
  | "block-new-lease-issuance"
  | "deny-stale-protected-op"
  | "suspend-sensitive-execution"
  | "restrict-managed-services"
  | "release-expired-reservation"
  // OAW-06 Intelligent Operations & Recovery Actions
  | "mark-agent-degraded-and-alert"
  | "throttle-agent-concurrency"
  | "fallback-to-deterministic-mode"
  | "flag-capability-combination-review"
  | "cap-resource-consumption"
  | "activate-provider-failover"
  | "preserve-checkpoint-and-notify"
  | "prioritize-workflow-or-reassign"
  | "select-alternative-agent"
  | "request-fresh-authorization"
  | "reassign-task-with-fresh-lease"
  | "audit-and-hold-budget-reservations"
  | "escalate-pending-approval"
  | "initiate-aclr-recovery"
  | "emit-business-outcome-summary"
  // OAW-07 Ecosystem & Integration Actions
  | "queue-agent-onboarding-review"
  | "revalidate-agent-metadata"
  | "verify-capability-schema-compat"
  | "open-integration-circuit-breaker"
  | "quarantine-incompatible-agent"
  | "request-passport-renewal"
  | "revoke-cross-org-leases"
  | "hold-conflicting-org-workflow"
  | "reroute-to-healthy-free-provider"
  | "substitute-eligible-integration";

const ALLOWED_ACTIONS = new Set<string>([
  "require-approval",
  "emit-security-alert",
  "trigger-attenuation",
  "restrict-lease-duration",
  "deny-new-operations",
  "block-execution",
  "local-quarantine-agent",
  "emit-escalation-event",
  "reject-replay-and-alert",
  "trigger-quarantine-evaluation",
  "cascade-invalidate-descendants",
  "block-subsequent-actions",
  "suspend-purchase-execution",
  "restrict-key-authorizations",
  "block-new-lease-issuance",
  "deny-stale-protected-op",
  "suspend-sensitive-execution",
  "restrict-managed-services",
  "release-expired-reservation",
  "mark-agent-degraded-and-alert",
  "throttle-agent-concurrency",
  "fallback-to-deterministic-mode",
  "flag-capability-combination-review",
  "cap-resource-consumption",
  "activate-provider-failover",
  "preserve-checkpoint-and-notify",
  "prioritize-workflow-or-reassign",
  "select-alternative-agent",
  "request-fresh-authorization",
  "reassign-task-with-fresh-lease",
  "audit-and-hold-budget-reservations",
  "escalate-pending-approval",
  "initiate-aclr-recovery",
  "emit-business-outcome-summary",
  "queue-agent-onboarding-review",
  "revalidate-agent-metadata",
  "verify-capability-schema-compat",
  "open-integration-circuit-breaker",
  "quarantine-incompatible-agent",
  "request-passport-renewal",
  "revoke-cross-org-leases",
  "hold-conflicting-org-workflow",
  "reroute-to-healthy-free-provider",
  "substitute-eligible-integration",
]);

export interface AutomationEvent {
  eventId: string;
  correlationId: string;
  type: AutomationEventType;
  agentId: string;
  riskScore?: number;
  violationCount?: number;
  amount?: number;
  limit?: number;
  depth?: number;
  detail: string;
}

export interface AutomationRule {
  id: string;
  version: string;
  name: string;
  trigger: AutomationEventType;
  impact: "low" | "medium" | "high";
  requiresHumanApprovalForRestore?: boolean;
  minRiskScore?: number;
  minViolationCount?: number;
  cooldownMs?: number;
  action: PermittedAutomationAction;
  enabled: boolean;
}

export interface AutomationExecutionRecord {
  eventId: string;
  correlationId: string;
  ruleId: string;
  ruleVersion: string;
  action: PermittedAutomationAction;
  executedAt: string;
  outcome: "EXECUTED" | "BLOCKED_LOOP" | "COOLDOWN_SUPPRESSED" | "REJECTED_ACTION";
  detail: string;
}

/** 35 cumulative functional automation rules (8 OAW-03 + 12 OAW-04 + 15 OAW-06) */
export const DEFAULT_AUTOMATION_RULES: AutomationRule[] = [
  // OAW-03 Core Policy Automation (01..08)
  { id: "auto-01-high-risk-approval", version: "1.0.0", name: "High-risk request requires approval", trigger: "high-risk-request", impact: "medium", minRiskScore: 50, action: "require-approval", enabled: true },
  { id: "auto-02-unauth-alert", version: "1.0.0", name: "Unauthorized operation generates security alert", trigger: "unauthorized-operation", impact: "low", action: "emit-security-alert", enabled: true },
  { id: "auto-03-excessive-atten", version: "1.0.0", name: "Excessive permissions trigger attenuation", trigger: "excessive-permissions", impact: "medium", action: "trigger-attenuation", enabled: true },
  { id: "auto-04-risk-duration", version: "1.0.0", name: "Risk increase restricts future lease duration", trigger: "risk-increase", impact: "medium", minRiskScore: 40, action: "restrict-lease-duration", enabled: true },
  { id: "auto-05-agent-pause", version: "1.0.0", name: "Agent pause denies new protected operations", trigger: "agent-paused", impact: "high", action: "deny-new-operations", enabled: true },
  { id: "auto-06-approval-expiry", version: "1.0.0", name: "Approval expiry prevents execution", trigger: "approval-expired", impact: "medium", action: "block-execution", enabled: true },
  { id: "auto-07-repeat-quarantine", version: "1.0.0", name: "Repeated policy violations trigger quarantine", trigger: "policy-violation", impact: "high", requiresHumanApprovalForRestore: true, minViolationCount: 3, action: "local-quarantine-agent", enabled: true },
  { id: "auto-08-spending-escalate", version: "1.0.0", name: "Business spending limit violation generates escalation", trigger: "spending-limit-violation", impact: "medium", action: "emit-escalation-event", enabled: true },
  // OAW-04 Incident Containment Rules (09..20)
  { id: "auto-09-replay-detect", version: "1.0.0", name: "Replay attempt detection and rejection", trigger: "replay-attempt", impact: "high", action: "reject-replay-and-alert", enabled: true },
  { id: "auto-10-repeat-replay-quarantine", version: "1.0.0", name: "Repeated replay attempts trigger quarantine evaluation", trigger: "repeated-replay-attempts", impact: "high", requiresHumanApprovalForRestore: true, minViolationCount: 2, action: "trigger-quarantine-evaluation", enabled: true },
  { id: "auto-11-parent-revocation-cascade", version: "1.0.0", name: "Parent lease revocation invalidates descendant permissions", trigger: "parent-lease-revoked", impact: "high", action: "cascade-invalidate-descendants", enabled: true },
  { id: "auto-12-consent-withdrawal", version: "1.0.0", name: "Consent withdrawal blocks subsequent protected actions", trigger: "consent-withdrawn", impact: "high", action: "block-subsequent-actions", enabled: true },
  { id: "auto-13-budget-exhaustion", version: "1.0.0", name: "Shared budget exhaustion suspends purchase execution", trigger: "shared-budget-exhausted", impact: "high", action: "suspend-purchase-execution", enabled: true },
  { id: "auto-14-key-revocation", version: "1.0.0", name: "Signing key revocation restricts affected authorizations", trigger: "signing-key-revoked", impact: "high", action: "restrict-key-authorizations", enabled: true },
  { id: "auto-15-quarantine-blocks-lease", version: "1.0.0", name: "Agent quarantine blocks new lease issuance", trigger: "agent-quarantined", impact: "high", requiresHumanApprovalForRestore: true, action: "block-new-lease-issuance", enabled: true },
  { id: "auto-16-stale-revocation", version: "1.0.0", name: "Stale revocation state triggers protected-operation denial", trigger: "stale-revocation-state", impact: "high", action: "deny-stale-protected-op", enabled: true },
  { id: "auto-17-authority-outage", version: "1.0.0", name: "Authoritative service unavailability suspends sensitive execution", trigger: "authority-unavailable", impact: "high", action: "suspend-sensitive-execution", enabled: true },
  { id: "auto-18-emergency-suspension", version: "1.0.0", name: "Emergency suspension restricts managed services", trigger: "emergency-suspension", impact: "high", requiresHumanApprovalForRestore: true, action: "restrict-managed-services", enabled: true },
  { id: "auto-19-invalid-signatures", version: "1.0.0", name: "Repeated invalid signatures trigger incident escalation", trigger: "repeated-invalid-signatures", impact: "high", minViolationCount: 3, action: "emit-escalation-event", enabled: true },
  { id: "auto-20-reservation-expiry", version: "1.0.0", name: "Expired budget reservations release unused capacity", trigger: "budget-reservation-expired", impact: "low", action: "release-expired-reservation", enabled: true },
  // OAW-06 Intelligent Business & Operational Automation Rules (21..35)
  { id: "auto-21-availability-degraded", version: "1.0.0", name: "Agent availability degradation marks degraded & alerts", trigger: "agent-availability-degraded", impact: "medium", action: "mark-agent-degraded-and-alert", enabled: true },
  { id: "auto-22-latency-degraded", version: "1.0.0", name: "Agent response latency degradation throttles concurrency", trigger: "agent-latency-degraded", impact: "low", action: "throttle-agent-concurrency", enabled: true },
  { id: "auto-23-model-validation-fail", version: "1.0.0", name: "Repeated model validation failures fall back to deterministic mode", trigger: "repeated-model-validation-failure", impact: "medium", minViolationCount: 2, action: "fallback-to-deterministic-mode", enabled: true },
  { id: "auto-24-suspicious-cap-combo", version: "1.0.0", name: "Suspicious capability combination triggers policy review", trigger: "suspicious-capability-combination", impact: "high", action: "flag-capability-combination-review", enabled: true },
  { id: "auto-25-resource-spike", version: "1.0.0", name: "Unexpected resource consumption caps agent execution", trigger: "unexpected-resource-consumption", impact: "medium", action: "cap-resource-consumption", enabled: true },
  { id: "auto-26-provider-unavailable", version: "1.0.0", name: "Model provider unavailability activates free failover", trigger: "model-provider-unavailable", impact: "medium", action: "activate-provider-failover", enabled: true },
  { id: "auto-27-free-quota-exhausted", version: "1.0.0", name: "Free quota exhaustion preserves checkpoint & blocks paid fallback", trigger: "free-quota-exhausted", impact: "high", action: "preserve-checkpoint-and-notify", enabled: true },
  { id: "auto-28-deadline-risk", version: "1.0.0", name: "Workflow deadline risk prioritizes or reassigns task", trigger: "workflow-deadline-risk", impact: "medium", action: "prioritize-workflow-or-reassign", enabled: true },
  { id: "auto-29-alt-agent-select", version: "1.0.0", name: "Alternative agent selection on primary failure", trigger: "alternative-agent-needed", impact: "medium", action: "select-alternative-agent", enabled: true },
  { id: "auto-30-expiring-authz", version: "1.0.0", name: "Expiring authorization requests fresh consent & lease", trigger: "authorization-expiring-soon", impact: "medium", action: "request-fresh-authorization", enabled: true },
  { id: "auto-31-authz-reassign", version: "1.0.0", name: "Authorization-aware task reassignment with fresh lease", trigger: "task-reassignment-required", impact: "medium", action: "reassign-task-with-fresh-lease", enabled: true },
  { id: "auto-32-abnormal-budget-res", version: "1.0.0", name: "Abnormal budget reservation pattern audits & holds", trigger: "abnormal-budget-reservation", impact: "high", action: "audit-and-hold-budget-reservations", enabled: true },
  { id: "auto-33-pending-approval-esc", version: "1.0.0", name: "Pending approval overdue escalates to secondary approver", trigger: "pending-approval-overdue", impact: "low", action: "escalate-pending-approval", enabled: true },
  { id: "auto-34-failed-wf-recovery", version: "1.0.0", name: "Failed workflow initiates ACLR recovery", trigger: "workflow-failure-recoverable", impact: "medium", action: "initiate-aclr-recovery", enabled: true },
  { id: "auto-35-outcome-reporting", version: "1.0.0", name: "Recurring business outcome reporting emits verified summary", trigger: "scheduled-outcome-report", impact: "low", action: "emit-business-outcome-summary", enabled: true },
  // OAW-07 Ecosystem & Integration Automation Rules (36..45)
  { id: "auto-36-new-agent-discovery", version: "1.0.0", name: "New agent discovery queues onboarding & provenance review", trigger: "new-agent-discovered", impact: "low", action: "queue-agent-onboarding-review", enabled: true },
  { id: "auto-37-metadata-change", version: "1.0.0", name: "Agent metadata change triggers revalidation", trigger: "agent-metadata-changed", impact: "medium", action: "revalidate-agent-metadata", enabled: true },
  { id: "auto-38-cap-version-change", version: "1.0.0", name: "Capability version change verifies schema compatibility", trigger: "capability-version-changed", impact: "medium", action: "verify-capability-schema-compat", enabled: true },
  { id: "auto-39-integration-degraded", version: "1.0.0", name: "Integration health degradation opens circuit breaker", trigger: "integration-health-degraded", impact: "high", action: "open-integration-circuit-breaker", enabled: true },
  { id: "auto-40-compat-failed", version: "1.0.0", name: "Compatibility failure quarantines incompatible agent", trigger: "compatibility-check-failed", impact: "high", action: "quarantine-incompatible-agent", enabled: true },
  { id: "auto-41-passport-expiry", version: "1.0.0", name: "Trust passport expiry requests renewal before execution", trigger: "trust-passport-expiring", impact: "medium", action: "request-passport-renewal", enabled: true },
  { id: "auto-42-trust-withdrawal", version: "1.0.0", name: "Cross-org trust withdrawal revokes active org leases", trigger: "cross-org-trust-withdrawn", impact: "high", action: "revoke-cross-org-leases", enabled: true },
  { id: "auto-43-org-policy-conflict", version: "1.0.0", name: "Organization policy conflict holds workflow for review", trigger: "org-policy-conflict", impact: "high", action: "hold-conflicting-org-workflow", enabled: true },
  { id: "auto-44-provider-change", version: "1.0.0", name: "Provider availability change reroutes to healthy free provider", trigger: "provider-availability-changed", impact: "medium", action: "reroute-to-healthy-free-provider", enabled: true },
  { id: "auto-45-integration-sub", version: "1.0.0", name: "Automatic eligible integration substitution on outage", trigger: "eligible-integration-substitution", impact: "medium", action: "substitute-eligible-integration", enabled: true },
];

export type AutomationTriggerMode = "event" | "schedule" | "threshold" | "lifecycle" | "manual";

export interface VersionedAutomationDefinition {
  schemaVersion: "orchesvyn.automation/v1";
  id: string;
  name: string;
  triggerMode: AutomationTriggerMode;
  trigger: AutomationEventType;
  scheduleCron?: string;
  conditions: { minRiskScore?: number; minViolationCount?: number; maxBudgetInr?: number };
  action: PermittedAutomationAction;
  requiredCapabilities: string[];
  requiresApproval: boolean;
  maxExecutionsPerHour: number;
  retryPolicy: { maxRetries: number; backoffMs: number };
  notificationSeverity: "critical" | "high" | "medium" | "low";
  recoveryEnabled: boolean;
  approvalStatus: "proposed" | "approved" | "rejected";
  approvedBy?: string;
  proposedFromNaturalLanguage?: string;
}

/**
 * Intelligent Automation Studio Builder:
 * Converts natural-language automation intent into a validated versioned definition.
 * Material automation definitions start as "proposed" and require explicit user approval before activation.
 */
export class IntelligentAutomationBuilder {
  proposeFromNaturalLanguage(prompt: string): VersionedAutomationDefinition {
    const lower = prompt.toLowerCase();
    let trigger: AutomationEventType = "workflow-failure-recoverable";
    let action: PermittedAutomationAction = "initiate-aclr-recovery";
    let triggerMode: AutomationTriggerMode = "event";
    let severity: "critical" | "high" | "medium" | "low" = "medium";

    if (lower.includes("quota") || lower.includes("rate limit")) {
      trigger = "free-quota-exhausted";
      action = "preserve-checkpoint-and-notify";
      severity = "high";
    } else if (lower.includes("deadline")) {
      trigger = "workflow-deadline-risk";
      action = "prioritize-workflow-or-reassign";
      triggerMode = "threshold";
      severity = "high";
    } else if (lower.includes("latency") || lower.includes("slow")) {
      trigger = "agent-latency-degraded";
      action = "throttle-agent-concurrency";
      triggerMode = "threshold";
    } else if (lower.includes("summary") || lower.includes("report") || lower.includes("daily")) {
      trigger = "scheduled-outcome-report";
      action = "emit-business-outcome-summary";
      triggerMode = "schedule";
      severity = "low";
    } else if (lower.includes("budget")) {
      trigger = "abnormal-budget-reservation";
      action = "audit-and-hold-budget-reservations";
      triggerMode = "threshold";
      severity = "high";
    }

    return {
      schemaVersion: "orchesvyn.automation/v1",
      id: `auto-custom-${Date.now().toString(36)}`,
      name: prompt.trim().slice(0, 68),
      triggerMode,
      trigger,
      scheduleCron: triggerMode === "schedule" ? "0 9 * * *" : undefined,
      conditions: { minRiskScore: severity === "high" ? 50 : undefined },
      action,
      requiredCapabilities: ["attestlease:procurement:operations"],
      requiresApproval: severity === "high",
      maxExecutionsPerHour: 20,
      retryPolicy: { maxRetries: 2, backoffMs: 1000 },
      notificationSeverity: severity,
      recoveryEnabled: true,
      approvalStatus: "proposed",
      proposedFromNaturalLanguage: prompt,
    };
  }

  approveDefinition(def: VersionedAutomationDefinition, approverId: string): AutomationRule {
    if (!ALLOWED_ACTIONS.has(def.action)) {
      throw new Error(`Unauthorized automation action "${def.action}".`);
    }
    if (!approverId.trim()) {
      throw new Error("Approver identity is required to activate an automation rule.");
    }
    def.approvalStatus = "approved";
    def.approvedBy = approverId;
    return {
      id: def.id,
      version: "1.0.0",
      name: def.name,
      trigger: def.trigger,
      impact: def.notificationSeverity === "critical" || def.notificationSeverity === "high" ? "high" : "medium",
      minRiskScore: def.conditions.minRiskScore,
      minViolationCount: def.conditions.minViolationCount,
      cooldownMs: 5000,
      action: def.action,
      enabled: true,
    };
  }
}

export class PolicyAutomationEngine {
  private readonly rules: AutomationRule[];
  private readonly history: AutomationExecutionRecord[] = [];
  private readonly processedEventIds = new Set<string>();
  private readonly lastRunByRuleAgent = new Map<string, number>();
  private readonly maxRecursionDepth = 3;

  constructor(initialRules: AutomationRule[] = DEFAULT_AUTOMATION_RULES) {
    this.rules = initialRules.map((r) => {
      if (!ALLOWED_ACTIONS.has(r.action)) {
        throw new Error(`Unauthorized automation action "${String(r.action)}".`);
      }
      return structuredClone(r);
    });
  }

  listRules(): AutomationRule[] {
    return this.rules.map((r) => structuredClone(r));
  }

  setRuleEnabled(ruleId: string, enabled: boolean): AutomationRule {
    const rule = this.rules.find((r) => r.id === ruleId);
    if (!rule) throw new Error(`Automation rule "${ruleId}" not found.`);
    rule.enabled = enabled;
    return structuredClone(rule);
  }

  addRule(rule: AutomationRule): void {
    if (!ALLOWED_ACTIONS.has(rule.action)) {
      throw new Error(`Unauthorized automation action "${String(rule.action)}".`);
    }
    this.rules.push(structuredClone(rule));
  }

  evaluateEvent(event: AutomationEvent, nowMs = Date.now()): AutomationExecutionRecord[] {
    const records: AutomationExecutionRecord[] = [];
    const nowIso = new Date(nowMs).toISOString();

    if (this.processedEventIds.has(event.eventId) || (event.depth ?? 0) >= this.maxRecursionDepth) {
      const blocked: AutomationExecutionRecord = {
        eventId: event.eventId,
        correlationId: event.correlationId,
        ruleId: "loop-guard",
        ruleVersion: "1.0.0",
        action: "block-execution",
        executedAt: nowIso,
        outcome: "BLOCKED_LOOP",
        detail: `Loop/recursion guard stopped event ${event.eventId} (depth=${event.depth ?? 0}).`,
      };
      this.history.unshift(blocked);
      return [blocked];
    }
    this.processedEventIds.add(event.eventId);

    for (const rule of this.rules) {
      if (!rule.enabled || rule.trigger !== event.type) continue;
      if (rule.minRiskScore !== undefined && (event.riskScore ?? 0) < rule.minRiskScore) continue;
      if (rule.minViolationCount !== undefined && (event.violationCount ?? 0) < rule.minViolationCount) continue;

      if (rule.cooldownMs && rule.cooldownMs > 0) {
        const key = `${rule.id}::${event.agentId}`;
        const last = this.lastRunByRuleAgent.get(key);
        if (last !== undefined && nowMs - last < rule.cooldownMs) {
          const suppressed: AutomationExecutionRecord = {
            eventId: event.eventId,
            correlationId: event.correlationId,
            ruleId: rule.id,
            ruleVersion: rule.version,
            action: rule.action,
            executedAt: nowIso,
            outcome: "COOLDOWN_SUPPRESSED",
            detail: `Cooldown active for rule ${rule.id} on ${event.agentId}.`,
          };
          this.history.unshift(suppressed);
          records.push(suppressed);
          continue;
        }
        this.lastRunByRuleAgent.set(key, nowMs);
      }

      const rec: AutomationExecutionRecord = {
        eventId: event.eventId,
        correlationId: event.correlationId,
        ruleId: rule.id,
        ruleVersion: rule.version,
        action: rule.action,
        executedAt: nowIso,
        outcome: "EXECUTED",
        detail: `${rule.name}: ${event.detail}`,
      };
      this.history.unshift(rec);
      records.push(rec);
    }

    return records;
  }

  getExecutionHistory(): AutomationExecutionRecord[] {
    return this.history.map((h) => structuredClone(h));
  }
}
