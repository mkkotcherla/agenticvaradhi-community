/**
 * AgenticVaradhi OAW-07B — Agentic Role Studio & 16-Dimension Agentic Scope Studio.
 * Enforces acyclic inheritance, explicit deny precedence, separation of duties,
 * and monotonic scope intersection (effective authority can ONLY narrow, never expand).
 */

import type { ContextSensitivity, ExecutionEnvironment } from "@agenticvaradhi/context-engine";

export type RoleActorKind =
  | "human-user"
  | "autonomous-agent"
  | "supervisor-agent"
  | "service-agent"
  | "integration-agent"
  | "external-partner-agent"
  | "mobile-agent"
  | "recovery-agent"
  | "administrative-agent";

export interface AgenticRoleDefinition {
  roleId: string;
  version: string;
  displayName: string;
  actorKind: RoleActorKind;
  parentRoleId?: string;
  responsibilities: string[];
  permittedCapabilities: string[];
  deniedCapabilities: string[];
  requiredApprovalFor: string[];
  maxDataSensitivity: ContextSensitivity;
  organizationId: string;
  department?: string;
  maxDelegationDepth: number;
  incompatibleRoles: string[]; // Separation of duties
  active: boolean;
  expiresAt?: string;
}

const SENS_RANK: Record<ContextSensitivity, number> = { public: 1, internal: 2, confidential: 3, restricted: 4 };
const RANK_SENS: Record<number, ContextSensitivity> = { 1: "public", 2: "internal", 3: "confidential", 4: "restricted" };

export class AgenticRoleStudio {
  private readonly roles = new Map<string, AgenticRoleDefinition>();
  private readonly assignments = new Map<string, string[]>(); // actorId -> roleIds

  defineRole(role: AgenticRoleDefinition): void {
    // Acyclic inheritance guard
    let cur = role.parentRoleId;
    const visited = new Set<string>([role.roleId]);
    while (cur) {
      if (visited.has(cur)) {
        throw new Error(`CYCLIC_ROLE_INHERITANCE: Role "${role.roleId}" creates an inheritance cycle.`);
      }
      visited.add(cur);
      cur = this.roles.get(cur)?.parentRoleId;
    }
    this.roles.set(role.roleId, structuredClone(role));
  }

  revokeRole(roleId: string): void {
    const r = this.roles.get(roleId);
    if (r) r.active = false;
  }

  assignRole(actorId: string, roleId: string): void {
    const role = this.roles.get(roleId);
    if (!role || !role.active) throw new Error(`ROLE_UNAVAILABLE: Role "${roleId}" not found or revoked.`);
    const current = this.assignments.get(actorId) ?? [];
    for (const existingId of current) {
      const existing = this.roles.get(existingId);
      if (existing?.incompatibleRoles.includes(roleId) || role.incompatibleRoles.includes(existingId)) {
        throw new Error(`SOD_VIOLATION: Actor "${actorId}" cannot hold conflicting roles "${existingId}" and "${roleId}".`);
      }
    }
    if (!current.includes(roleId)) {
      this.assignments.set(actorId, [...current, roleId]);
    }
  }

