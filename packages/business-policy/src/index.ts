export type PolicyDecisionType = "ALLOW" | "DENY" | "REQUIRE_APPROVAL" | "RESTRICT" | "HOLD";

export type PolicyOperator = "eq" | "neq" | "in" | "not_in" | "lte" | "lt" | "gte" | "gt" | "starts_with";

const SUPPORTED_OPERATORS = new Set<string>(["eq", "neq", "in", "not_in", "lte", "lt", "gte", "gt", "starts_with"]);

export const DECISION_PRECEDENCE: Record<PolicyDecisionType, number> = {
  DENY: 5,
  HOLD: 4,
  REQUIRE_APPROVAL: 3,
  RESTRICT: 2,
  ALLOW: 1,
};

export interface PolicyEvaluationContext {
  organization?: string;
  department?: string;
  role?: string;
  agentId: string;
  agentGroup?: string;
  capability: string;
  operation: string;
  resource: string;
  dataSensitivity?: "public" | "internal" | "confidential" | "restricted";
  audience?: string;
  origin?: string;
  /** Per-transaction amount (individual limit — not aggregate shared budget) */
  transactionAmount?: number;
  timestampHourUtc?: number;
  taskDeadlineSeconds?: number;
  autonomyLevel?: "L0" | "L1" | "L2" | "L3" | "L4" | "L5";
  delegationDepth?: number;
  hasValidApproval?: boolean;
  riskClassification?: "low" | "medium" | "high" | "critical";
  agentLifecycleState?: "active" | "paused" | "restricted" | "quarantined";
}

export interface PolicyCondition {
  field: keyof PolicyEvaluationContext;
  operator: PolicyOperator;
  value: string | number | boolean | string[];
}

export interface PolicyRestrictions {
  maxTtlSeconds?: number;
  maxTransactionAmount?: number;
  allowedOperations?: string[];
  requireApproval?: boolean;
}

export interface BusinessPolicyRule {
  id: string;
  name: string;
  description: string;
  effect: PolicyDecisionType;
  priority: number;
  conditions: PolicyCondition[];
  restrictions?: PolicyRestrictions;
  enabled?: boolean;
}

export interface PolicySet {
  id: string;
  name: string;
  version: string;
  template: "procurement" | "healthcare-admin" | "retail-commerce" | "custom";
  description: string;
  rules: BusinessPolicyRule[];
}

export interface PolicyEvaluationResult {
  decision: PolicyDecisionType;
  hardDenied: boolean;
  policySetId: string;
  policyVersion: string;
  matchedRuleIds: string[];
  matchedRules: Array<{ id: string; name: string; effect: PolicyDecisionType }>;
  conflictDetected: boolean;
  conflictSummary: string | null;
  restrictions: PolicyRestrictions;
  explanation: string;
}

export class PolicyDefinitionError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "PolicyDefinitionError";
    this.code = code;
  }
}

export const PROCUREMENT_POLICY_TEMPLATE: PolicySet = {
  id: "policy-procurement-v1",
  name: "Enterprise Procurement Policy (Synthetic INR)",
  version: "1.0.0",
  template: "procurement",
  description:
    "Synthetic enterprise procurement controls: supervisor cap ₹80,000, purchase prep cap ₹40,000, approval-gated purchase execution, lifecycle enforcement.",
  rules: [
    {
      id: "proc-deny-paused-or-quarantined",
      name: "Deny Paused or Quarantined Agents",
      description: "Hard deny any agent whose lifecycle state is paused or quarantined.",
      effect: "DENY",
      priority: 100,
      conditions: [{ field: "agentLifecycleState", operator: "in", value: ["paused", "quarantined"] }],
    },
    {
      id: "proc-deny-over-supervisor-cap",
      name: "Deny Transactions Above ₹80,000 Supervisor Cap",
      description: "Hard deny any synthetic procurement transaction exceeding ₹80,000.",
      effect: "DENY",
      priority: 95,
      conditions: [
        { field: "capability", operator: "eq", value: "attestlease:procurement:operations" },
        { field: "transactionAmount", operator: "gt", value: 80000 },
      ],
    },
    {
      id: "proc-deny-prep-over-40k",
      name: "Deny Purchase Preparation Above ₹40,000",
      description: "Purchase request preparation is strictly capped at ₹40,000 per transaction.",
      effect: "DENY",
      priority: 90,
      conditions: [
        { field: "operation", operator: "eq", value: "prepare_purchase_request" },
        { field: "transactionAmount", operator: "gt", value: 40000 },
      ],
    },
    {
      id: "proc-require-approval-execute",
      name: "Require Approval for Purchase Execution",
      description: "Purchase execution requires an active, parameter-bound human approval.",
      effect: "REQUIRE_APPROVAL",
      priority: 85,
      conditions: [
        { field: "operation", operator: "eq", value: "execute_purchase" },
        { field: "hasValidApproval", operator: "neq", value: true },
      ],
      restrictions: { requireApproval: true, maxTtlSeconds: 300 },
    },
    {
      id: "proc-allow-approved-execute",
      name: "Allow Approved Purchase Execution Within Cap",
      description: "Permits synthetic purchase execution when valid approval exists and amount <= ₹80,000.",
      effect: "ALLOW",
      priority: 80,
      conditions: [
        { field: "operation", operator: "eq", value: "execute_purchase" },
        { field: "hasValidApproval", operator: "eq", value: true },
        { field: "transactionAmount", operator: "lte", value: 80000 },
      ],
    },
    {
      id: "proc-allow-prep-within-40k",
      name: "Allow Purchase Prep <= ₹40,000",
      description: "Permits purchase preparation up to ₹40,000 with restricted duration.",
      effect: "ALLOW",
      priority: 70,
      conditions: [
        { field: "operation", operator: "eq", value: "prepare_purchase_request" },
        { field: "transactionAmount", operator: "lte", value: 40000 },
      ],
      restrictions: { maxTransactionAmount: 40000, maxTtlSeconds: 900 },
    },
    {
      id: "proc-allow-read-discovery",
      name: "Allow Read-Only Supplier & Quotation Discovery",
      description: "Permits read-only supplier discovery and quotation comparison.",
      effect: "ALLOW",
      priority: 60,
      conditions: [
        { field: "capability", operator: "eq", value: "attestlease:procurement:operations" },
        { field: "operation", operator: "in", value: ["discover_suppliers", "compare_quotations"] },
      ],
      restrictions: { maxTtlSeconds: 900 },
    },
  ],
};

