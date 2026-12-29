export type AgentLifecycleState = "active" | "paused" | "restricted" | "quarantined";
export type AutonomyLevel = "L0" | "L1" | "L2" | "L3" | "L4" | "L5";

export interface AutonomyPolicySpec {
  level: AutonomyLevel;
  label: string;
  supportedInOaw03: boolean;
  allowsRead: boolean;
  allowsWrite: boolean;
  allowsIrreversibleWithoutApproval: boolean;
  maxDelegationDepth: number;
}

export const AUTONOMY_POLICY_MAP: Record<AutonomyLevel, AutonomyPolicySpec> = {
  L0: { level: "L0", label: "Observe Only", supportedInOaw03: true, allowsRead: true, allowsWrite: false, allowsIrreversibleWithoutApproval: false, maxDelegationDepth: 0 },
  L1: { level: "L1", label: "Recommend", supportedInOaw03: true, allowsRead: true, allowsWrite: false, allowsIrreversibleWithoutApproval: false, maxDelegationDepth: 0 },
  L2: { level: "L2", label: "Approved Execution", supportedInOaw03: true, allowsRead: true, allowsWrite: true, allowsIrreversibleWithoutApproval: false, maxDelegationDepth: 2 },
  L3: { level: "L3", label: "Policy-Constrained Autonomy", supportedInOaw03: true, allowsRead: true, allowsWrite: true, allowsIrreversibleWithoutApproval: false, maxDelegationDepth: 4 },
  L4: { level: "L4", label: "Adaptive Autonomy (Planned)", supportedInOaw03: false, allowsRead: true, allowsWrite: true, allowsIrreversibleWithoutApproval: false, maxDelegationDepth: 4 },
  L5: { level: "L5", label: "Coordinated Multi-Agent (Planned)", supportedInOaw03: false, allowsRead: true, allowsWrite: true, allowsIrreversibleWithoutApproval: false, maxDelegationDepth: 4 },
};

export interface ManagedAgentRecord {
  agentId: string;
  displayName: string;
  group: string;
  origin: string;
  lifecycleState: AgentLifecycleState;
  autonomyLevel: AutonomyLevel;
  capabilities: string[];
  maxTransactionAmount?: number;
  riskStatus: "low" | "medium" | "high" | "critical";
  violationCount: number;
  activityHistory: Array<{ timestamp: string; action: string; detail: string }>;
}

export class AgentControlCenter {
  private readonly agents = new Map<string, ManagedAgentRecord>();

  registerAgent(input: Omit<ManagedAgentRecord, "violationCount" | "activityHistory">): ManagedAgentRecord {
    const rec: ManagedAgentRecord = {
      ...structuredClone(input),
      violationCount: 0,
      activityHistory: [
        { timestamp: new Date().toISOString(), action: "registered", detail: `Registered at ${input.autonomyLevel} (${input.lifecycleState}).` },
      ],
    };
    this.agents.set(rec.agentId, rec);
    return structuredClone(rec);
  }

  getAgent(agentId: string): ManagedAgentRecord | null {
    const found = this.agents.get(agentId);
    return found ? structuredClone(found) : null;
  }

  listAgents(): ManagedAgentRecord[] {
    return Array.from(this.agents.values()).map((a) => structuredClone(a));
  }

  setLifecycleState(agentId: string, state: AgentLifecycleState, reason: string): ManagedAgentRecord {
    const rec = this.agents.get(agentId);
    if (!rec) throw new Error(`Agent "${agentId}" is not registered.`);
    rec.lifecycleState = state;
    rec.activityHistory.unshift({
      timestamp: new Date().toISOString(),
      action: `state:${state}`,
      detail: reason,
    });
    return structuredClone(rec);
  }

  setAutonomyLevel(agentId: string, level: AutonomyLevel): ManagedAgentRecord {
    const rec = this.agents.get(agentId);
    if (!rec) throw new Error(`Agent "${agentId}" is not registered.`);
    const spec = AUTONOMY_POLICY_MAP[level];
    if (!spec.supportedInOaw03) {
      throw new Error(`Autonomy level ${level} (${spec.label}) is not yet supported in OAW-03.`);
    }
    rec.autonomyLevel = level;
    rec.activityHistory.unshift({
      timestamp: new Date().toISOString(),
      action: `autonomy:${level}`,
      detail: `Updated autonomy to ${level} (${spec.label}).`,
    });
    return structuredClone(rec);
  }

  recordViolation(agentId: string, detail: string): ManagedAgentRecord {
    const rec = this.agents.get(agentId);
    if (!rec) throw new Error(`Agent "${agentId}" is not registered.`);
    rec.violationCount += 1;
    rec.riskStatus = rec.violationCount >= 3 ? "critical" : rec.violationCount >= 2 ? "high" : "medium";
    rec.activityHistory.unshift({
      timestamp: new Date().toISOString(),
      action: "policy-violation",
      detail,
    });
    return structuredClone(rec);
  }

  /**
   * Enforces lifecycle state and autonomy level mapping before protected execution.
   * Scope: applies only to enforcement points managed by AttestLease.
   */
  checkExecutionPermission(
    agentId: string,
    effect: "read" | "write" | "irreversible",
    hasValidApproval = false
  ): { allowed: boolean; code: string; reason: string } {
    const rec = this.agents.get(agentId);
    if (!rec) {
      return { allowed: false, code: "UNREGISTERED_AGENT", reason: `Agent "${agentId}" is not registered in Agent Control Center.` };
    }
    if (rec.lifecycleState === "paused") {
      return { allowed: false, code: "AGENT_PAUSED", reason: `Agent "${agentId}" is paused; new protected operations are denied.` };
    }
    if (rec.lifecycleState === "quarantined") {
      return { allowed: false, code: "AGENT_QUARANTINED", reason: `Agent "${agentId}" is locally quarantined; protected operations are denied.` };
    }
    if (rec.lifecycleState === "restricted" && effect !== "read") {
      return { allowed: false, code: "AGENT_RESTRICTED", reason: `Agent "${agentId}" is restricted to read-only operations.` };
    }

    const spec = AUTONOMY_POLICY_MAP[rec.autonomyLevel];
    if (effect === "write" && !spec.allowsWrite) {
      return { allowed: false, code: "AUTONOMY_INSUFFICIENT", reason: `Autonomy level ${rec.autonomyLevel} (${spec.label}) forbids write operations.` };
    }
    if (effect === "irreversible" && !spec.allowsIrreversibleWithoutApproval && !hasValidApproval) {
      return { allowed: false, code: "APPROVAL_REQUIRED_BY_AUTONOMY", reason: `Autonomy level ${rec.autonomyLevel} requires approval for irreversible operations.` };
    }
    return { allowed: true, code: "OK", reason: `Agent "${agentId}" permitted at ${rec.autonomyLevel} (${rec.lifecycleState}).` };
  }
}
