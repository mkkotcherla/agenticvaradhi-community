export type CapabilityRiskLevel = "low" | "medium" | "high" | "critical";
export type OperationEffect = "read" | "write" | "irreversible";

export interface CapabilityOperationDef {
  name: string;
  description: string;
  effect: OperationEffect;
  requiredPermissions: string[];
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
}

export interface CapabilityDefinition {
  id: string;
  version: string;
  title: string;
  description: string;
  risk: CapabilityRiskLevel;
  requiredPermissions: string[];
  ownerOrigin: string;
  ownerAgentId: string;
  allowedCallerOrigins: string[];
  allowedResourcePrefixes: string[];
  maxInvocationsCap: number;
  maxTtlSeconds: number;
  active: boolean;
  /** Whether leases for this capability may be delegated to child agents (defaults to true) */
  delegable?: boolean;
  operations: CapabilityOperationDef[];
}

export interface CapabilitySearchFilter {
  query?: string;
  risk?: CapabilityRiskLevel | "all";
  effect?: OperationEffect | "all";
  origin?: string;
  activeOnly?: boolean;
}

export const DEFAULT_DEMO_CAPABILITIES: CapabilityDefinition[] = [
  {
    id: "attestlease:records:catalog",
    version: "1.0.0",
    title: "Synthetic Records Catalog",
    description: "Read-only access to synthetic compliance records hosted on Origin B.",
    risk: "low",
    requiredPermissions: ["records:read"],
    ownerOrigin: "http://localhost:4174",
    ownerAgentId: "urn:attestlease:agent:service-verifier",
    allowedCallerOrigins: ["http://127.0.0.1:4173"],
    allowedResourcePrefixes: ["records/public/", "records/compliance/"],
    maxInvocationsCap: 20,
    maxTtlSeconds: 600,
    active: true,
    operations: [
      {
        name: "list_records",
        description: "List synthetic compliance records matching an allowed prefix.",
        effect: "read",
        requiredPermissions: ["records:read"],
        inputSchema: {
          type: "object",
          properties: { prefix: { type: "string" } },
          required: ["prefix"],
          additionalProperties: false,
        },
        outputSchema: {
          type: "object",
          properties: { records: { type: "array" } },
        },
      },
      {
        name: "get_record",
        description: "Fetch a single synthetic compliance record by resource path.",
        effect: "read",
        requiredPermissions: ["records:read"],
        inputSchema: {
          type: "object",
          properties: { resource: { type: "string" } },
          required: ["resource"],
          additionalProperties: false,
        },
        outputSchema: {
          type: "object",
          properties: { record: { type: "object" } },
        },
      },
    ],
  },
  {
    id: "attestlease:records:annotations",
    version: "1.0.0",
    title: "Compliance Annotations Log",
    description: "Read or append synthetic review annotations on protected records.",
    risk: "medium",
    requiredPermissions: ["annotations:read", "annotations:write"],
    ownerOrigin: "http://localhost:4174",
    ownerAgentId: "urn:attestlease:agent:service-verifier",
    allowedCallerOrigins: ["http://127.0.0.1:4173"],
    allowedResourcePrefixes: ["records/compliance/"],
    maxInvocationsCap: 5,
    maxTtlSeconds: 300,
    active: true,
    operations: [
      {
        name: "read_annotations",
        description: "Read annotations attached to a synthetic compliance record.",
        effect: "read",
        requiredPermissions: ["annotations:read"],
        inputSchema: {
          type: "object",
          properties: { resource: { type: "string" } },
          required: ["resource"],
          additionalProperties: false,
        },
        outputSchema: {
          type: "object",
          properties: { annotations: { type: "array" } },
        },
      },
      {
        name: "append_annotation",
        description: "Append a new synthetic review note to a protected record (state-changing).",
        effect: "write",
        requiredPermissions: ["annotations:write"],
        inputSchema: {
          type: "object",
          properties: {
            resource: { type: "string" },
            note: { type: "string", minLength: 1, maxLength: 240 },
          },
          required: ["resource", "note"],
          additionalProperties: false,
        },
        outputSchema: {
          type: "object",
          properties: { annotationId: { type: "string" }, totalAnnotations: { type: "integer" } },
        },
      },
    ],
  },
  {
    id: "attestlease:audit:snapshots",
    version: "1.0.0",
    title: "Audit Snapshot Store",
    description: "Inspect or create synthetic point-in-time audit snapshots on Origin B.",
    risk: "medium",
    requiredPermissions: ["snapshots:read", "snapshots:create"],
    ownerOrigin: "http://localhost:4174",
    ownerAgentId: "urn:attestlease:agent:service-verifier",
    allowedCallerOrigins: ["http://127.0.0.1:4173"],
    allowedResourcePrefixes: ["snapshots/audit/"],
    maxInvocationsCap: 3,
    maxTtlSeconds: 180,
    active: true,
    operations: [
      {
        name: "read_snapshot",
        description: "Read an existing synthetic audit snapshot.",
        effect: "read",
        requiredPermissions: ["snapshots:read"],
        inputSchema: {
          type: "object",
          properties: { resource: { type: "string" } },
          required: ["resource"],
          additionalProperties: false,
        },
        outputSchema: { type: "object" },
      },
      {
        name: "create_snapshot",
        description: "Create a new synthetic audit snapshot entry (state-changing).",
        effect: "write",
        requiredPermissions: ["snapshots:create"],
        inputSchema: {
          type: "object",
          properties: {
            resource: { type: "string" },
            label: { type: "string", minLength: 1, maxLength: 80 },
          },
          required: ["resource", "label"],
          additionalProperties: false,
        },
        outputSchema: { type: "object" },
      },
    ],
  },
  {
    id: "attestlease:vault:policy",
    version: "1.0.0",
    title: "Service Quota Policy",
    description: "High-risk synthetic rate-quota policy on Origin B requiring explicit least-privilege leases.",
    risk: "high",
    requiredPermissions: ["policy:read", "policy:update"],
    ownerOrigin: "http://localhost:4174",
    ownerAgentId: "urn:attestlease:agent:service-verifier",
    allowedCallerOrigins: ["http://127.0.0.1:4173"],
    allowedResourcePrefixes: ["policy/quotas/"],
    maxInvocationsCap: 2,
    maxTtlSeconds: 120,
    active: true,
    operations: [
      {
        name: "read_policy",
        description: "Inspect current synthetic quota policy.",
        effect: "read",
        requiredPermissions: ["policy:read"],
        inputSchema: {
          type: "object",
          properties: { resource: { type: "string" } },
          required: ["resource"],
          additionalProperties: false,
        },
        outputSchema: { type: "object" },
      },
      {
        name: "update_quota",
        description: "Update synthetic quota limit (irreversible state change).",
        effect: "irreversible",
        requiredPermissions: ["policy:update"],
        inputSchema: {
          type: "object",
          properties: {
            resource: { type: "string" },
            maxRequestsPerMinute: { type: "integer", minimum: 1, maximum: 500 },
          },
          required: ["resource", "maxRequestsPerMinute"],
          additionalProperties: false,
        },
        outputSchema: { type: "object" },
      },
    ],
  },
  {
    id: "attestlease:procurement:operations",
    version: "1.0.0",
    title: "Enterprise Procurement Operations (Synthetic)",
    description: "End-to-end synthetic enterprise procurement workflow: supplier discovery, quotation comparison, purchase request preparation, and approval-gated purchase execution.",
    risk: "high",
    requiredPermissions: ["procurement:discover", "procurement:quote", "procurement:prepare", "procurement:execute"],
    ownerOrigin: "http://localhost:4174",
    ownerAgentId: "urn:attestlease:agent:service-verifier",
    allowedCallerOrigins: ["http://127.0.0.1:4173"],
    allowedResourcePrefixes: ["procurement/"],
    maxInvocationsCap: 25,
    maxTtlSeconds: 3600,
    active: true,
    delegable: true,
    operations: [
      {
        name: "discover_suppliers",
        description: "Read-only synthetic supplier catalog discovery.",
        effect: "read",
        requiredPermissions: ["procurement:discover"],
        inputSchema: { type: "object", properties: { resource: { type: "string" } }, required: ["resource"], additionalProperties: false },
        outputSchema: { type: "object" },
      },
      {
        name: "compare_quotations",
        description: "Read-only synthetic quotation comparison.",
        effect: "read",
        requiredPermissions: ["procurement:quote"],
        inputSchema: { type: "object", properties: { resource: { type: "string" } }, required: ["resource"], additionalProperties: false },
        outputSchema: { type: "object" },
      },
      {
        name: "prepare_purchase_request",
        description: "Prepare a synthetic purchase request (restricted by spending limit).",
        effect: "write",
        requiredPermissions: ["procurement:prepare"],
        inputSchema: {
          type: "object",
          properties: { resource: { type: "string" }, amountInr: { type: "number", minimum: 1 }, vendor: { type: "string" } },
          required: ["resource", "amountInr"],
          additionalProperties: false,
        },
        outputSchema: { type: "object" },
      },
      {
        name: "execute_purchase",
        description: "Execute a synthetic purchase order (irreversible; requires explicit approval).",
        effect: "irreversible",
        requiredPermissions: ["procurement:execute"],
        inputSchema: {
          type: "object",
          properties: { resource: { type: "string" }, amountInr: { type: "number", minimum: 1 }, approvalId: { type: "string" } },
          required: ["resource", "amountInr"],
          additionalProperties: false,
        },
        outputSchema: { type: "object" },
      },
    ],
  },
  {
    id: "attestlease:vault:root_keys",
    version: "1.0.0",
    title: "Root Key Vault (Non-Delegable)",
    description: "Critical synthetic root vault capability that strictly forbids child delegation.",
    risk: "critical",
    requiredPermissions: ["vault:root:read"],
    ownerOrigin: "http://localhost:4174",
    ownerAgentId: "urn:attestlease:agent:service-verifier",
    allowedCallerOrigins: ["http://127.0.0.1:4173"],
    allowedResourcePrefixes: ["vault/root/"],
    maxInvocationsCap: 2,
    maxTtlSeconds: 60,
    active: true,
    delegable: false,
    operations: [
      {
        name: "inspect_root_metadata",
        description: "Read-only inspection of synthetic root metadata (non-delegable).",
        effect: "read",
        requiredPermissions: ["vault:root:read"],
        inputSchema: { type: "object", properties: { resource: { type: "string" } }, required: ["resource"], additionalProperties: false },
        outputSchema: { type: "object" },
      },
    ],
  },
];

