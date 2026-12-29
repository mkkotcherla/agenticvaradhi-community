/**
 * Authorization-Aware Recovery Agent & ACLR (Adaptive Capability Lease and Recovery — provisional internal identifier).
 *
 * Security invariants:
 * 1. Recovery NEVER reuses expired, revoked, or consumed authorization.
 * 2. Recovery NEVER auto-compensates irreversible external actions (human compensation recommended instead).
 * 3. Completed tasks are preserved; only remaining eligible work is replanned.
 */

export interface WorkflowCheckpoint {
  workflowId: string;
  completedTaskIds: string[];
  failedTaskId: string;
  failedAgentId: string;
  failureCode: string;
  remainingBudgetPaise: number;
  remainingDeadlineSeconds: number;
  hasIrreversibleCommittedEffects: boolean;
}

export interface RecoveryCandidateAgent {
  agentId: string;
  displayName: string;
  origin: string;
  trusted: boolean;
  lifecycleState: "active" | "paused" | "quarantined" | "revoked";
  capabilities: string[];
  estimatedCostPaise: number;
  estimatedDurationSeconds: number;
  riskScore: number;
}

export interface RecoveryPlan {
  recoverable: boolean;
  strategy:
    | "idempotent-retry"
    | "reassign-alternative-agent"
    | "request-fresh-consent"
    | "human-compensation-required"
    | "safe-termination";
  selectedAgentId?: string;
  requiresFreshLease: boolean;
  requiresHumanApproval: boolean;
  preservedCompletedTasks: string[];
  reason: string;
  aclrScore?: number;
}

export class AuthorizationAwareRecoveryAgent {
  /**
   * Selects the best recovery strategy subject to hard security, budget, and deadline constraints.
   */
  planRecovery(
    checkpoint: WorkflowCheckpoint,
    requiredCapability: string,
    candidates: RecoveryCandidateAgent[]
  ): RecoveryPlan {
    // Hard invariant: never auto-compensate irreversible committed effects
    if (checkpoint.hasIrreversibleCommittedEffects) {
      return {
        recoverable: false,
        strategy: "human-compensation-required",
        requiresFreshLease: true,
        requiresHumanApproval: true,
        preservedCompletedTasks: [...checkpoint.completedTaskIds],
        reason: "Irreversible effects already committed; automatic compensation is forbidden. Operator review required.",
      };
    }

    // Hard deadline check
    if (checkpoint.remainingDeadlineSeconds <= 10) {
      return {
        recoverable: false,
        strategy: "safe-termination",
        requiresFreshLease: false,
        requiresHumanApproval: false,
        preservedCompletedTasks: [...checkpoint.completedTaskIds],
        reason: `Insufficient remaining deadline (${checkpoint.remainingDeadlineSeconds}s) for safe recovery.`,
      };
    }

    // Transient network failure -> safe idempotent retry (only if agent still active)
    if (checkpoint.failureCode === "TRANSIENT_TIMEOUT") {
      const sameAgent = candidates.find((c) => c.agentId === checkpoint.failedAgentId && c.lifecycleState === "active" && c.trusted);
      if (sameAgent && sameAgent.estimatedDurationSeconds <= checkpoint.remainingDeadlineSeconds) {
        return {
          recoverable: true,
          strategy: "idempotent-retry",
          selectedAgentId: sameAgent.agentId,
          requiresFreshLease: false,
          requiresHumanApproval: false,
          preservedCompletedTasks: [...checkpoint.completedTaskIds],
          reason: `Transient failure on active agent ${sameAgent.agentId}; safe idempotent retry with original idempotency key.`,
        };
      }
    }

    // Lease expired or revoked -> requires fresh lease + fresh consent if needed
    if (checkpoint.failureCode === "LEASE_EXPIRED" || checkpoint.failureCode === "REVOKED_LEASE") {
      return {
        recoverable: true,
        strategy: "request-fresh-consent",
        requiresFreshLease: true,
        requiresHumanApproval: true,
        preservedCompletedTasks: [...checkpoint.completedTaskIds],
        reason: `Authorization invalid (${checkpoint.failureCode}); recovery refuses to reuse old lease and requires fresh consent & lease issuance.`,
      };
    }

    // Filter eligible alternative agents under hard ACLR constraints
    const eligible = candidates.filter(
      (c) =>
        c.agentId !== checkpoint.failedAgentId &&
        c.trusted &&
        c.lifecycleState === "active" &&
        c.capabilities.includes(requiredCapability) &&
        c.estimatedCostPaise <= checkpoint.remainingBudgetPaise &&
        c.estimatedDurationSeconds <= checkpoint.remainingDeadlineSeconds &&
        c.riskScore < 75
    );

    if (eligible.length === 0) {
      return {
        recoverable: false,
        strategy: "safe-termination",
        requiresFreshLease: false,
        requiresHumanApproval: false,
        preservedCompletedTasks: [...checkpoint.completedTaskIds],
        reason: "No eligible alternative agent satisfies trust, capability, remaining budget, and deadline constraints.",
      };
    }

    // Rank eligible candidates by deterministic weighted ACLR utility (lower risk, lower cost, faster)
    const scored = eligible
      .map((c) => {
        const budgetRatio = checkpoint.remainingBudgetPaise > 0 ? c.estimatedCostPaise / checkpoint.remainingBudgetPaise : 1;
        const timeRatio = c.estimatedDurationSeconds / checkpoint.remainingDeadlineSeconds;
        const riskNorm = c.riskScore / 100;
        const utility = Number((1 - (0.5 * riskNorm + 0.3 * budgetRatio + 0.2 * timeRatio)).toFixed(3));
        return { agent: c, utility };
      })
      .sort((a, b) => b.utility - a.utility);

    const best = scored[0];
    return {
      recoverable: true,
      strategy: "reassign-alternative-agent",
      selectedAgentId: best.agent.agentId,
      requiresFreshLease: true,
      requiresHumanApproval: best.agent.riskScore >= 50,
      preservedCompletedTasks: [...checkpoint.completedTaskIds],
      reason: `Reassigned remaining task "${checkpoint.failedTaskId}" to eligible alternative ${best.agent.displayName} (fresh attenuated lease required; completed tasks preserved).`,
      aclrScore: best.utility,
    };
  }
}