  /**
   * Resolves effective role permissions via strict anti-escalation inheritance:
   * - Explicit denies ALWAYS win across child and parent roles.
   * - Child cannot escalate maxDataSensitivity or maxDelegationDepth above parent.
   */
  resolveEffectiveRole(roleId: string, nowMs = Date.now()): {
    active: boolean;
    permittedCapabilities: string[];
    deniedCapabilities: string[];
    maxDataSensitivity: ContextSensitivity;
    maxDelegationDepth: number;
  } {
    const role = this.roles.get(roleId);
    if (!role || !role.active || (role.expiresAt && nowMs > Date.parse(role.expiresAt))) {
      return { active: false, permittedCapabilities: [], deniedCapabilities: ["*"], maxDataSensitivity: "public", maxDelegationDepth: 0 };
    }
    if (!role.parentRoleId) {
      const denied = new Set(role.deniedCapabilities);
      return {
        active: true,
        permittedCapabilities: role.permittedCapabilities.filter((c) => !denied.has(c)),
        deniedCapabilities: Array.from(denied),
        maxDataSensitivity: role.maxDataSensitivity,
        maxDelegationDepth: role.maxDelegationDepth,
      };
    }

    const parent = this.resolveEffectiveRole(role.parentRoleId, nowMs);
    if (!parent.active) {
      return { active: false, permittedCapabilities: [], deniedCapabilities: ["*"], maxDataSensitivity: "public", maxDelegationDepth: 0 };
    }
    const denied = new Set([...parent.deniedCapabilities, ...role.deniedCapabilities]);
    // Child can ONLY hold capabilities permitted by parent (anti-escalation!)
    const parentAllowed = new Set(parent.permittedCapabilities);
    const permitted = role.permittedCapabilities.filter((c) => parentAllowed.has(c) && !denied.has(c));
    const minSensRank = Math.min(SENS_RANK[parent.maxDataSensitivity], SENS_RANK[role.maxDataSensitivity]);
    return {
      active: true,
      permittedCapabilities: permitted,
      deniedCapabilities: Array.from(denied),
      maxDataSensitivity: RANK_SENS[minSensRank],
      maxDelegationDepth: Math.min(parent.maxDelegationDepth, role.maxDelegationDepth),
    };
  }
}

// ==================== 16-DIMENSION AGENTIC SCOPE STUDIO ====================

export interface AgenticScope {
  capabilities: string[];
  operations: string[];
  resources: string[];
  organizationId: string;
  department?: string;
  industry?: string;
  maxDataSensitivity: ContextSensitivity;
  maxAmountPaise: number;
  validUntilMs: number;
  authorizedLocation?: string;
  maxDelegationDepth: number;
  allowedProviders: string[];
  maxExecutions: number;
  approvalRequired: boolean;
  recoveryPermitted: boolean;
  allowedEnvironments: ExecutionEnvironment[];
}

/**
 * Deterministic Scope Intersection & Attenuation.
 * Effective authority is ALWAYS the strict intersection of scopes — NEVER expands authority.
 */
export function intersectScopes(a: AgenticScope, b: AgenticScope): AgenticScope {
  if (a.organizationId !== b.organizationId) {
    throw new Error(`SCOPE_ORG_MISMATCH: Cannot intersect scopes across organizations "${a.organizationId}" and "${b.organizationId}".`);
  }
  const setB = <T>(arr: T[]) => new Set(arr);
  const minSens = Math.min(SENS_RANK[a.maxDataSensitivity], SENS_RANK[b.maxDataSensitivity]);
  return {
    capabilities: a.capabilities.filter((x) => setB(b.capabilities).has(x)),
    operations: a.operations.filter((x) => setB(b.operations).has(x)),
    resources: a.resources.filter((x) => setB(b.resources).has(x)),
    organizationId: a.organizationId,
    department: a.department ?? b.department,
    industry: a.industry ?? b.industry,
    maxDataSensitivity: RANK_SENS[minSens],
    maxAmountPaise: Math.min(a.maxAmountPaise, b.maxAmountPaise),
    validUntilMs: Math.min(a.validUntilMs, b.validUntilMs),
    authorizedLocation: a.authorizedLocation ?? b.authorizedLocation,
    maxDelegationDepth: Math.min(a.maxDelegationDepth, b.maxDelegationDepth),
    allowedProviders: a.allowedProviders.filter((x) => setB(b.allowedProviders).has(x)),
    maxExecutions: Math.min(a.maxExecutions, b.maxExecutions),
    approvalRequired: a.approvalRequired || b.approvalRequired,
    recoveryPermitted: a.recoveryPermitted && b.recoveryPermitted,
    allowedEnvironments: a.allowedEnvironments.filter((x) => setB(b.allowedEnvironments).has(x)),
  };
}
