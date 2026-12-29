import {
  CAPABILITY_LEASE_SCHEMA_VERSION,
  canonicalizeLeasePayload,
  matchesResourceConstraints,
  type CapabilityLease,
  type CapabilityLeasePayload,
  type CapabilityRegistry,
} from "@agenticvaradhi/capability-contracts";
import {
  generateNonceHex,
  signCanonicalPayload,
  verifyCanonicalPayload,
  type AgentIdentityManager,
  type TrustedIssuerRegistry,
} from "@agenticvaradhi/crypto";

export type DataScopeLevel = "public" | "internal" | "confidential" | "restricted";
export type RiskToleranceLevel = "low" | "medium" | "high";

const DATA_SCOPE_RANK: Record<DataScopeLevel, number> = {
  public: 0,
  internal: 1,
  confidential: 2,
  restricted: 3,
};

const RISK_TOLERANCE_RANK: Record<RiskToleranceLevel, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

export interface BusinessConstraintEnvelope {
  /** Per-transaction maximum amount (NOT an aggregate shared budget — atomic accounting is OAW-04) */
  maxTransactionAmount?: number;
  dataScope?: DataScopeLevel;
  riskTolerance?: RiskToleranceLevel;
  requireApproval?: boolean;
  /** Remaining allowed sub-delegation hops from this lease */
  maxRemainingDepth?: number;
}

export interface AttenuationViolation {
  code: string;
  field: string;
  message: string;
}

export interface AttenuationCheckResult {
  valid: boolean;
  violations: AttenuationViolation[];
}

export interface DelegateLeaseRequest {
  parentLease: CapabilityLease;
  delegatorId: string;
  subjectId: string;
  subjectOrigin: string;
  allowedOperations: string[];
  resources: string[];
  maxInvocations: number;
  ttlSeconds: number;
  notBeforeOffsetSeconds?: number;
  businessConstraints?: BusinessConstraintEnvelope;
}

export interface DelegationChainVerificationResult {
  valid: boolean;
  decision: "ALLOW" | "DENY";
  errorCode: string | null;
  summary: string;
  chainDepth: number;
  chainLeaseIds: string[];
  hopChecks: Array<{
    depth: number;
    leaseId: string;
    issuerId: string;
    subjectId: string;
    passed: boolean;
    code: string;
    detail: string;
  }>;
  evidenceDigestSha256?: string;
}

export class DelegationError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "DelegationError";
    this.code = code;
  }
}

/**
 * Checks whether every child resource pattern is strictly contained within at least one parent resource pattern.
 * Rejects root wildcard `*`, path traversal `..`, and leading `/`.
 */
export function isResourceScopeContained(childResources: string[], parentResources: string[]): boolean {
  if (childResources.length === 0 || parentResources.length === 0) return false;
  for (const childPat of childResources) {
    if (!childPat || childPat === "*" || childPat.includes("..") || childPat.startsWith("/")) {
      return false;
    }
    const contained = parentResources.some((parentPat) => {
      if (!parentPat || parentPat === "*" || parentPat.includes("..")) return false;
      if (parentPat.endsWith("*")) {
        const parentPrefix = parentPat.slice(0, -1);
        const childBase = childPat.endsWith("*") ? childPat.slice(0, -1) : childPat;
        return parentPrefix.length > 0 && childBase.startsWith(parentPrefix);
      }
      // Exact parent resource can only contain identical exact child resource
      return !childPat.endsWith("*") && childPat === parentPat;
    });
    if (!contained) return false;
  }
  return true;
}

export function extractBusinessConstraints(lease: CapabilityLease): BusinessConstraintEnvelope {
  const raw = lease.resourceConstraints.constraints ?? {};
  const env: BusinessConstraintEnvelope = {};
  if (typeof raw.maxTransactionAmount === "number") env.maxTransactionAmount = raw.maxTransactionAmount;
  if (typeof raw.dataScope === "string" && raw.dataScope in DATA_SCOPE_RANK) {
    env.dataScope = raw.dataScope as DataScopeLevel;
  }
  if (typeof raw.riskTolerance === "string" && raw.riskTolerance in RISK_TOLERANCE_RANK) {
    env.riskTolerance = raw.riskTolerance as RiskToleranceLevel;
  }
  if (typeof raw.requireApproval === "boolean") env.requireApproval = raw.requireApproval;
  if (typeof raw.maxRemainingDepth === "number") env.maxRemainingDepth = raw.maxRemainingDepth;
  return env;
}

