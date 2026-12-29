import { describe, expect, it } from "vitest";
import { CapabilityRegistry } from "@agenticvaradhi/capability-contracts";
import { AgentIdentityManager, TrustedIssuerRegistry } from "@agenticvaradhi/crypto";
import {
  CapabilityLeaseAuthority,
  LeaseIssuanceError,
  deserializeLease,
  serializeLease,
} from "@agenticvaradhi/lease-authority";
import { LeaseVerificationEngine } from "@agenticvaradhi/policy-engine";

async function setupHarness() {
  const mgr = new AgentIdentityManager();
  const capReg = new CapabilityRegistry();
  const trusted = new TrustedIssuerRegistry();
  const issuer = await mgr.createIdentity({
    agentId: "urn:attestlease:agent:workbench-authority",
    displayName: "Workbench Authority",
    origin: "http://127.0.0.1:4173",
  });
  await trusted.registerTrustedIssuer(issuer);

  const rogueIssuer = await mgr.createIdentity({
    agentId: "urn:attestlease:agent:rogue-issuer",
    displayName: "Untrusted Rogue",
    origin: "http://127.0.0.1:4173",
  });

  const authority = new CapabilityLeaseAuthority(mgr, capReg, { maxLeaseTtlSeconds: 600 });
  const verifier = new LeaseVerificationEngine(trusted, capReg);
  return { mgr, capReg, trusted, issuer, rogueIssuer, authority, verifier };
}

