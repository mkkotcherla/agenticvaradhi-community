export type NotificationSeverity = "critical" | "high" | "medium" | "low";

/** 33 total notification categories (7 OAW-03 + 14 OAW-04 + 12 OAW-06 operational intelligence categories) */
export type NotificationCategory =
  | "security"
  | "business-policy"
  | "pending-approval"
  | "authorization-expiry"
  | "agent-lifecycle"
  | "delegation-violation"
  | "risk-assessment"
  // OAW-04 expanded categories (14)
  | "replay-attack"
  | "revocation-event"
  | "cascading-invalidation"
  | "budget-exhaustion"
  | "concurrent-spending-conflict"
  | "agent-quarantine"
  | "emergency-suspension"
  | "authority-unavailable"
  | "stale-authorization-state"
  | "signing-key-compromise"
  | "consent-withdrawal"
  | "reservation-expiry"
  | "protected-execution-conflict"
  | "recovery-approval-required"
  // OAW-06 operational intelligence categories (12)
  | "agent-availability-degradation"
  | "deadline-risk"
  | "provider-rate-limiting"
  | "provider-quota-exhaustion"
  | "model-validation-failure"
  | "unusual-resource-consumption"
  | "automation-failure"
  | "agent-reassignment"
  | "recovery-completion"
  | "pending-incident-approval"
  | "repeated-workflow-failures"
  | "scheduled-operational-summary"
  // OAW-07 Ecosystem & Interoperability Categories (7 new -> 40 total)
  | "new-agent-discovered"
  | "trust-passport-expiry"
  | "cross-org-trust-withdrawn"
  | "integration-circuit-opened"
  | "compatibility-lab-failure"
  | "ssrf-endpoint-blocked"
  | "data-classification-route-blocked";

export interface RiskNotification {
  id: string;
  correlationId: string;
  dedupeKey: string;
  severity: NotificationSeverity;
  category: NotificationCategory;
  title: string;
  message: string;
  affectedAgents?: string[];
  affectedCapabilities?: string[];
  affectedWorkflows?: string[];
  businessImpact?: string;
  containmentAction?: string;
  recommendedResponse?: string;
  assignedTo?: string;
  escalated: boolean;
  createdAt: string;
  read: boolean;
  acknowledged: boolean;
  acknowledgedAt?: string;
  resolved: boolean;
  resolvedAt?: string;
}

/** Interface-only external routing contract (zero paid services activated) */
export interface ExternalNotificationRouterConfig {
  channel: "email" | "slack" | "teams" | "webhook" | "sms" | "whatsapp";
  enabled: false;
  minSeverity: NotificationSeverity;
}

export class NotificationCenter {
  private readonly items: RiskNotification[] = [];
  private readonly dedupeTimestamps = new Map<string, number>();
  private readonly dedupeWindowMs: number;
  private counter = 0;

  constructor(dedupeWindowMs = 60_000) {
    this.dedupeWindowMs = dedupeWindowMs;
  }

  emit(input: {
    correlationId: string;
    dedupeKey: string;
    severity: NotificationSeverity;
    category: NotificationCategory;
    title: string;
    message: string;
    affectedAgents?: string[];
    affectedCapabilities?: string[];
    affectedWorkflows?: string[];
    businessImpact?: string;
    containmentAction?: string;
    recommendedResponse?: string;
    nowMs?: number;
  }): { emitted: boolean; notification?: RiskNotification; suppressedReason?: string } {
    const now = input.nowMs ?? Date.now();
    const last = this.dedupeTimestamps.get(input.dedupeKey);
    if (last !== undefined && now - last < this.dedupeWindowMs) {
      return { emitted: false, suppressedReason: `Duplicate notification suppressed for key "${input.dedupeKey}".` };
    }
    this.dedupeTimestamps.set(input.dedupeKey, now);
    this.counter++;
    const note: RiskNotification = {
      id: `notif_${String(this.counter).padStart(4, "0")}`,
      correlationId: input.correlationId,
      dedupeKey: input.dedupeKey,
      severity: input.severity,
      category: input.category,
      title: input.title,
      message: input.message,
      affectedAgents: input.affectedAgents,
      affectedCapabilities: input.affectedCapabilities,
      affectedWorkflows: input.affectedWorkflows,
      businessImpact: input.businessImpact,
      containmentAction: input.containmentAction,
      recommendedResponse: input.recommendedResponse,
      escalated: false,
      createdAt: new Date(now).toISOString(),
      read: false,
      acknowledged: false,
      resolved: false,
    };
    this.items.unshift(note);
    return { emitted: true, notification: structuredClone(note) };
  }

  assign(id: string, assignee: string): RiskNotification | null {
    const found = this.items.find((n) => n.id === id);
    if (!found) return null;
    found.assignedTo = assignee;
    return structuredClone(found);
  }

  escalate(id: string): RiskNotification | null {
    const found = this.items.find((n) => n.id === id);
    if (!found) return null;
    found.escalated = true;
    found.severity = "critical";
    return structuredClone(found);
  }

  acknowledge(id: string): RiskNotification | null {
    const found = this.items.find((n) => n.id === id);
    if (!found) return null;
    found.acknowledged = true;
    found.read = true;
    found.acknowledgedAt = new Date().toISOString();
    return structuredClone(found);
  }

  resolve(id: string): RiskNotification | null {
    const found = this.items.find((n) => n.id === id);
    if (!found) return null;
    found.resolved = true;
    found.acknowledged = true;
    found.read = true;
    found.resolvedAt = new Date().toISOString();
    return structuredClone(found);
  }

  markRead(id: string): void {
    const found = this.items.find((n) => n.id === id);
    if (found) found.read = true;
  }

  list(filter?: { severity?: NotificationSeverity | "all"; category?: NotificationCategory | "all"; query?: string }): RiskNotification[] {
    const q = (filter?.query ?? "").trim().toLowerCase();
    return this.items
      .filter((n) => {
        if (filter?.severity && filter.severity !== "all" && n.severity !== filter.severity) return false;
        if (filter?.category && filter.category !== "all" && n.category !== filter.category) return false;
        if (q && !`${n.title} ${n.message} ${n.correlationId}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((n) => structuredClone(n));
  }
}