/**
 * Formal monotonic permission attenuation verifier between parent and child leases.
 */
export function checkFormalAttenuation(
  parent: CapabilityLease,
  child: CapabilityLease,
  maxAllowedDepth = 10
): AttenuationCheckResult {
  const violations: AttenuationViolation[] = [];

  if (child.parentLeaseId !== parent.leaseId) {
    violations.push({ code: "PARENT_REFERENCE_MISMATCH", field: "parentLeaseId", message: "Child parentLeaseId does not match parent leaseId." });
  }
  if (child.delegationDepth !== parent.delegationDepth + 1) {
    violations.push({ code: "DELEGATION_DEPTH_MISMATCH", field: "delegationDepth", message: "Child delegationDepth must equal parent.delegationDepth + 1." });
  }
  if (child.delegationDepth > maxAllowedDepth) {
    violations.push({ code: "EXCESSIVE_DELEGATION_DEPTH", field: "delegationDepth", message: `Delegation depth ${child.delegationDepth} exceeds maximum ${maxAllowedDepth}.` });
  }
  if (child.capability !== parent.capability) {
    violations.push({ code: "CAPABILITY_ESCALATION", field: "capability", message: "Child cannot change capability identifier." });
  }
  if (child.audience !== parent.audience) {
    violations.push({ code: "AUDIENCE_ESCALATION", field: "audience", message: "Child cannot alter intended audience." });
  }

  // Operations subset
  const parentOps = new Set(parent.allowedOperations);
  for (const op of child.allowedOperations) {
    if (op === "*" || !parentOps.has(op)) {
      violations.push({ code: "OPERATION_ESCALATION", field: "allowedOperations", message: `Child operation "${op}" is not in parent allowedOperations.` });
    }
  }

  // Resource containment
  if (!isResourceScopeContained(child.resourceConstraints.resources, parent.resourceConstraints.resources)) {
    violations.push({
      code: "RESOURCE_ESCALATION",
      field: "resourceConstraints.resources",
      message: "Child resource scope is not strictly contained within parent resource scope.",
    });
  }

  // Invocations containment
  if (child.resourceConstraints.maxInvocations > parent.resourceConstraints.maxInvocations) {
    violations.push({
      code: "INVOCATION_ESCALATION",
      field: "resourceConstraints.maxInvocations",
      message: "Child maxInvocations exceeds parent maxInvocations.",
    });
  }

  // Temporal containment
  if (Date.parse(child.expiresAt) > Date.parse(parent.expiresAt)) {
    violations.push({ code: "EXPIRY_ESCALATION", field: "expiresAt", message: "Child expiresAt cannot exceed parent expiresAt." });
  }
  if (Date.parse(child.notBefore) < Date.parse(parent.notBefore)) {
    violations.push({ code: "NBF_ESCALATION", field: "notBefore", message: "Child notBefore cannot precede parent notBefore." });
  }

  // Nonce uniqueness
  if (child.nonce === parent.nonce) {
    violations.push({ code: "NONCE_REUSE", field: "nonce", message: "Child must carry a fresh nonce distinct from parent." });
  }

  // Business constraints inheritance & containment
  const pBiz = extractBusinessConstraints(parent);
  const cBiz = extractBusinessConstraints(child);

  if (pBiz.maxTransactionAmount !== undefined) {
    if (cBiz.maxTransactionAmount === undefined || cBiz.maxTransactionAmount > pBiz.maxTransactionAmount) {
      violations.push({
        code: "SPENDING_LIMIT_ESCALATION",
        field: "resourceConstraints.constraints.maxTransactionAmount",
        message: `Child spending limit (${cBiz.maxTransactionAmount ?? "unbounded"}) exceeds parent limit (${pBiz.maxTransactionAmount}).`,
      });
    }
  }
  if (pBiz.dataScope !== undefined) {
    if (cBiz.dataScope === undefined || DATA_SCOPE_RANK[cBiz.dataScope] > DATA_SCOPE_RANK[pBiz.dataScope]) {
      violations.push({
        code: "DATA_SCOPE_ESCALATION",
        field: "resourceConstraints.constraints.dataScope",
        message: `Child data scope (${cBiz.dataScope ?? "unspecified"}) exceeds parent data scope (${pBiz.dataScope}).`,
      });
    }
  }
  if (pBiz.riskTolerance !== undefined) {
    if (cBiz.riskTolerance === undefined || RISK_TOLERANCE_RANK[cBiz.riskTolerance] > RISK_TOLERANCE_RANK[pBiz.riskTolerance]) {
      violations.push({
        code: "RISK_TOLERANCE_ESCALATION",
        field: "resourceConstraints.constraints.riskTolerance",
        message: `Child risk tolerance (${cBiz.riskTolerance ?? "unspecified"}) weakens parent tolerance (${pBiz.riskTolerance}).`,
      });
    }
  }
  if (pBiz.requireApproval === true && cBiz.requireApproval !== true) {
    violations.push({
      code: "APPROVAL_REQUIREMENT_BYPASS",
      field: "resourceConstraints.constraints.requireApproval",
      message: "Child cannot bypass parent requireApproval=true constraint.",
    });
  }
  if (pBiz.maxRemainingDepth !== undefined) {
    if (pBiz.maxRemainingDepth <= 0) {
      violations.push({
        code: "REMAINING_DEPTH_EXHAUSTED",
        field: "resourceConstraints.constraints.maxRemainingDepth",
        message: "Parent lease has 0 remaining delegation depth.",
      });
    } else if (cBiz.maxRemainingDepth !== undefined && cBiz.maxRemainingDepth > pBiz.maxRemainingDepth - 1) {
      violations.push({
        code: "REMAINING_DEPTH_ESCALATION",
        field: "resourceConstraints.constraints.maxRemainingDepth",
        message: "Child maxRemainingDepth exceeds parent.maxRemainingDepth - 1.",
      });
    }
  }

  return { valid: violations.length === 0, violations };
}

