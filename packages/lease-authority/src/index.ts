import {
  CAPABILITY_LEASE_SCHEMA_VERSION,
  MAX_LEASE_TTL_SECONDS,
  canonicalizeLeasePayload,
  matchesResourceConstraints,
  validateCapabilityLease,
  type CapabilityLease,
  type CapabilityLeasePayload,
  type CapabilityRegistry,
  type RevocationReference,
} from "@agenticvaradhi/capability-contracts";
import {
  generateNonceHex,
  signCanonicalPayload,
  type AgentIdentityManager,
} from "@agenticvaradhi/crypto";

export interface LeaseIssueRequest {
  issuerId: string;
  subjectId: string;
  subjectOrigin: string;
  audience: string;
  capability: string;
  allowedOperations: string[];
  resources: string[];
  maxInvocations: number;
  ttlSeconds: number;
  notBeforeOffsetSeconds?: number;
  revocationRef?: RevocationReference;
  constraints?: Record<string, string | number | boolean>;
}

export interface LeaseAuthorityConfig {
  maxLeaseTtlSeconds?: number;
  minLeaseTtlSeconds?: number;
  authorizedIssuerIds?: string[];
}

export type LeaseLifecycleState = "pending" | "active" | "expired";

export interface LeaseInspection {
  leaseId: string;
  lifecycleState: LeaseLifecycleState;
  remainingSeconds: number;
  issuerId: string;
  subjectId: string;
  audience: string;
  capability: string;
  allowedOperations: string[];
  delegationDepth: number;
  keyId: string;
  payloadDigestSha256: string;
}

export class LeaseIssuanceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "LeaseIssuanceError";
    this.code = code;
  }
}

function isValidExactOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return (u.protocol === "https:" || u.protocol === "http:") && u.origin === origin;
  } catch {
    return false;
  }
}

export class CapabilityLeaseAuthority {
  private readonly issuedLeases = new Map<string, CapabilityLease>();
  private readonly maxTtlSeconds: number;
  private readonly minTtlSeconds: number;
  private readonly authorizedIssuerIds: Set<string> | null;

  constructor(
    private readonly identityManager: AgentIdentityManager,
    private readonly capabilityRegistry: CapabilityRegistry,
    config: LeaseAuthorityConfig = {}
  ) {
    this.maxTtlSeconds = Math.min(config.maxLeaseTtlSeconds ?? 600, MAX_LEASE_TTL_SECONDS);
    this.minTtlSeconds = Math.max(config.minLeaseTtlSeconds ?? 5, 1);
    this.authorizedIssuerIds = config.authorizedIssuerIds ? new Set(config.authorizedIssuerIds) : null;
  }