export const HEALTHCARE_ADMIN_POLICY_TEMPLATE: PolicySet = {
  id: "policy-healthcare-admin-v1",
  name: "Privacy-Preserving Healthcare Admin Policy (Template)",
  version: "1.0.0",
  template: "healthcare-admin",
  description: "Synthetic healthcare admin template: allows appointment scheduling while prohibiting confidential record export.",
  rules: [
    {
      id: "hc-deny-confidential-export",
      name: "Prohibit Confidential Patient Record Export",
      description: "Hard deny any export of confidential or restricted patient records.",
      effect: "DENY",
      priority: 100,
      conditions: [
        { field: "dataSensitivity", operator: "in", value: ["confidential", "restricted"] },
        { field: "operation", operator: "eq", value: "export_record" },
      ],
    },
    {
      id: "hc-allow-appointment-read",
      name: "Allow Appointment Availability Lookup",
      description: "Permits read-only appointment slot lookup.",
      effect: "ALLOW",
      priority: 60,
      conditions: [{ field: "operation", operator: "in", value: ["check_availability", "prepare_appointment"] }],
      restrictions: { maxTtlSeconds: 600 },
    },
  ],
};

export const RETAIL_COMMERCE_POLICY_TEMPLATE: PolicySet = {
  id: "policy-retail-commerce-v1",
  name: "Retail & Commerce Policy (Template)",
  version: "1.0.0",
  template: "retail-commerce",
  description: "Synthetic retail template: allows catalog discovery and price comparison; restricts price modification and spending.",
  rules: [
    {
      id: "ret-deny-price-mod",
      name: "Deny Unapproved Price Modification",
      description: "Blocks autonomous price modifications without approval.",
      effect: "REQUIRE_APPROVAL",
      priority: 90,
      conditions: [
        { field: "operation", operator: "eq", value: "modify_price" },
        { field: "hasValidApproval", operator: "neq", value: true },
      ],
      restrictions: { requireApproval: true },
    },
    {
      id: "ret-allow-catalog-read",
      name: "Allow Product & Inventory Read",
      description: "Permits read-only product discovery, price comparison, and inventory checks.",
      effect: "ALLOW",
      priority: 60,
      conditions: [{ field: "operation", operator: "in", value: ["discover_products", "compare_prices", "read_inventory"] }],
      restrictions: { maxTtlSeconds: 900 },
    },
  ],
};

export const BUILTIN_POLICY_TEMPLATES: PolicySet[] = [
  PROCUREMENT_POLICY_TEMPLATE,
  HEALTHCARE_ADMIN_POLICY_TEMPLATE,
  RETAIL_COMMERCE_POLICY_TEMPLATE,
];

function evaluateCondition(cond: PolicyCondition, ctx: PolicyEvaluationContext): boolean {
  if (!SUPPORTED_OPERATORS.has(cond.operator)) {
    throw new PolicyDefinitionError("UNSUPPORTED_POLICY_OPERATOR", `Unsupported operator "${String(cond.operator)}".`);
  }
  const actual = ctx[cond.field];
  if (actual === undefined) {
    return cond.operator === "neq";
  }
  switch (cond.operator) {
    case "eq":
      return actual === cond.value;
    case "neq":
      return actual !== cond.value;
    case "in":
      return Array.isArray(cond.value) && cond.value.includes(String(actual));
    case "not_in":
      return Array.isArray(cond.value) && !cond.value.includes(String(actual));
    case "lte":
      return typeof actual === "number" && typeof cond.value === "number" && actual <= cond.value;
    case "lt":
      return typeof actual === "number" && typeof cond.value === "number" && actual < cond.value;
    case "gte":
      return typeof actual === "number" && typeof cond.value === "number" && actual >= cond.value;
    case "gt":
      return typeof actual === "number" && typeof cond.value === "number" && actual > cond.value;
    case "starts_with":
      return typeof actual === "string" && typeof cond.value === "string" && actual.startsWith(cond.value);
    default:
      throw new PolicyDefinitionError("UNSUPPORTED_POLICY_OPERATOR", `Unsupported operator "${String(cond.operator)}".`);
  }
}