export class DelegationEngine {
  private readonly childrenByParent = new Map<string, string[]>();
  private readonly leasesById = new Map<string, CapabilityLease>();
  readonly maxDelegationDepth: number;

  constructor(
    private readonly identityManager: AgentIdentityManager,
    private readonly capabilityRegistry: CapabilityRegistry,
    options: { maxDelegationDepth?: number } = {}
  ) {
    this.maxDelegationDepth = options.maxDelegationDepth ?? 10;
  }

  registerRootLease(rootLease: CapabilityLease): void {
    this.leasesById.set(rootLease.leaseId, structuredClone(rootLease));
  }

  async delegateLease(req: DelegateLeaseRequest, nowMs = Date.now()): Promise<CapabilityLease> {
    const parent = req.parentLease;

    // 1. Check capability delegability
    const cap = this.capabilityRegistry.getCapability(parent.capability);
    if (!cap || !cap.active) {
      throw new DelegationError("CAPABILITY_INACTIVE", `Capability "${parent.capability}" is unknown or inactive.`);
    }
    if (cap.delegable === false) {
      throw new DelegationError("NON_DELEGABLE_CAPABILITY", `Capability "${parent.capability}" is marked non-delegable.`);
    }

    // 2. Delegator must be the subject of the parent lease and hold an active identity
    if (req.delegatorId !== parent.subject.id) {
      throw new DelegationError(
        "UNAUTHORIZED_DELEGATOR",
        `Delegator "${req.delegatorId}" is not the subject "${parent.subject.id}" of parent lease "${parent.leaseId}".`
      );
    }
    const delegatorIdentity = this.identityManager.getIdentity(req.delegatorId);
    if (!delegatorIdentity) {
      throw new DelegationError("UNKNOWN_DELEGATOR_IDENTITY", `Delegator identity "${req.delegatorId}" not found.`);
    }

    // 3. Depth bound check
    const nextDepth = parent.delegationDepth + 1;
    if (nextDepth > this.maxDelegationDepth) {
      throw new DelegationError(
        "EXCESSIVE_DELEGATION_DEPTH",
        `Delegation depth ${nextDepth} exceeds maximum allowed depth ${this.maxDelegationDepth}.`
      );
    }

    // 4. Inherit & narrow business constraints
    const pBiz = extractBusinessConstraints(parent);
    const mergedConstraints: Record<string, string | number | boolean> = {
      ...(parent.resourceConstraints.constraints ?? {}),
    };
    const reqBiz = req.businessConstraints ?? {};
    if (reqBiz.maxTransactionAmount !== undefined) mergedConstraints.maxTransactionAmount = reqBiz.maxTransactionAmount;
    if (reqBiz.dataScope !== undefined) mergedConstraints.dataScope = reqBiz.dataScope;
    if (reqBiz.riskTolerance !== undefined) mergedConstraints.riskTolerance = reqBiz.riskTolerance;
    if (reqBiz.requireApproval !== undefined) mergedConstraints.requireApproval = reqBiz.requireApproval;
    if (pBiz.maxRemainingDepth !== undefined) {
      mergedConstraints.maxRemainingDepth =
        reqBiz.maxRemainingDepth !== undefined
          ? reqBiz.maxRemainingDepth
          : Math.max(0, pBiz.maxRemainingDepth - 1);
    }

    const nbfMs = nowMs + (req.notBeforeOffsetSeconds ?? 0) * 1000;
    const expMs = nbfMs + req.ttlSeconds * 1000;

    const payload: CapabilityLeasePayload = {
      schemaVersion: CAPABILITY_LEASE_SCHEMA_VERSION,
      leaseId: `lease_d${nextDepth}_${generateNonceHex(12).slice(0, 14)}`,
      issuer: {
        id: delegatorIdentity.agentId,
        origin: delegatorIdentity.origin,
        keyId: delegatorIdentity.activeKeyId,
      },
      subject: {
        id: req.subjectId,
        origin: req.subjectOrigin,
      },
      audience: parent.audience,
      capability: parent.capability,
      allowedOperations: Array.from(new Set(req.allowedOperations)),
      resourceConstraints: {
        resources: Array.from(new Set(req.resources)),
        maxInvocations: req.maxInvocations,
        ...(Object.keys(mergedConstraints).length > 0 ? { constraints: mergedConstraints } : {}),
      },
      issuedAt: new Date(nowMs).toISOString(),
      notBefore: new Date(nbfMs).toISOString(),
      expiresAt: new Date(expMs).toISOString(),
      nonce: generateNonceHex(16),
      parentLeaseId: parent.leaseId,
      delegationDepth: nextDepth,
      revocationRef: parent.revocationRef,
    };

    const draftChild = {
      ...payload,
      signature: {
        algorithm: "ECDSA-P256-SHA256" as const,
        keyId: delegatorIdentity.activeKeyId,
        signature: "0".repeat(64),
        payloadDigestSha256: "0".repeat(64),
      },
    };

    const atten = checkFormalAttenuation(parent, draftChild, this.maxDelegationDepth);
    if (!atten.valid) {
      throw new DelegationError(atten.violations[0].code, atten.violations.map((v) => `${v.code}: ${v.message}`).join("; "));
    }

    const canonical = canonicalizeLeasePayload(payload);
    const privateKey = this.identityManager.getActivePrivateKey(req.delegatorId);
    const { signature, payloadDigestSha256 } = await signCanonicalPayload(privateKey, canonical);

    const signedChild: CapabilityLease = {
      ...payload,
      signature: {
        algorithm: "ECDSA-P256-SHA256",
        keyId: delegatorIdentity.activeKeyId,
        signature,
        payloadDigestSha256,
      },
    };

    this.leasesById.set(parent.leaseId, structuredClone(parent));
    this.leasesById.set(signedChild.leaseId, structuredClone(signedChild));
    const list = this.childrenByParent.get(parent.leaseId) ?? [];
    this.childrenByParent.set(parent.leaseId, [...list, signedChild.leaseId]);

    return structuredClone(signedChild);
  }

