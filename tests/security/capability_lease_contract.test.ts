import { describe, expect, it } from "vitest";
import {
  CAPABILITY_LEASE_SCHEMA_VERSION,
  canonicalizeJson,
  canonicalizeLeasePayload,
  validateAttenuation,
  validateCapabilityLease,
} from "@agenticvaradhi/capability-contracts";
import { verifyCanonicalPayload } from "@agenticvaradhi/crypto";
import { createSignedTestLease } from "@agenticvaradhi/test-utils";

describe("Capability Lease Contract v1", () => {
  it("serializes JSON canonically independent of key order", () => {
    const a = canonicalizeJson({ b: 1, a: { d: 4, c: 3 } });
    const b = canonicalizeJson({ a: { c: 3, d: 4 }, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":{"c":3,"d":4},"b":1}');
  });

  it("validates a freshly signed ECDSA P-256 capability lease", async () => {
    const { lease, keyPair } = await createSignedTestLease();
    const res = validateCapabilityLease(lease);
    expect(res.valid).toBe(true);
    expect(res.issues).toHaveLength(0);
    expect(lease.schemaVersion).toBe(CAPABILITY_LEASE_SCHEMA_VERSION);

    const sigOk = await verifyCanonicalPayload(
      keyPair.publicKey,
      canonicalizeLeasePayload(lease),
      lease.signature.signature,
      lease.signature.payloadDigestSha256
    );
    expect(sigOk).toBe(true);
  });

  it("detects 1-byte tampering against ECDSA P-256 signature and SHA-256 digest", async () => {
    const { lease, keyPair } = await createSignedTestLease();
    const tampered = { ...lease, allowedOperations: ["read_record", "delete_record"] };
    const sigOk = await verifyCanonicalPayload(
      keyPair.publicKey,
      canonicalizeLeasePayload(tampered),
      tampered.signature.signature,
      tampered.signature.payloadDigestSha256
    );
    expect(sigOk).toBe(false);
  });

  it("rejects wildcard operations, expired leases, and root leases with parentLeaseId", async () => {
    const { lease } = await createSignedTestLease({
      allowedOperations: ["*"],
      expiresAt: "2020-01-01T00:00:00.000Z",
      parentLeaseId: "lease_parent_unexpected",
      delegationDepth: 0,
    });
    const res = validateCapabilityLease(lease);
    expect(res.valid).toBe(false);
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain("INVALID_ALLOWED_OPERATIONS");
    expect(codes).toContain("LEASE_EXPIRED");
    expect(codes).toContain("ROOT_LEASE_HAS_PARENT");
  });

  it("enforces monotonic parent-child attenuation and rejects privilege escalation", async () => {
    const { lease: parent } = await createSignedTestLease({
      allowedOperations: ["read_record", "verify_lease"],
      resourceConstraints: { resources: ["records/public/*"], maxInvocations: 2 },
    });
    const { lease: validChild } = await createSignedTestLease({
      parentLeaseId: parent.leaseId,
      delegationDepth: 1,
      allowedOperations: ["read_record"],
      expiresAt: parent.expiresAt,
      notBefore: parent.notBefore,
      resourceConstraints: { resources: ["records/public/*"], maxInvocations: 1 },
    });
    expect(validateAttenuation(parent, validChild).valid).toBe(true);

    const { lease: escalatedChild } = await createSignedTestLease({
      parentLeaseId: parent.leaseId,
      delegationDepth: 1,
      allowedOperations: ["read_record", "write_admin"],
      expiresAt: new Date(Date.parse(parent.expiresAt) + 60_000).toISOString(),
      notBefore: parent.notBefore,
      resourceConstraints: { resources: ["records/public/*"], maxInvocations: 5 },
    });
    const esc = validateAttenuation(parent, escalatedChild);
    expect(esc.valid).toBe(false);
    const codes = esc.issues.map((i) => i.code);
    expect(codes).toContain("OPERATION_ESCALATION");
    expect(codes).toContain("EXPIRY_ESCALATION");
    expect(codes).toContain("INVOCATION_ESCALATION");
  });
});
