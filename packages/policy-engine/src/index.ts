import {
  CAPABILITY_LEASE_SCHEMA_VERSION,
  DEFAULT_CLOCK_SKEW_SECONDS,
  canonicalizeLeasePayload,
  matchesResourceConstraints,
  validateCapabilityLease,
  type CapabilityLease,
  type CapabilityRegistry,
} from "@agenticvaradhi/capability-contracts";
import {
  verifyCanonicalPayload,
  type TrustedIssuerRegistry,
} from "@agenticvaradhi/crypto";

export interface VerificationCheckItem {
  id: string;
  label: string;
  passed: boolean;
  code: string;
  detail: string;
}

export interface VerificationRequestContext {
  expectedAudience: string;
  expectedOrigin: string;
  requestedCapability: string;
  requestedOperation: string;
  requestedResource: string;
  expectedSubjectId?: string;
  nowMs?: number;
  clockSkewSeconds?: number;
  allowRetiredKeys?: boolean;
}

export interface LeaseVerificationReport {
  authorized: boolean;
  decision: "ALLOW" | "DENY";
  errorCode: string | null;
  summary: string;
  verifiedAt: string;
  leaseId: string | null;
  checks: VerificationCheckItem[];
  securityNotice: string;
}

/**
 * Independent, deny-by-default Capability Lease Verification Engine.
 * Operates completely independently from CapabilityLeaseAuthority using only
 * TrustedIssuerRegistry public keys and local capability metadata.
 */
export class LeaseVerificationEngine {
  constructor(
    private readonly trustedIssuers: TrustedIssuerRegistry,
    private readonly capabilityRegistry?: CapabilityRegistry
  ) {}