  getDelegationGraph(): { nodes: CapabilityLease[]; edges: Array<{ from: string; to: string }> } {
    const nodes = Array.from(this.leasesById.values()).map((l) => structuredClone(l));
    const edges: Array<{ from: string; to: string }> = [];
    for (const [parentId, children] of this.childrenByParent.entries()) {
      for (const childId of children) {
        edges.push({ from: parentId, to: childId });
      }
    }
    return { nodes, edges };
  }
}

/**
 * Independently verifies an ordered delegation chain [root, child1, ..., leaf].
 * Detects cycles, missing ancestors, invalid parent signatures, unauthorized delegators,
 * non-delegable capabilities, and any attenuation violation before allowing execution.
 */
export async function verifyDelegationChain(params: {
  chain: CapabilityLease[];
  trustedIssuers: TrustedIssuerRegistry;
  capabilityRegistry?: CapabilityRegistry;
  maxAllowedDepth?: number;
  nowMs?: number;
  clockSkewSeconds?: number;
  requestedOperation?: string;
  requestedResource?: string;
}): Promise<DelegationChainVerificationResult> {
  const { chain, trustedIssuers, capabilityRegistry } = params;
  const maxAllowedDepth = params.maxAllowedDepth ?? 10;
  const nowMs = params.nowMs ?? Date.now();
  const skewMs = (params.clockSkewSeconds ?? 30) * 1000;
  const hopChecks: DelegationChainVerificationResult["hopChecks"] = [];

  if (!Array.isArray(chain) || chain.length === 0) {
    return { valid: false, decision: "DENY", errorCode: "EMPTY_CHAIN", summary: "Delegation chain is empty.", chainDepth: 0, chainLeaseIds: [], hopChecks };
  }
  if (chain.length - 1 > maxAllowedDepth) {
    return {
      valid: false,
      decision: "DENY",
      errorCode: "EXCESSIVE_DELEGATION_DEPTH",
      summary: `Chain depth ${chain.length - 1} exceeds max allowed depth ${maxAllowedDepth}.`,
      chainDepth: chain.length - 1,
      chainLeaseIds: chain.map((l) => l.leaseId),
      hopChecks,
    };
  }

  // Cycle detection
  const seenIds = new Set<string>();
  for (const lease of chain) {
    if (seenIds.has(lease.leaseId)) {
      return {
        valid: false,
        decision: "DENY",
        errorCode: "CYCLIC_DELEGATION",
        summary: `Cyclic delegation detected on lease "${lease.leaseId}".`,
        chainDepth: chain.length - 1,
        chainLeaseIds: chain.map((l) => l.leaseId),
        hopChecks,
      };
    }
    seenIds.add(lease.leaseId);
  }

  // Root must have depth 0 and parentLeaseId === null
  const root = chain[0];
  if (root.delegationDepth !== 0 || root.parentLeaseId !== null) {
    return {
      valid: false,
      decision: "DENY",
      errorCode: "MISSING_ROOT_ANCESTOR",
      summary: "Delegation chain must start at a root lease (delegationDepth === 0, parentLeaseId === null).",
      chainDepth: chain.length - 1,
      chainLeaseIds: chain.map((l) => l.leaseId),
      hopChecks,
    };
  }

  // Non-delegable check if chain has children
  if (chain.length > 1 && capabilityRegistry) {
    const cap = capabilityRegistry.getCapability(root.capability);
    if (cap && cap.delegable === false) {
      return {
        valid: false,
        decision: "DENY",
        errorCode: "NON_DELEGABLE_CAPABILITY",
        summary: `Capability "${root.capability}" cannot be delegated.`,
        chainDepth: chain.length - 1,
        chainLeaseIds: chain.map((l) => l.leaseId),
        hopChecks,
      };
    }
  }

  for (let i = 0; i < chain.length; i++) {
    const current = chain[i];
    const issuerKey = await trustedIssuers.resolveAndVerifyIssuerKey({
      issuerId: current.issuer.id,
      issuerOrigin: current.issuer.origin,
      keyId: current.signature.keyId,
      nowMs,
    });
    if (!issuerKey.trusted || !issuerKey.publicKey) {
      hopChecks.push({ depth: i, leaseId: current.leaseId, issuerId: current.issuer.id, subjectId: current.subject.id, passed: false, code: issuerKey.code, detail: issuerKey.message });
      return { valid: false, decision: "DENY", errorCode: issuerKey.code, summary: `Hop ${i} issuer rejected: ${issuerKey.message}`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
    }

    const sigValid = await verifyCanonicalPayload(
      issuerKey.publicKey,
      canonicalizeLeasePayload(current),
      current.signature.signature,
      current.signature.payloadDigestSha256
    );
    if (!sigValid) {
      hopChecks.push({ depth: i, leaseId: current.leaseId, issuerId: current.issuer.id, subjectId: current.subject.id, passed: false, code: "INVALID_SIGNATURE", detail: "Signature verification failed." });
      return { valid: false, decision: "DENY", errorCode: "INVALID_SIGNATURE", summary: `Hop ${i} (${current.leaseId}) failed ECDSA P-256 signature verification.`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
    }

    // Temporal check
    const nbf = Date.parse(current.notBefore);
    const exp = Date.parse(current.expiresAt);
    if (nowMs + skewMs < nbf) {
      return { valid: false, decision: "DENY", errorCode: "LEASE_NOT_YET_VALID", summary: `Hop ${i} (${current.leaseId}) is not yet valid.`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
    }
    if (nowMs - skewMs > exp) {
      return { valid: false, decision: "DENY", errorCode: "LEASE_EXPIRED", summary: `Hop ${i} (${current.leaseId}) has expired.`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
    }

    if (i > 0) {
      const parent = chain[i - 1];
      if (current.issuer.id !== parent.subject.id) {
        hopChecks.push({ depth: i, leaseId: current.leaseId, issuerId: current.issuer.id, subjectId: current.subject.id, passed: false, code: "UNAUTHORIZED_DELEGATOR", detail: `Issuer ${current.issuer.id} != parent subject ${parent.subject.id}.` });
        return { valid: false, decision: "DENY", errorCode: "UNAUTHORIZED_DELEGATOR", summary: `Hop ${i} issuer "${current.issuer.id}" is not the subject of parent "${parent.leaseId}".`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
      }

      const atten = checkFormalAttenuation(parent, current, maxAllowedDepth);
      if (!atten.valid) {
        const first = atten.violations[0];
        hopChecks.push({ depth: i, leaseId: current.leaseId, issuerId: current.issuer.id, subjectId: current.subject.id, passed: false, code: first.code, detail: first.message });
        return { valid: false, decision: "DENY", errorCode: first.code, summary: `Hop ${i} attenuation violation: ${first.message}`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
      }
    }

    hopChecks.push({ depth: i, leaseId: current.leaseId, issuerId: current.issuer.id, subjectId: current.subject.id, passed: true, code: "OK", detail: `Verified hop ${i} (${current.allowedOperations.join(", ")}).` });
  }

  // Leaf operation & resource check if provided
  const leaf = chain[chain.length - 1];
  if (params.requestedOperation && !leaf.allowedOperations.includes(params.requestedOperation)) {
    return { valid: false, decision: "DENY", errorCode: "OPERATION_NOT_PERMITTED", summary: `Leaf lease does not authorize operation "${params.requestedOperation}".`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
  }
  if (params.requestedResource && !matchesResourceConstraints(params.requestedResource, leaf.resourceConstraints.resources)) {
    return { valid: false, decision: "DENY", errorCode: "RESOURCE_NOT_PERMITTED", summary: `Leaf lease does not authorize resource "${params.requestedResource}".`, chainDepth: chain.length - 1, chainLeaseIds: chain.map((l) => l.leaseId), hopChecks };
  }

  return {
    valid: true,
    decision: "ALLOW",
    errorCode: null,
    summary: `Verified ${chain.length}-hop cryptographic delegation chain (depth ${chain.length - 1}).`,
    chainDepth: chain.length - 1,
    chainLeaseIds: chain.map((l) => l.leaseId),
    hopChecks,
  };
}