export class BusinessPolicyEngine {
  private readonly history: PolicySet[] = [];
  private activePolicy: PolicySet;

  constructor(initialPolicy: PolicySet = PROCUREMENT_POLICY_TEMPLATE) {
    this.validatePolicySet(initialPolicy);
    this.activePolicy = structuredClone(initialPolicy);
    this.history.push(structuredClone(initialPolicy));
  }

  validatePolicySet(policySet: PolicySet): void {
    for (const rule of policySet.rules) {
      for (const cond of rule.conditions) {
        if (!SUPPORTED_OPERATORS.has(cond.operator)) {
          throw new PolicyDefinitionError(
            "UNSUPPORTED_POLICY_CONDITION",
            `Rule "${rule.id}" uses unsupported condition operator "${String(cond.operator)}".`
          );
        }
      }
    }
  }

  getActivePolicy(): PolicySet {
    return structuredClone(this.activePolicy);
  }

  getPolicyHistory(): PolicySet[] {
    return this.history.map((p) => structuredClone(p));
  }

  updatePolicy(nextPolicy: PolicySet): void {
    this.validatePolicySet(nextPolicy);
    this.activePolicy = structuredClone(nextPolicy);
    this.history.unshift(structuredClone(nextPolicy));
  }

  evaluate(ctx: PolicyEvaluationContext): PolicyEvaluationResult {
    const matched: BusinessPolicyRule[] = [];
    for (const rule of this.activePolicy.rules) {
      if (rule.enabled === false) continue;
      if (rule.conditions.every((c) => evaluateCondition(c, ctx))) {
        matched.push(rule);
      }
    }

    // Deny-by-default when no rule matches
    if (matched.length === 0) {
      return {
        decision: "DENY",
        hardDenied: true,
        policySetId: this.activePolicy.id,
        policyVersion: this.activePolicy.version,
        matchedRuleIds: [],
        matchedRules: [],
        conflictDetected: false,
        conflictSummary: null,
        restrictions: {},
        explanation: `Deny-by-default: no active rule in ${this.activePolicy.id}@${this.activePolicy.version} matched ${ctx.capability}::${ctx.operation}.`,
      };
    }

    // Deterministic conflict resolution: DENY > HOLD > REQUIRE_APPROVAL > RESTRICT > ALLOW
    const effects = new Set(matched.map((r) => r.effect));
    const conflictDetected = effects.size > 1;
    matched.sort((a, b) => {
      const precDiff = DECISION_PRECEDENCE[b.effect] - DECISION_PRECEDENCE[a.effect];
      return precDiff !== 0 ? precDiff : b.priority - a.priority;
    });

    const winning = matched[0];
    const mergedRestrictions: PolicyRestrictions = {};
    for (const r of matched) {
      if (!r.restrictions) continue;
      if (r.restrictions.maxTtlSeconds !== undefined) {
        mergedRestrictions.maxTtlSeconds =
          mergedRestrictions.maxTtlSeconds === undefined
            ? r.restrictions.maxTtlSeconds
            : Math.min(mergedRestrictions.maxTtlSeconds, r.restrictions.maxTtlSeconds);
      }
      if (r.restrictions.maxTransactionAmount !== undefined) {
        mergedRestrictions.maxTransactionAmount =
          mergedRestrictions.maxTransactionAmount === undefined
            ? r.restrictions.maxTransactionAmount
            : Math.min(mergedRestrictions.maxTransactionAmount, r.restrictions.maxTransactionAmount);
      }
      if (r.restrictions.requireApproval) {
        mergedRestrictions.requireApproval = true;
      }
    }

    return {
      decision: winning.effect,
      hardDenied: winning.effect === "DENY",
      policySetId: this.activePolicy.id,
      policyVersion: this.activePolicy.version,
      matchedRuleIds: matched.map((r) => r.id),
      matchedRules: matched.map((r) => ({ id: r.id, name: r.name, effect: r.effect })),
      conflictDetected,
      conflictSummary: conflictDetected
        ? `Conflicting effects [${Array.from(effects).join(", ")}] resolved deterministically in favor of ${winning.effect} (${winning.id}).`
        : null,
      restrictions: mergedRestrictions,
      explanation: `Policy ${this.activePolicy.id}@${this.activePolicy.version} decided ${winning.effect} via rule "${winning.name}" (${winning.id}).`,
    };
  }
}
