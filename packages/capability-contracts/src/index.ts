/**
 * AttestLease Capability Lease Contract (v1)
 *
 * Defines the versioned capability lease schema, canonical serialization,
 * signature coverage, and deterministic validation order.
 */

export const CAPABILITY_LEASE_SCHEMA_VERSION = "attestlease.capability-lease/v1" as const;

export const MAX_DELEGATION_DEPTH = 10;
export const MAX_LEASE_TTL_SECONDS = 3600;
export const DEFAULT_CLOCK_SKEW_SECONDS = 30;

export type LeaseSignatureAlgorithm = "ECDSA-P256-SHA256";

export interface LeasePrincipal {
  /** Stable identifier (e.g., origin URL or agent URI) */
  id: string;
  /** Web origin owning the principal */
  origin: string;
  /** Optional public key thumbprint (SHA-256 hex of SPKI/JWK) */
  keyId?: string;
}

export interface ResourceConstraints {
  /** Allowed resource URI prefixes or exact identifiers */
  resources: string[];
  /** Maximum number of invocations permitted under this lease (1 = single-use) */
  maxInvocations: number;
  /** Optional additional key-value scalar constraints (e.g., maxAmount, region) */
  constraints?: Record<string, string | number | boolean>;
}

export interface RevocationReference {
  /** Revocation check mode supported by this lease */
  mode: "local-ledger" | "authoritative-endpoint" | "hybrid";
  /** Optional HTTPS URL for authoritative revocation status lookup */
  endpointUrl?: string;
  /** Optional hash-chain epoch or snapshot identifier */
  epoch?: string;
}

export interface LeaseSignatureMetadata {
  algorithm: LeaseSignatureAlgorithm;
  keyId: string;
  /** Base64url-encoded IEEE P1363 ECDSA signature over canonical signed payload */
  signature: string;
  /** SHA-256 hex digest of the canonical UTF-8 payload covered by the signature */
  payloadDigestSha256: string;
}

/**
 * The canonical payload covered by the cryptographic signature.
 * Every field EXCEPT `signature` is covered to prevent tampering or downgrade.
 */
export interface CapabilityLeasePayload {
  schemaVersion: typeof CAPABILITY_LEASE_SCHEMA_VERSION;
  leaseId: string;
  issuer: LeasePrincipal;
  subject: LeasePrincipal;
  audience: string;
  capability: string;
  allowedOperations: string[];
  resourceConstraints: ResourceConstraints;
  issuedAt: string;
  notBefore: string;
  expiresAt: string;
  nonce: string;
  parentLeaseId: string | null;
  delegationDepth: number;
  revocationRef: RevocationReference;
}

/**
 * Full signed capability lease envelope.
 */
export interface CapabilityLease extends CapabilityLeasePayload {
  signature: LeaseSignatureMetadata;
}

export interface ValidationIssue {
  step: number;
  code: string;
  field: string;
  message: string;
}

export interface LeaseValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

/**
 * Deterministic canonical JSON serialization (sorted object keys, no extraneous whitespace).
 * Used to produce the exact byte sequence hashed and signed by Web Crypto ECDSA P-256.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`);
  return `{${entries.join(",")}}`;
}

/**
 * Extract the exact unsigned payload covered by the lease signature.
 */
export function extractSignablePayload(lease: CapabilityLease | CapabilityLeasePayload): CapabilityLeasePayload {
  return {
    schemaVersion: lease.schemaVersion,
    leaseId: lease.leaseId,
    issuer: lease.issuer,
    subject: lease.subject,
    audience: lease.audience,
    capability: lease.capability,
    allowedOperations: lease.allowedOperations,
    resourceConstraints: lease.resourceConstraints,
    issuedAt: lease.issuedAt,
    notBefore: lease.notBefore,
    expiresAt: lease.expiresAt,
    nonce: lease.nonce,
    parentLeaseId: lease.parentLeaseId,
    delegationDepth: lease.delegationDepth,
    revocationRef: lease.revocationRef,
  };
}