  async issueLease(request: LeaseIssueRequest, nowMs = Date.now()): Promise<CapabilityLease> {
    // 1. Validate issuer identity & authorization
    const issuerIdentity = this.identityManager.getIdentity(request.issuerId);
    if (!issuerIdentity) {
      throw new LeaseIssuanceError("UNKNOWN_ISSUER", `Issuer identity "${request.issuerId}" does not exist.`);
    }
    if (this.authorizedIssuerIds && !this.authorizedIssuerIds.has(request.issuerId)) {
      throw new LeaseIssuanceError("UNAUTHORIZED_ISSUER", `Issuer "${request.issuerId}" is not authorized to mint leases.`);
    }
    const activeKey = issuerIdentity.keys.find((k) => k.keyId === issuerIdentity.activeKeyId);
    if (!activeKey || activeKey.status !== "active") {
      throw new LeaseIssuanceError("INACTIVE_ISSUER_KEY", `Issuer "${request.issuerId}" has no active signing key.`);
    }

    // 2. Validate capability existence & active status
    const cap = this.capabilityRegistry.getCapability(request.capability);
    if (!cap) {
      throw new LeaseIssuanceError("UNKNOWN_CAPABILITY", `Capability "${request.capability}" is not registered.`);
    }
    if (!cap.active) {
      throw new LeaseIssuanceError("INACTIVE_CAPABILITY", `Capability "${request.capability}" is currently deactivated.`);
    }

    // 3. Validate subject & audience origins
    if (!request.subjectId || !request.subjectId.trim()) {
      throw new LeaseIssuanceError("INVALID_SUBJECT", "subjectId must be a non-empty string.");
    }
    if (!isValidExactOrigin(request.subjectOrigin)) {
      throw new LeaseIssuanceError("INVALID_SUBJECT_ORIGIN", `Invalid subjectOrigin "${request.subjectOrigin}".`);
    }
    if (!isValidExactOrigin(request.audience)) {
      throw new LeaseIssuanceError("INVALID_AUDIENCE", `Invalid audience "${request.audience}".`);
    }
    if (request.audience !== cap.ownerOrigin) {
      throw new LeaseIssuanceError(
        "AUDIENCE_CAPABILITY_MISMATCH",
        `Audience "${request.audience}" does not match capability ownerOrigin "${cap.ownerOrigin}".`
      );
    }

    // 4. Validate operations (explicit, non-wildcard, defined on capability)
    if (!Array.isArray(request.allowedOperations) || request.allowedOperations.length === 0) {
      throw new LeaseIssuanceError("EMPTY_OPERATIONS", "At least one explicit operation must be requested.");
    }
    const validOps = new Set(cap.operations.map((o) => o.name));
    for (const op of request.allowedOperations) {
      if (!op || op.includes("*") || !validOps.has(op)) {
        throw new LeaseIssuanceError("INVALID_OPERATION", `Operation "${op}" is not permitted for "${cap.id}".`);
      }
    }

    // 5. Validate resource constraints (non-wildcard root, within capability prefixes, bounded invocations)
    if (!Array.isArray(request.resources) || request.resources.length === 0) {
      throw new LeaseIssuanceError("EMPTY_RESOURCES", "At least one resource constraint is required.");
    }
    for (const res of request.resources) {
      if (res === "*" || res.includes("..") || res.startsWith("/")) {
        throw new LeaseIssuanceError("OVERBROAD_RESOURCE", `Resource pattern "${res}" is rejected.`);
      }
      const allowedByCap = cap.allowedResourcePrefixes.some((prefix) =>
        matchesResourceConstraints(res.endsWith("*") ? res.slice(0, -1) : res, [`${prefix}*`])
      );
      if (!allowedByCap) {
        throw new LeaseIssuanceError(
          "RESOURCE_OUT_OF_BOUNDS",
          `Resource "${res}" falls outside capability allowed prefixes (${cap.allowedResourcePrefixes.join(", ")}).`
        );
      }
    }
    if (
      !Number.isInteger(request.maxInvocations) ||
      request.maxInvocations < 1 ||
      request.maxInvocations > cap.maxInvocationsCap
    ) {
      throw new LeaseIssuanceError(
        "INVALID_MAX_INVOCATIONS",
        `maxInvocations must be an integer in [1, ${cap.maxInvocationsCap}].`
      );
    }

    // 6. Validate duration bounds
    const effectiveMaxTtl = Math.min(this.maxTtlSeconds, cap.maxTtlSeconds);
    if (
      !Number.isInteger(request.ttlSeconds) ||
      request.ttlSeconds < this.minTtlSeconds ||
      request.ttlSeconds > effectiveMaxTtl
    ) {
      throw new LeaseIssuanceError(
        "EXCESSIVE_DURATION",
        `ttlSeconds must be an integer in [${this.minTtlSeconds}, ${effectiveMaxTtl}].`
      );
    }

    const nbfOffsetMs = (request.notBeforeOffsetSeconds ?? 0) * 1000;
    const issuedAt = new Date(nowMs).toISOString();
    const notBefore = new Date(nowMs + nbfOffsetMs).toISOString();
    const expiresAt = new Date(nowMs + nbfOffsetMs + request.ttlSeconds * 1000).toISOString();

    const nonce = generateNonceHex(16);
    const leaseId = `lease_${generateNonceHex(12).slice(0, 16)}`;

    const payload: CapabilityLeasePayload = {
      schemaVersion: CAPABILITY_LEASE_SCHEMA_VERSION,
      leaseId,
      issuer: {
        id: issuerIdentity.agentId,
        origin: issuerIdentity.origin,
        keyId: issuerIdentity.activeKeyId,
      },
      subject: {
        id: request.subjectId,
        origin: request.subjectOrigin,
      },
      audience: request.audience,
      capability: cap.id,
      allowedOperations: Array.from(new Set(request.allowedOperations)),
      resourceConstraints: {
        resources: Array.from(new Set(request.resources)),
        maxInvocations: request.maxInvocations,
        ...(request.constraints ? { constraints: request.constraints } : {}),
      },
      issuedAt,
      notBefore,
      expiresAt,
      nonce,
      parentLeaseId: null,
      delegationDepth: 0,
      revocationRef: request.revocationRef ?? {
        mode: "local-ledger",
        epoch: "oaw-02-local",
      },
    };

    // 7. Deterministic canonical serialization & ECDSA P-256 signature via non-extractable key
    const canonical = canonicalizeLeasePayload(payload);
    const privateKey = this.identityManager.getActivePrivateKey(request.issuerId);
    const { signature, payloadDigestSha256 } = await signCanonicalPayload(privateKey, canonical);

    const signedLease: CapabilityLease = {
      ...payload,
      signature: {
        algorithm: "ECDSA-P256-SHA256",
        keyId: issuerIdentity.activeKeyId,
        signature,
        payloadDigestSha256,
      },
    };

    const structural = validateCapabilityLease(signedLease, { nowMs: nowMs + nbfOffsetMs });
    if (!structural.valid) {
      throw new LeaseIssuanceError(
        "INTERNAL_CONTRACT_VIOLATION",
        `Generated lease failed contract validation: ${structural.issues.map((i) => i.code).join(", ")}`
      );
    }

    this.issuedLeases.set(signedLease.leaseId, structuredClone(signedLease));
    return structuredClone(signedLease);
  }

