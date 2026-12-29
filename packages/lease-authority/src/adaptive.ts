import type { CapabilityLease } from "@agenticvaradhi/capability-contracts";
import type { PolicyEvaluationResult } from "@agenticvaradhi/business-policy";
import type { RiskAssessmentResult } from "@agenticvaradhi/risk-intelligence";

export interface AdaptiveAuthorizationInput {
  requestedOperations: string[];
  userApprovedOperations: string[];
  parentOperations?: string[];
  policyAllowedOperations?: string[];
  agentTrustAllowedOperations?: string[];
  riskAllowedOperations?: string[];
  requestedTtlSeconds: number;
  userApprovedTtlSeconds: number;
  parentRemainingTtlSeconds?: number;
  orgMaxTtlSeconds: number;
  riskMaxTtlSeconds: number;
  taskDeadlineRemainingSeconds?: number;
  policyResult: PolicyEvaluationResult;
  riskResult: RiskAssessmentResult;
  freshConsentRequired?: boolean;
}

export interface AdaptiveAuthorizationDecision {
  permitted: boolean;
  effectiveOperations: string[];
  effectiveTtlSeconds: number;
  requireApproval: boolean;
  autoRenewalAllowed: false;
  explanations: string[];
  deniedReason?: string;
}

/**
 * Adaptive Capability Lease intersection & duration bounding engine.
 *
 * Guarantees:
 * - Hard policy DENY always wins regardless of contextual risk score.
 * - Effective permissions are strictly the intersection of all active bounds (never expanded).
 * - Effective TTL is strictly the minimum of all applicable bounds.
 * - Automatic renewal is forbidden when fresh consent is required.
 */
export function computeAdaptiveAuthorization(input: AdaptiveAuthorizationInput): AdaptiveAuthorizationDecision {
  const explanations: string[] = [];

  if (input.policyResult.hardDenied || input.policyResult.decision === "DENY") {
    return {
      permitted: false,
      effectiveOperations: [],
      effectiveTtlSeconds: 0,
      requireApproval: false,
      autoRenewalAllowed: false,
      explanations: [`Hard policy DENY overrides contextual risk score (${input.riskResult.score}): ${input.policyResult.explanation}`],
      deniedReason: input.policyResult.explanation,
    };
  }

  // Permission intersection across all applicable layers
  const layers: Array<{ label: string; ops: string[] }> = [
    { label: "requested", ops: input.requestedOperations },
    { label: "user-approved", ops: input.userApprovedOperations },
  ];
  if (input.parentOperations) layers.push({ label: "parent-lease", ops: input.parentOperations });
  if (input.policyAllowedOperations) layers.push({ label: "org-policy", ops: input.policyAllowedOperations });
  if (input.agentTrustAllowedOperations) layers.push({ label: "agent-trust", ops: input.agentTrustAllowedOperations });
  if (input.riskAllowedOperations) layers.push({ label: "risk-restriction", ops: input.riskAllowedOperations });

  const effective = new Set(input.requestedOperations);
  for (const layer of layers.slice(1)) {
    const layerSet = new Set(layer.ops);
    const removed: string[] = [];
    for (const op of Array.from(effective)) {
      if (!layerSet.has(op)) {
        effective.delete(op);
        removed.push(op);
      }
    }
    if (removed.length > 0) {
      explanations.push(`Attenuated [${removed.join(", ")}] due to ${layer.label} boundary.`);
    }
  }

  if (effective.size === 0) {
    return {
      permitted: false,
      effectiveOperations: [],
      effectiveTtlSeconds: 0,
      requireApproval: false,
      autoRenewalAllowed: false,
      explanations: [...explanations, "Permission intersection resulted in empty operation set."],
      deniedReason: "No requested operation survived permission intersection.",
    };
  }

  // Duration minimum across all applicable bounds
  const durationBounds: Array<{ label: string; seconds: number }> = [
    { label: "requested", seconds: input.requestedTtlSeconds },
    { label: "user-approved", seconds: input.userApprovedTtlSeconds },
    { label: "org-max", seconds: input.orgMaxTtlSeconds },
    { label: `risk-${input.riskResult.classification}`, seconds: input.riskMaxTtlSeconds },
  ];
  if (input.parentRemainingTtlSeconds !== undefined) {
    durationBounds.push({ label: "parent-remaining", seconds: input.parentRemainingTtlSeconds });
  }
  if (input.policyResult.restrictions.maxTtlSeconds !== undefined) {
    durationBounds.push({ label: "policy-restriction", seconds: input.policyResult.restrictions.maxTtlSeconds });
  }
  if (input.taskDeadlineRemainingSeconds !== undefined) {
    durationBounds.push({ label: "task-deadline", seconds: input.taskDeadlineRemainingSeconds });
  }

  let binding = durationBounds[0];
  for (const b of durationBounds.slice(1)) {
    if (b.seconds < binding.seconds) {
      binding = b;
    }
  }
  if (binding.label !== "requested") {
    explanations.push(`Duration bounded from ${input.requestedTtlSeconds}s to ${binding.seconds}s by ${binding.label}.`);
  }

  const requireApproval =
    input.policyResult.decision === "REQUIRE_APPROVAL" ||
    input.policyResult.restrictions.requireApproval === true ||
    input.riskResult.requireApproval;

  if (requireApproval) {
    explanations.push("Explicit human approval required before execution.");
  }

  return {
    permitted: binding.seconds > 0,
    effectiveOperations: Array.from(effective),
    effectiveTtlSeconds: Math.max(0, Math.floor(binding.seconds)),
    requireApproval,
    autoRenewalAllowed: false,
    explanations,
    ...(binding.seconds <= 0 ? { deniedReason: "Effective TTL reduced to 0s by active bounds." } : {}),
  };
}

export function remainingLeaseSeconds(lease: CapabilityLease, nowMs = Date.now()): number {
  return Math.max(0, Math.floor((Date.parse(lease.expiresAt) - nowMs) / 1000));
}