export function canonicalizeLeasePayload(lease: CapabilityLease | CapabilityLeasePayload): string {
  return canonicalizeJson(extractSignablePayload(lease));
}

function isValidHttpOrigin(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return (u.protocol === "https:" || u.protocol === "http:") && u.origin === urlStr;
  } catch {
    return false;
  }
}

function isValidIsoTimestamp(ts: string): boolean {
  if (typeof ts !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(ts)) {
    return false;
  }
  return !Number.isNaN(Date.parse(ts));
}

/**
 * Deterministic 10-step validation order for a CapabilityLease (structural & temporal).
 * Cryptographic signature verification, replay-cache check, and revocation lookup
 * are layered on top in steps 11-13 by the verification pipeline.
 */
export function validateCapabilityLease(
  input: unknown,
  options?: { nowMs?: number; clockSkewSeconds?: number }
): LeaseValidationResult {
  const issues: ValidationIssue[] = [];
  const nowMs = options?.nowMs ?? Date.now();
  const skewMs = (options?.clockSkewSeconds ?? DEFAULT_CLOCK_SKEW_SECONDS) * 1000;

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      issues: [{ step: 1, code: "INVALID_ENVELOPE", field: "$", message: "Lease must be a JSON object." }],
    };
  }

  const lease = input as Partial<CapabilityLease>;

  // Step 1: Schema version
  if (lease.schemaVersion !== CAPABILITY_LEASE_SCHEMA_VERSION) {
    issues.push({
      step: 1,
      code: "UNSUPPORTED_SCHEMA_VERSION",
      field: "schemaVersion",
      message: `Expected "${CAPABILITY_LEASE_SCHEMA_VERSION}".`,
    });
  }

  // Step 2: Lease identifier
  if (typeof lease.leaseId !== "string" || !/^[a-zA-Z0-9._-]{8,128}$/.test(lease.leaseId)) {
    issues.push({
      step: 2,
      code: "INVALID_LEASE_ID",
      field: "leaseId",
      message: "leaseId must be 8-128 ASCII characters [a-zA-Z0-9._-].",
    });
  }

  // Step 3: Issuer, Subject, Audience
  for (const role of ["issuer", "subject"] as const) {
    const p = lease[role];
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !p.id.trim() || !isValidHttpOrigin(p.origin)) {
      issues.push({
        step: 3,
        code: `INVALID_${role.toUpperCase()}`,
        field: role,
        message: `${role} must contain non-empty id and a valid HTTP(S) origin.`,
      });
    }
  }
  if (typeof lease.audience !== "string" || !isValidHttpOrigin(lease.audience)) {
    issues.push({
      step: 3,
      code: "INVALID_AUDIENCE",
      field: "audience",
      message: "audience must be a valid exact HTTP(S) origin.",
    });
  }

  // Step 4: Capability & allowedOperations
  if (typeof lease.capability !== "string" || !/^[a-zA-Z0-9._:-]{3,128}$/.test(lease.capability)) {
    issues.push({
      step: 4,
      code: "INVALID_CAPABILITY",
      field: "capability",
      message: "capability must be 3-128 characters [a-zA-Z0-9._:-].",
    });
  }
  if (
    !Array.isArray(lease.allowedOperations) ||
    lease.allowedOperations.length === 0 ||
    !lease.allowedOperations.every((op) => typeof op === "string" && op.trim().length > 0 && op !== "*")
  ) {
    issues.push({
      step: 4,
      code: "INVALID_ALLOWED_OPERATIONS",
      field: "allowedOperations",
      message: "allowedOperations must be a non-empty list of explicit operation names (wildcards forbidden).",
    });
  }

  // Step 5: Resource constraints
  const rc = lease.resourceConstraints;
  if (
    !rc ||
    typeof rc !== "object" ||
    !Array.isArray(rc.resources) ||
    rc.resources.length === 0 ||
    !rc.resources.every((r) => typeof r === "string" && r.trim().length > 0) ||
    !Number.isInteger(rc.maxInvocations) ||
    rc.maxInvocations < 1 ||
    rc.maxInvocations > 100
  ) {
    issues.push({
      step: 5,
      code: "INVALID_RESOURCE_CONSTRAINTS",
      field: "resourceConstraints",
      message: "resourceConstraints requires non-empty resources[] and integer maxInvocations in [1, 100].",
    });
  }

  // Step 6: Timestamps & temporal bounds (clock-skew aware)
  const validIssued = isValidIsoTimestamp(lease.issuedAt ?? "");
  const validNotBefore = isValidIsoTimestamp(lease.notBefore ?? "");
  const validExpires = isValidIsoTimestamp(lease.expiresAt ?? "");
  if (!validIssued || !validNotBefore || !validExpires) {
    issues.push({
      step: 6,
      code: "INVALID_TIMESTAMPS",
      field: "issuedAt|notBefore|expiresAt",
      message: "issuedAt, notBefore, and expiresAt must be UTC ISO-8601 timestamps ending in Z.",
    });
  } else {
    const iat = Date.parse(lease.issuedAt!);
    const nbf = Date.parse(lease.notBefore!);
    const exp = Date.parse(lease.expiresAt!);
    if (exp <= nbf) {
      issues.push({ step: 6, code: "EXPIRES_BEFORE_NBF", field: "expiresAt", message: "expiresAt must be strictly after notBefore." });
    }
    if ((exp - iat) / 1000 > MAX_LEASE_TTL_SECONDS) {
      issues.push({
        step: 6,
        code: "TTL_EXCEEDS_MAXIMUM",
        field: "expiresAt",
        message: `Lease TTL exceeds maximum ${MAX_LEASE_TTL_SECONDS}s.`,
      });
    }
    if (nowMs + skewMs < nbf) {
      issues.push({ step: 6, code: "LEASE_NOT_YET_VALID", field: "notBefore", message: "Lease is not yet active." });
    }
    if (nowMs - skewMs > exp) {
      issues.push({ step: 6, code: "LEASE_EXPIRED", field: "expiresAt", message: "Lease has expired." });
    }
  }

  // Step 7: Single-use / replay protection nonce
  if (typeof lease.nonce !== "string" || !/^[a-fA-F0-9]{24,128}$/.test(lease.nonce)) {
    issues.push({
      step: 7,
      code: "INVALID_NONCE",
      field: "nonce",
      message: "nonce must be a 24-128 char hex CSPRNG value (minimum 96 bits of entropy).",
    });
  }

  // Step 8: Delegation depth & parentLeaseId consistency
  const depth = lease.delegationDepth;
  if (typeof depth !== "number" || !Number.isInteger(depth) || depth < 0 || depth > MAX_DELEGATION_DEPTH) {
    issues.push({
      step: 8,
      code: "INVALID_DELEGATION_DEPTH",
      field: "delegationDepth",
      message: `delegationDepth must be an integer in [0, ${MAX_DELEGATION_DEPTH}].`,
    });
  } else if (depth === 0 && lease.parentLeaseId !== null) {
    issues.push({
      step: 8,
      code: "ROOT_LEASE_HAS_PARENT",
      field: "parentLeaseId",
      message: "Root leases (delegationDepth === 0) must set parentLeaseId to null.",
    });
  } else if (depth > 0 && (typeof lease.parentLeaseId !== "string" || !lease.parentLeaseId.trim())) {
    issues.push({
      step: 8,
      code: "DELEGATED_LEASE_MISSING_PARENT",
      field: "parentLeaseId",
      message: "Delegated leases (delegationDepth > 0) must reference a non-empty parentLeaseId.",
    });
  }

  // Step 9: Revocation reference
  const rev = lease.revocationRef;
  if (!rev || typeof rev !== "object" || !["local-ledger", "authoritative-endpoint", "hybrid"].includes(rev.mode)) {
    issues.push({
      step: 9,
      code: "INVALID_REVOCATION_REF",
      field: "revocationRef",
      message: "revocationRef.mode must be local-ledger, authoritative-endpoint, or hybrid.",
    });
  } else if ((rev.mode === "authoritative-endpoint" || rev.mode === "hybrid") && !rev.endpointUrl) {
    issues.push({
      step: 9,
      code: "MISSING_REVOCATION_ENDPOINT",
      field: "revocationRef.endpointUrl",
      message: "endpointUrl is required when revocationRef.mode uses an authoritative endpoint.",
    });
  }

  // Step 10: Signature metadata presence
  const sig = lease.signature;
  if (
    !sig ||
    typeof sig !== "object" ||
    sig.algorithm !== "ECDSA-P256-SHA256" ||
    typeof sig.keyId !== "string" ||
    !sig.keyId.trim() ||
    typeof sig.signature !== "string" ||
    sig.signature.length < 32 ||
    typeof sig.payloadDigestSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(sig.payloadDigestSha256)
  ) {
    issues.push({
      step: 10,
      code: "INVALID_SIGNATURE_METADATA",
      field: "signature",
      message: "signature must specify ECDSA-P256-SHA256, keyId, base64url signature, and 64-char SHA-256 hex digest.",
    });
  }

  return { valid: issues.length === 0, issues };
}

