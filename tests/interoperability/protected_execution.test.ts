import { describe, expect, it } from "vitest";
import { CapabilityRegistry } from "@agenticvaradhi/capability-contracts";
import { AgentIdentityManager } from "@agenticvaradhi/crypto";
import { CapabilityLeaseAuthority } from "@agenticvaradhi/lease-authority";
import { ProtectedServiceRuntime } from "../../apps/service-agent/src/serviceRuntime";

describe("Origin A -> Origin B Protected Capability Enforcement & State Integrity", () => {
  it("executes authorized state-changing operations and guarantees zero state mutation on denied requests", async () => {
    const mgr = new AgentIdentityManager();
    const capReg = new CapabilityRegistry();
    const issuer = await mgr.createIdentity({
      agentId: "urn:attestlease:agent:workbench-authority",
      displayName: "Workbench Authority",
      origin: "http://127.0.0.1:4173",
    });
    const authority = new CapabilityLeaseAuthority(mgr, capReg);

    // Independent Origin B service runtime
    const service = new ProtectedServiceRuntime({
      serviceOrigin: "http://localhost:4174",
      allowedCallerOrigins: ["http://127.0.0.1:4173"],
    });
    await service.registerTrustedIssuer(issuer);

    const initialVersion = service.getStateVersion();

    // 1. Denied: Missing lease (direct unauthorized invocation) -> zero state mutation
    const missingRes = await service.executeProtectedCapability({
      correlationId: "corr_missing_01",
      callerOrigin: "http://127.0.0.1:4173",
      lease: null,
      capability: "attestlease:records:annotations",
      operation: "append_annotation",
      resource: "records/compliance/lease-audit-001",
      args: { note: "Should not be written" },
    });
    expect(missingRes.ok).toBe(false);
    expect(missingRes.decision).toBe("DENY");
    expect(missingRes.errorCode).toBe("MISSING_OR_INVALID_LEASE");
    expect(service.getStateVersion()).toBe(initialVersion);

    // 2. Denied: Untrusted cross-origin caller -> zero state mutation
    const validLease = await authority.issueLease({
      issuerId: issuer.agentId,
      subjectId: "urn:attestlease:agent:session",
      subjectOrigin: "http://127.0.0.1:4173",
      audience: "http://localhost:4174",
      capability: "attestlease:records:annotations",
      allowedOperations: ["append_annotation"],
      resources: ["records/compliance/lease-audit-001"],
      maxInvocations: 2,
      ttlSeconds: 120,
    });
    const spoofedOriginRes = await service.executeProtectedCapability({
      correlationId: "corr_spoof_01",
      callerOrigin: "https://evil.example",
      lease: validLease,
      capability: "attestlease:records:annotations",
      operation: "append_annotation",
      resource: "records/compliance/lease-audit-001",
      args: { note: "Spoofed origin write" },
    });
    expect(spoofedOriginRes.ok).toBe(false);
    expect(spoofedOriginRes.errorCode).toBe("UNTRUSTED_CALLER_ORIGIN");
    expect(service.getStateVersion()).toBe(initialVersion);

    // 3. Allowed: Valid lease from trusted Origin A -> executes & increments stateVersion
    const allowedRes = await service.executeProtectedCapability({
      correlationId: "corr_allow_01",
      callerOrigin: "http://127.0.0.1:4173",
      lease: validLease,
      capability: "attestlease:records:annotations",
      operation: "append_annotation",
      resource: "records/compliance/lease-audit-001",
      args: { note: "Authorized synthetic review" },
    });
    expect(allowedRes.ok).toBe(true);
    expect(allowedRes.decision).toBe("ALLOW");
    expect(service.getStateVersion()).toBe(initialVersion + 1);
    expect(allowedRes.trace.length).toBeGreaterThanOrEqual(3);
  });
});
