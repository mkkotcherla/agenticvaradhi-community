export type RiskClassification = "low" | "medium" | "high" | "critical";

export interface RiskSignalInput {
  agentTrusted: boolean;
  operationEffect: "read" | "write" | "irreversible";
  permissionCount: number;
  dataSensitivity: "public" | "internal" | "confidential" | "restricted";
  transactionAmount?: number;
  delegationDepth: number;
  requestedTtlSeconds: number;
  recentRequestsPerMinute?: number;
  recentPolicyViolations?: number;
  recentExecutionFailures?: number;
  originMismatch?: boolean;
  taskDeadlineSeconds?: number;
  missingRequiredApproval?: boolean;
}

export interface RiskFactor {
  signal: string;
  weight: number;
  detail: string;
}

export interface RiskAssessmentResult {
  score: number;
  classification: RiskClassification;
  /** Explicitly labeled so deterministic weighted rules are never represented as a trained ML model */
  assessmentMethod: "rule-based-deterministic";
  confidence: number;
  factors: RiskFactor[];
  recommendedMaxTtlSeconds: number;
  requireApproval: boolean;
  recommendedRestrictions: string[];
}

/** Optional advisory interface for future LLM-assisted risk summaries (never overrides hard policy) */
export interface OptionalLlmRiskAdvisor {
  readonly mode: "llm-assisted-advisory";
  advise(signals: RiskSignalInput, deterministic: RiskAssessmentResult): Promise<{ advisorySummary: string }>;
}

export class ContextualRiskEngine {
  assess(input: RiskSignalInput): RiskAssessmentResult {
    const factors: RiskFactor[] = [];
    let score = 0;

    const add = (signal: string, weight: number, detail: string) => {
      if (weight > 0) {
        score += weight;
        factors.push({ signal, weight, detail });
      }
    };

    if (!input.agentTrusted) add("agent-trust", 35, "Agent identity is not in trusted issuer registry.");
    if (input.originMismatch) add("origin-mismatch", 30, "Request origin does not match expected principal origin.");

    if (input.operationEffect === "irreversible") {
      add("operation-sensitivity", 25, "Irreversible state-changing operation requested.");
    } else if (input.operationEffect === "write") {
      add("operation-sensitivity", 12, "State-changing write operation requested.");
    }

    if (input.permissionCount > 3) {
      add("permission-breadth", Math.min(15, (input.permissionCount - 3) * 4), `Broad permission set (${input.permissionCount} operations).`);
    }

    const sensWeights: Record<RiskSignalInput["dataSensitivity"], number> = {
      public: 0,
      internal: 5,
      confidential: 15,
      restricted: 25,
    };
    add("data-classification", sensWeights[input.dataSensitivity], `Data classification: ${input.dataSensitivity}.`);

    if (input.transactionAmount && input.transactionAmount > 0) {
      if (input.transactionAmount > 50000) add("transaction-amount", 25, `High transaction amount (${input.transactionAmount}).`);
      else if (input.transactionAmount > 20000) add("transaction-amount", 12, `Moderate transaction amount (${input.transactionAmount}).`);
    }

    if (input.delegationDepth >= 3) {
      add("delegation-depth", Math.min(20, input.delegationDepth * 4), `Deep delegation chain (depth ${input.delegationDepth}).`);
    } else if (input.delegationDepth >= 1) {
      add("delegation-depth", 4, `Delegated lease (depth ${input.delegationDepth}).`);
    }

    if (input.requestedTtlSeconds > 1800) {
      add("authorization-duration", 12, `Long authorization window (${input.requestedTtlSeconds}s).`);
    }

    if ((input.recentRequestsPerMinute ?? 0) > 20) {
      add("request-frequency", 12, `Elevated request rate (${input.recentRequestsPerMinute}/min).`);
    }
    if ((input.recentPolicyViolations ?? 0) > 0) {
      add("policy-violations", Math.min(25, (input.recentPolicyViolations ?? 0) * 10), `${input.recentPolicyViolations} recent policy violation(s).`);
    }
    if ((input.recentExecutionFailures ?? 0) >= 3) {
      add("execution-failures", 10, `${input.recentExecutionFailures} recent execution failures.`);
    }
    if (input.taskDeadlineSeconds !== undefined && input.taskDeadlineSeconds < 120) {
      add("deadline-proximity", 5, `Tight task deadline (${input.taskDeadlineSeconds}s remaining).`);
    }
    if (input.missingRequiredApproval) {
      add("missing-approval", 20, "Required human approval is missing.");
    }

    const boundedScore = Math.min(100, Math.max(0, score));
    let classification: RiskClassification = "low";
    let recommendedMaxTtlSeconds = 1800;
    const recommendedRestrictions: string[] = [];

    if (boundedScore >= 75) {
      classification = "critical";
      recommendedMaxTtlSeconds = 120;
      recommendedRestrictions.push("Require explicit human approval", "Restrict to single invocation", "Cap TTL to 120s");
    } else if (boundedScore >= 50) {
      classification = "high";
      recommendedMaxTtlSeconds = 300;
      recommendedRestrictions.push("Require human approval", "Attenuate non-essential operations", "Cap TTL to 300s");
    } else if (boundedScore >= 25) {
      classification = "medium";
      recommendedMaxTtlSeconds = 900;
      recommendedRestrictions.push("Cap TTL to 900s", "Prefer read-only or bounded write scope");
    }

    return {
      score: boundedScore,
      classification,
      assessmentMethod: "rule-based-deterministic",
      confidence: factors.length > 0 ? 0.9 : 0.95,
      factors,
      recommendedMaxTtlSeconds,
      requireApproval: classification === "high" || classification === "critical",
      recommendedRestrictions,
    };
  }
}