/**
 * Validates monotonic attenuation rules between a parent lease and a delegated child lease.
 * Child leases may ONLY narrow (never expand) operations, expiration, invocations, or depth.
 */
export function validateAttenuation(parent: CapabilityLease, child: CapabilityLease): LeaseValidationResult {
  const issues: ValidationIssue[] = [];

  if (child.parentLeaseId !== parent.leaseId) {
    issues.push({ step: 1, code: "PARENT_MISMATCH", field: "parentLeaseId", message: "Child parentLeaseId does not match parent.leaseId." });
  }
  if (child.delegationDepth !== parent.delegationDepth + 1) {
    issues.push({ step: 2, code: "DEPTH_MISMATCH", field: "delegationDepth", message: "Child delegationDepth must equal parent.delegationDepth + 1." });
  }
  if (child.capability !== parent.capability) {
    issues.push({ step: 3, code: "CAPABILITY_ESCALATION", field: "capability", message: "Child cannot change capability identifier." });
  }
  const parentOps = new Set(parent.allowedOperations);
  for (const op of child.allowedOperations) {
    if (!parentOps.has(op)) {
      issues.push({ step: 4, code: "OPERATION_ESCALATION", field: "allowedOperations", message: `Operation "${op}" is not permitted by parent lease.` });
    }
  }
  if (Date.parse(child.expiresAt) > Date.parse(parent.expiresAt)) {
    issues.push({ step: 5, code: "EXPIRY_ESCALATION", field: "expiresAt", message: "Child expiresAt cannot exceed parent expiresAt." });
  }
  if (Date.parse(child.notBefore) < Date.parse(parent.notBefore)) {
    issues.push({ step: 6, code: "NBF_ESCALATION", field: "notBefore", message: "Child notBefore cannot precede parent notBefore." });
  }
  if (child.resourceConstraints.maxInvocations > parent.resourceConstraints.maxInvocations) {
    issues.push({ step: 7, code: "INVOCATION_ESCALATION", field: "resourceConstraints.maxInvocations", message: "Child maxInvocations cannot exceed parent maxInvocations." });
  }
  if (child.nonce === parent.nonce) {
    issues.push({ step: 8, code: "NONCE_REUSE", field: "nonce", message: "Child lease must generate a fresh nonce distinct from parent." });
  }

  return { valid: issues.length === 0, issues };
}

export * from "./registry";