export class CapabilityRegistry {
  private readonly capabilities = new Map<string, CapabilityDefinition>();

  constructor(initial: CapabilityDefinition[] = DEFAULT_DEMO_CAPABILITIES) {
    for (const cap of initial) {
      this.registerCapability(cap);
    }
  }

  registerCapability(cap: CapabilityDefinition): void {
    if (!cap.id || !/^[a-zA-Z0-9._:-]{3,128}$/.test(cap.id)) {
      throw new Error(`Invalid capability id "${cap.id}".`);
    }
    if (!cap.operations || cap.operations.length === 0) {
      throw new Error(`Capability "${cap.id}" must declare at least one operation.`);
    }
    this.capabilities.set(cap.id, structuredClone(cap));
  }

  getCapability(id: string): CapabilityDefinition | null {
    const found = this.capabilities.get(id);
    return found ? structuredClone(found) : null;
  }

  setCapabilityActive(id: string, active: boolean): CapabilityDefinition {
    const found = this.capabilities.get(id);
    if (!found) {
      throw new Error(`Capability "${id}" not found.`);
    }
    found.active = active;
    return structuredClone(found);
  }

  listCapabilities(): CapabilityDefinition[] {
    return Array.from(this.capabilities.values()).map((c) => structuredClone(c));
  }