describe("Capability Lease Authority & Adversarial Security Verification", () => {
  it("issues, serializes, deserializes, and independently verifies a valid lease", async () => {
    const { issuer, authority, verifier } = await setupHarness();
    const lease = await authority.issueLease({
      issuerId: issuer.agentId,
      subjectId: "urn:attestlease:agent:session",
      subjectOrigin: "http://127.0.0.1:4173",
      audience: "http://localhost:4174",
      capability: "attestlease:records:catalog",
      allowedOperations: ["list_records"],
      resources: ["records/public/*"],
      maxInvocations: 2,
      ttlSeconds: 120,
    });

    const roundTrip = deserializeLease(serializeLease(lease));
    const report = await verifier.verify(roundTrip, {
      expectedAudience: "http://localhost:4174",
      expectedOrigin: "http://localhost:4174",
      requestedCapability: "attestlease:records:catalog",
      requestedOperation: "list_records",
      requestedResource: "records/public/oaw-spec-summary",
    });

    expect(report.authorized).toBe(true);
    expect(report.decision).toBe("ALLOW");
    expect(report.errorCode).toBeNull();
  });

  it("rejects excessive duration, invalid operations, invalid audience, overbroad resources, and malformed JSON", async () => {
    const { issuer, authority } = await setupHarness();

    await expect(
      authority.issueLease({
        issuerId: issuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "http://localhost:4174",
        capability: "attestlease:records:catalog",
        allowedOperations: ["list_records"],
        resources: ["records/public/*"],
        maxInvocations: 1,
        ttlSeconds: 99999,
      })
    ).rejects.toMatchObject({ code: "EXCESSIVE_DURATION" });

    await expect(
      authority.issueLease({
        issuerId: issuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "http://localhost:4174",
        capability: "attestlease:records:catalog",
        allowedOperations: ["delete_everything"],
        resources: ["records/public/*"],
        maxInvocations: 1,
        ttlSeconds: 60,
      })
    ).rejects.toMatchObject({ code: "INVALID_OPERATION" });

    await expect(
      authority.issueLease({
        issuerId: issuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "https://wrong.example",
        capability: "attestlease:records:catalog",
        allowedOperations: ["list_records"],
        resources: ["records/public/*"],
        maxInvocations: 1,
        ttlSeconds: 60,
      })
    ).rejects.toMatchObject({ code: "AUDIENCE_CAPABILITY_MISMATCH" });

    await expect(
      authority.issueLease({
        issuerId: issuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "http://localhost:4174",
        capability: "attestlease:records:catalog",
        allowedOperations: ["list_records"],
        resources: ["*"],
        maxInvocations: 1,
        ttlSeconds: 60,
      })
    ).rejects.toMatchObject({ code: "OVERBROAD_RESOURCE" });

    expect(() => deserializeLease("{bad json")).toThrow(LeaseIssuanceError);
    expect(() => deserializeLease('{"schemaVersion":"unknown/v9"}')).toThrow(LeaseIssuanceError);
  });

  it("defends against adversarial tampering, substitutions, escalations, expiry, future-dating, and malformed crypto", async () => {
    const { issuer, rogueIssuer, authority, verifier } = await setupHarness();
    const now = Date.now();
    const validLease = await authority.issueLease(
      {
        issuerId: issuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "http://localhost:4174",
        capability: "attestlease:records:annotations",
        allowedOperations: ["read_annotations"],
        resources: ["records/compliance/lease-audit-001"],
        maxInvocations: 1,
        ttlSeconds: 120,
      },
      now
    );

    const baseCtx = {
      expectedAudience: "http://localhost:4174",
      expectedOrigin: "http://localhost:4174",
      requestedCapability: "attestlease:records:annotations",
      requestedOperation: "read_annotations",
      requestedResource: "records/compliance/lease-audit-001",
      nowMs: now + 5000,
    };

    // 1. Modified signed payload
    const modifiedPayload = { ...validLease, allowedOperations: ["read_annotations", "append_annotation"] };
    expect((await verifier.verify(modifiedPayload, baseCtx)).errorCode).toBe("INVALID_SIGNATURE");

    // 2. Signature substitution (from another lease)
    const otherLease = await authority.issueLease(
      {
        issuerId: issuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "http://localhost:4174",
        capability: "attestlease:records:catalog",
        allowedOperations: ["list_records"],
        resources: ["records/public/*"],
        maxInvocations: 1,
        ttlSeconds: 60,
      },
      now
    );
    const sigSub = { ...validLease, signature: otherLease.signature };
    expect((await verifier.verify(sigSub, baseCtx)).errorCode).toBe("INVALID_SIGNATURE");

    // 3. Issuer substitution (untrusted rogue issuer)
    const rogueLease = await authority.issueLease(
      {
        issuerId: rogueIssuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "http://localhost:4174",
        capability: "attestlease:records:annotations",
        allowedOperations: ["read_annotations"],
        resources: ["records/compliance/lease-audit-001"],
        maxInvocations: 1,
        ttlSeconds: 60,
      },
      now
    );
    expect((await verifier.verify(rogueLease, baseCtx)).errorCode).toBe("UNKNOWN_ISSUER");

    // 4. Audience substitution (verifier on different origin)
    expect(
      (await verifier.verify(validLease, { ...baseCtx, expectedAudience: "https://other.example", expectedOrigin: "https://other.example" }))
        .errorCode
    ).toBe("AUDIENCE_MISMATCH");

    // 5. Capability substitution
    expect(
      (await verifier.verify(validLease, { ...baseCtx, requestedCapability: "attestlease:vault:policy" })).errorCode
    ).toBe("CAPABILITY_MISMATCH");

    // 6. Operation escalation
    expect(
      (await verifier.verify(validLease, { ...baseCtx, requestedOperation: "append_annotation" })).errorCode
    ).toBe("OPERATION_NOT_PERMITTED");

    // 7. Resource escalation & traversal
    expect(
      (await verifier.verify(validLease, { ...baseCtx, requestedResource: "records/compliance/other-secret" })).errorCode
    ).toBe("RESOURCE_NOT_PERMITTED");
    expect(
      (await verifier.verify(validLease, { ...baseCtx, requestedResource: "records/compliance/../vault" })).errorCode
    ).toBe("RESOURCE_NOT_PERMITTED");

    // 8. Expired lease (beyond 30s clock skew)
    expect((await verifier.verify(validLease, { ...baseCtx, nowMs: now + 200_000 })).errorCode).toBe("LEASE_EXPIRED");

    // 9. Future-dated lease (notBefore beyond 30s clock skew)
    const futureLease = await authority.issueLease(
      {
        issuerId: issuer.agentId,
        subjectId: "urn:attestlease:agent:session",
        subjectOrigin: "http://127.0.0.1:4173",
        audience: "http://localhost:4174",
        capability: "attestlease:records:annotations",
        allowedOperations: ["read_annotations"],
        resources: ["records/compliance/lease-audit-001"],
        maxInvocations: 1,
        ttlSeconds: 60,
        notBeforeOffsetSeconds: 120,
      },
      now
    );
    expect((await verifier.verify(futureLease, { ...baseCtx, nowMs: now })).errorCode).toBe("LEASE_NOT_YET_VALID");

    // 10. Malformed cryptographic material
    const badCrypto = {
      ...validLease,
      signature: { ...validLease.signature, signature: "!!!not-valid-base64url!!!" },
    };
    expect((await verifier.verify(badCrypto, baseCtx)).authorized).toBe(false);
  });
});