  async verify(
    rawLease: unknown,
    context: VerificationRequestContext
  ): Promise<LeaseVerificationReport> {
    const checks: VerificationCheckItem[] = [];
    const nowMs = context.nowMs ?? Date.now();
    const clockSkewSeconds = context.clockSkewSeconds ?? DEFAULT_CLOCK_SKEW_SECONDS;
    const verifiedAt = new Date(nowMs).toISOString();
    const securityNotice =
      "OAW-02 independent verification enforces schema, ECDSA P-256 signature, issuer trust, audience/origin, operation/resource, and temporal bounds. Authoritative replay consumption and distributed revocation enforcement are scheduled for OAW-04.";

    const fail = (errorCode: string, summary: string, leaseId: string | null = null): LeaseVerificationReport => ({
      authorized: false,
      decision: "DENY",
      errorCode,
      summary,
      verifiedAt,
      leaseId,
      checks,
      securityNotice,
    });

    // 1. Envelope & Schema Validation
    if (!rawLease || typeof rawLease !== "object" || Array.isArray(rawLease)) {
      checks.push({
        id: "schema",
        label: "Schema & Contract Version",
        passed: false,
        code: "MISSING_OR_INVALID_LEASE",
        detail: "No valid capability lease object was provided.",
      });
      return fail("MISSING_OR_INVALID_LEASE", "Capability lease is missing or malformed.");
    }

    const lease = rawLease as CapabilityLease;
    const leaseId = typeof lease.leaseId === "string" ? lease.leaseId : null;

    if (lease.schemaVersion !== CAPABILITY_LEASE_SCHEMA_VERSION) {
      checks.push({
        id: "schema",
        label: "Schema & Contract Version",
        passed: false,
        code: "UNSUPPORTED_SCHEMA_VERSION",
        detail: `Unsupported schemaVersion "${String((rawLease as Record<string, unknown>).schemaVersion)}".`,
      });
      return fail("UNSUPPORTED_SCHEMA_VERSION", "Unsupported capability lease contract version.", leaseId);
    }

    const structural = validateCapabilityLease(lease, { nowMs, clockSkewSeconds });
    const temporalCodes = new Set(["LEASE_EXPIRED", "LEASE_NOT_YET_VALID", "EXPIRES_BEFORE_NBF", "TTL_EXCEEDS_MAXIMUM", "INVALID_TIMESTAMPS"]);
    const nonTemporalIssues = structural.issues.filter((i) => !temporalCodes.has(i.code));
    const temporalIssues = structural.issues.filter((i) => temporalCodes.has(i.code));

    checks.push({
      id: "schema",
      label: "Schema, Nonce & Metadata",
      passed: nonTemporalIssues.length === 0,
      code: nonTemporalIssues[0]?.code ?? "OK",
      detail:
        nonTemporalIssues.length === 0
          ? `Contract ${CAPABILITY_LEASE_SCHEMA_VERSION} fields, nonce, and parent metadata valid.`
          : nonTemporalIssues.map((i) => `${i.code}: ${i.message}`).join("; "),
    });

    if (nonTemporalIssues.length > 0) {
      return fail(nonTemporalIssues[0].code, nonTemporalIssues[0].message, leaseId);
    }

    // 2. Issuer Trust & Key Lifecycle Check
    const issuerKeyCheck = await this.trustedIssuers.resolveAndVerifyIssuerKey({
      issuerId: lease.issuer.id,
      issuerOrigin: lease.issuer.origin,
      keyId: lease.signature.keyId,
      nowMs,
      allowRetiredForVerification: context.allowRetiredKeys ?? false,
    });
    checks.push({
      id: "issuer-trust",
      label: "Issuer Trust & Key Status",
      passed: issuerKeyCheck.trusted,
      code: issuerKeyCheck.code,
      detail: issuerKeyCheck.message,
    });
    if (!issuerKeyCheck.trusted || !issuerKeyCheck.publicKey) {
      return fail(issuerKeyCheck.code, issuerKeyCheck.message, leaseId);
    }

    // Also verify issuer.keyId consistency if present on issuer principal
    if (lease.issuer.keyId && lease.issuer.keyId !== lease.signature.keyId) {
      checks.push({
        id: "key-binding",
        label: "Issuer Key Binding",
        passed: false,
        code: "KEY_ID_MISMATCH",
        detail: `issuer.keyId "${lease.issuer.keyId}" does not match signature.keyId "${lease.signature.keyId}".`,
      });
      return fail("KEY_ID_MISMATCH", "Issuer keyId does not match signature keyId.", leaseId);
    }

    // 3. Cryptographic Signature & Canonical Digest Verification
    const canonicalPayload = canonicalizeLeasePayload(lease);
    const sigValid = await verifyCanonicalPayload(
      issuerKeyCheck.publicKey,
      canonicalPayload,
      lease.signature.signature,
      lease.signature.payloadDigestSha256
    );
    checks.push({
      id: "signature",
      label: "ECDSA P-256 Signature & Digest",
      passed: sigValid,
      code: sigValid ? "OK" : "INVALID_SIGNATURE",
      detail: sigValid
        ? `Verified ECDSA-P256-SHA256 signature with key ${lease.signature.keyId}.`
        : "Signature or SHA-256 canonical payload digest verification failed.",
    });
    if (!sigValid) {
      return fail("INVALID_SIGNATURE", "Capability lease signature verification failed.", leaseId);
    }

    // 4. Temporal Bounds & Clock Skew
    checks.push({
      id: "temporal",
      label: "Expiry, Not-Before & Clock Skew",
      passed: temporalIssues.length === 0,
      code: temporalIssues[0]?.code ?? "OK",
      detail:
        temporalIssues.length === 0
          ? `Active within [${lease.notBefore}, ${lease.expiresAt}] (±${clockSkewSeconds}s skew).`
          : temporalIssues.map((i) => `${i.code}: ${i.message}`).join("; "),
    });
    if (temporalIssues.length > 0) {
      return fail(temporalIssues[0].code, temporalIssues[0].message, leaseId);
    }

    // 5. Subject Check (if pinned by caller context)
    if (context.expectedSubjectId && lease.subject.id !== context.expectedSubjectId) {
      checks.push({
        id: "subject",
        label: "Subject Binding",
        passed: false,
        code: "SUBJECT_MISMATCH",
        detail: `Lease subject "${lease.subject.id}" does not match expected "${context.expectedSubjectId}".`,
      });
      return fail("SUBJECT_MISMATCH", "Lease subject does not match caller identity.", leaseId);
    } else {
      checks.push({
        id: "subject",
        label: "Subject Binding",
        passed: true,
        code: "OK",
        detail: `Subject ${lease.subject.id} (${lease.subject.origin}).`,
      });
    }

    // 6. Audience & Target Origin Enforcement
    const audienceOk = lease.audience === context.expectedAudience && lease.audience === context.expectedOrigin;
    checks.push({
      id: "audience",
      label: "Audience & Target Origin",
      passed: audienceOk,
      code: audienceOk ? "OK" : "AUDIENCE_MISMATCH",
      detail: audienceOk
        ? `Audience matches target origin ${context.expectedOrigin}.`
        : `Lease audience "${lease.audience}" does not match expected origin "${context.expectedOrigin}".`,
    });
    if (!audienceOk) {
      return fail("AUDIENCE_MISMATCH", "Lease audience does not match target service origin.", leaseId);
    }

    // 7. Capability Match (+ optional registry active check)
    let capOk = lease.capability === context.requestedCapability;
    let capDetail = capOk
      ? `Capability "${lease.capability}" matches requested capability.`
      : `Lease capability "${lease.capability}" does not match requested "${context.requestedCapability}".`;
    let capCode = capOk ? "OK" : "CAPABILITY_MISMATCH";

    if (capOk && this.capabilityRegistry) {
      const regCap = this.capabilityRegistry.getCapability(context.requestedCapability);
      if (!regCap || !regCap.active) {
        capOk = false;
        capCode = "CAPABILITY_INACTIVE_OR_UNKNOWN";
        capDetail = `Capability "${context.requestedCapability}" is unknown or deactivated in the service registry.`;
      }
    }
    checks.push({
      id: "capability",
      label: "Capability Match",
      passed: capOk,
      code: capCode,
      detail: capDetail,
    });
    if (!capOk) {
      return fail(capCode, capDetail, leaseId);
    }

    // 8. Operation Authorization
    const opOk = lease.allowedOperations.includes(context.requestedOperation);
    checks.push({
      id: "operation",
      label: "Operation Authorization",
      passed: opOk,
      code: opOk ? "OK" : "OPERATION_NOT_PERMITTED",
      detail: opOk
        ? `Operation "${context.requestedOperation}" is explicitly authorized.`
        : `Operation "${context.requestedOperation}" is not in allowedOperations [${lease.allowedOperations.join(", ")}].`,
    });
    if (!opOk) {
      return fail("OPERATION_NOT_PERMITTED", `Operation "${context.requestedOperation}" is not permitted by this lease.`, leaseId);
    }

    // 9. Resource Constraint Enforcement
    const resOk = matchesResourceConstraints(
      context.requestedResource,
      lease.resourceConstraints.resources
    );
    checks.push({
      id: "resource",
      label: "Resource Constraints",
      passed: resOk,
      code: resOk ? "OK" : "RESOURCE_NOT_PERMITTED",
      detail: resOk
        ? `Resource "${context.requestedResource}" matches lease constraints.`
        : `Resource "${context.requestedResource}" is outside allowed resources [${lease.resourceConstraints.resources.join(", ")}].`,
    });
    if (!resOk) {
      return fail("RESOURCE_NOT_PERMITTED", `Resource "${context.requestedResource}" is not permitted by this lease.`, leaseId);
    }

    return {
      authorized: true,
      decision: "ALLOW",
      errorCode: null,
      summary: `Authorized ${context.requestedOperation} on ${context.requestedResource} via lease ${lease.leaseId}.`,
      verifiedAt,
      leaseId: lease.leaseId,
      checks,
      securityNotice,
    };
  }
}

export interface PolicyDecision {
  allowed: boolean;
  reason: string;
  evaluatedRules: string[];
}