  searchCapabilities(filter: CapabilitySearchFilter = {}): CapabilityDefinition[] {
    const q = (filter.query ?? "").trim().toLowerCase();
    return this.listCapabilities().filter((cap) => {
      if (filter.activeOnly && !cap.active) return false;
      if (filter.risk && filter.risk !== "all" && cap.risk !== filter.risk) return false;
      if (filter.origin && cap.ownerOrigin !== filter.origin) return false;
      if (filter.effect && filter.effect !== "all") {
        if (!cap.operations.some((op) => op.effect === filter.effect)) return false;
      }
      if (q) {
        const hay = `${cap.id} ${cap.title} ${cap.description} ${cap.operations.map((o) => o.name).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
}

/**
 * Checks whether a target resource path is permitted by a lease's resource constraint list.
 * Supports exact match or trailing `*` prefix wildcard (e.g., `records/compliance/*`).
 */
export function matchesResourceConstraints(resource: string, allowedResources: string[]): boolean {
  if (!resource || typeof resource !== "string") return false;
  // Defend against path traversal
  if (resource.includes("..") || resource.startsWith("/")) return false;
  for (const pattern of allowedResources) {
    if (pattern === "*") return false; // Root wildcard forbidden
    if (pattern.endsWith("*")) {
      const prefix = pattern.slice(0, -1);
      if (prefix.length > 0 && resource.startsWith(prefix)) {
        return true;
      }
    } else if (resource === pattern) {
      return true;
    }
  }
  return false;
}