  listIssuedLeases(): CapabilityLease[] {
    return Array.from(this.issuedLeases.values()).map((l) => structuredClone(l));
  }

  getLease(leaseId: string): CapabilityLease | null {
    const found = this.issuedLeases.get(leaseId);
    return found ? structuredClone(found) : null;
  }

  importLease(serializedJson: string): CapabilityLease {
    const lease = deserializeLease(serializedJson);
    this.issuedLeases.set(lease.leaseId, structuredClone(lease));
    return structuredClone(lease);
  }
}

export function serializeLease(lease: CapabilityLease): string {
  return JSON.stringify(lease, null, 2);
}

export function deserializeLease(rawJson: string): CapabilityLease {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new LeaseIssuanceError("MALFORMED_SERIALIZATION", "Lease JSON could not be parsed.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new LeaseIssuanceError("MALFORMED_SERIALIZATION", "Deserialized lease must be a JSON object.");
  }
  const candidate = parsed as CapabilityLease;
  if (candidate.schemaVersion !== CAPABILITY_LEASE_SCHEMA_VERSION) {
    throw new LeaseIssuanceError(
      "UNSUPPORTED_SCHEMA_VERSION",
      `Unsupported lease schemaVersion "${String((parsed as Record<string, unknown>).schemaVersion)}".`
    );
  }
  return candidate;
}

export function inspectLease(lease: CapabilityLease, nowMs = Date.now()): LeaseInspection {
  const nbfMs = Date.parse(lease.notBefore);
  const expMs = Date.parse(lease.expiresAt);
  let lifecycleState: LeaseLifecycleState = "active";
  if (nowMs < nbfMs) {
    lifecycleState = "pending";
  } else if (nowMs > expMs) {
    lifecycleState = "expired";
  }
  return {
    leaseId: lease.leaseId,
    lifecycleState,
    remainingSeconds: Math.max(0, Math.floor((expMs - nowMs) / 1000)),
    issuerId: lease.issuer.id,
    subjectId: lease.subject.id,
    audience: lease.audience,
    capability: lease.capability,
    allowedOperations: [...lease.allowedOperations],
    delegationDepth: lease.delegationDepth,
    keyId: lease.signature.keyId,
    payloadDigestSha256: lease.signature.payloadDigestSha256,
  };
}

export * from "./adaptive";

