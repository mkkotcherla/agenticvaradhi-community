import { describe, expect, it } from "vitest";
import { CapabilityRegistry } from "@agenticvaradhi/capability-contracts";
import { AgentIdentityManager, TrustedIssuerRegistry } from "@agenticvaradhi/crypto";
import { CapabilityLeaseAuthority } from "@agenticvaradhi/lease-authority";
import {
  DelegationEngine,
  checkFormalAttenuation,
  verifyDelegationChain,
} from "@agenticvaradhi/delegation";

async function setupDelegationEnv() {
  const mgr = new AgentIdentityManager();
  const capReg = new CapabilityRegistry();
  const trusted = new TrustedIssuerRegistry();
  const org = await mgr.createIdentity({ agentId: "urn:attestlease:agent:org", displayName: "Org", origin: "http://127.0.0.1:4173" });
  const sup = await mgr.createIdentity({ agentId: "urn:attestlease:agent:sup", displayName: "Sup", origin: "http://127.0.0.1:4173" });
  const worker = await mgr.createIdentity({ agentId: "urn:attestlease:agent:worker", displayName: "Worker", origin: "http://127.0.0.1:4173" });
  const rogue = await mgr.createIdentity({ agentId: "urn:attestlease:agent:rogue", displayName: "Rogue", origin: "http://127.0.0.1:4173" });

  await trusted.registerTrustedIssuer(org);
  await trusted.registerTrustedIssuer(sup);
  await trusted.registerTrustedIssuer(worker);

  const authority = new CapabilityLeaseAuthority(mgr, capReg, { maxLeaseTtlSeconds: 3600 });
  const delegation = new DelegationEngine(mgr, capReg, { maxDelegationDepth: 4 });
  return { mgr, capReg, trusted, org, sup, worker, rogue, authority, delegation };
}

describe("Delegation Engine, Property-Based Attenuation & Adversarial Defenses", () => {
  it("property-based: enforces attenuation invariants across 50 generated child configurations", async () => {
    const { org, sup, worker, authority, delegation } = await setupDelegationEnv();
    const root = await authority.issueLease({
      issuerId: org.agentId,
      subjectId: sup.agentId,
      subjectOrigin: "http://127.0.0.1:4173",
      audience: "http://localhost:4174",
      capability: "attestlease:procurement:operations",
      allowedOperations: ["discover_suppliers", "compare_quotations", "prepare_purchase_request"],
      resources: ["procurement/dept-a/*"],
      maxInvocations: 10,
      ttlSeconds: 1800,
      constraints: { maxTransactionAmount: 80000, dataScope: "internal", riskTolerance: "medium", requireApproval: true },
    });

    const allOps = ["discover_suppliers", "compare_quotations", "prepare_purchase_request", "execute_purchase"];
    for (let i = 0; i < 50; i++) {
      const wantEscOp = i % 5 === 0;
      const wantEscSpend = i % 7 === 0;
      const wantEscTtl = i % 9 === 0;
      const wantEscRes = i % 11 === 0;
      const ops = wantEscOp ? [allOps[3]] : [allOps[i % 3]];
      const amount = wantEscSpend ? 90000 + i : 10000 + (i * 500) % 60000;
      const ttl = wantEscTtl ? 2400 : 60 + (i * 30) % 1200;
      const res = wantEscRes ? ["procurement/dept-b/*"] : ["procurement/dept-a/req-1"];

      const shouldFail = wantEscOp || wantEscSpend || wantEscTtl || wantEscRes;
      if (shouldFail) {
        await expect(
          delegation.delegateLease({
            parentLease: root,
            delegatorId: sup.agentId,
            subjectId: worker.agentId,
            subjectOrigin: "http://127.0.0.1:4173",
            allowedOperations: ops,
            resources: res,
            maxInvocations: 2,
            ttlSeconds: ttl,
            businessConstraints: { maxTransactionAmount: amount, dataScope: "public", riskTolerance: "low", requireApproval: true },
          })
        ).rejects.toThrow();
      } else {
        const child = await delegation.delegateLease({
          parentLease: root,
          delegatorId: sup.agentId,
          subjectId: worker.agentId,
          subjectOrigin: "http://127.0.0.1:4173",
          allowedOperations: ops,
          resources: res,
          maxInvocations: 2,
          ttlSeconds: ttl,
          businessConstraints: { maxTransactionAmount: amount, dataScope: "public", riskTolerance: "low", requireApproval: true },
        });
        expect(checkFormalAttenuation(root, child).valid).toBe(true);
      }
    }
  });

  it("blocks invalid parent signature, parent substitution, missing ancestor, cycle, depth overflow, unauthorized delegator, and non-delegable capability", async () => {
    const { org, sup, worker, rogue, authority, delegation, trusted, capReg } = await setupDelegationEnv();

    // Non-delegable capability
    const rootVaultLease = await authority.issueLease({
      issuerId: org.agentId,
      subjectId: sup.agentId,
      subjectOrigin: "http://127.0.0.1:4173",
      audience: "http://localhost:4174",
      capability: "attestlease:vault:root_keys",
      allowedOperations: ["inspect_root_metadata"],
      resources: ["vault/root/*"],
      maxInvocations: 1,
      ttlSeconds: 60,
    });
    await expect(
      delegation.delegateLease({
        parentLease: rootVaultLease,
        delegatorId: sup.agentId,
        subjectId: worker.agentId,
        subjectOrigin: "http://127.0.0.1:4173",
        allowedOperations: ["inspect_root_metadata"],
        resources: ["vault/root/meta"],
        maxInvocations: 1,
        ttlSeconds: 30,
      })
    ).rejects.toMatchObject({ code: "NON_DELEGABLE_CAPABILITY" });

    // Valid root + child
    const root = await authority.issueLease({
      issuerId: org.agentId,
      subjectId: sup.agentId,
      subjectOrigin: "http://127.0.0.1:4173",
      audience: "http://localhost:4174",
      capability: "attestlease:procurement:operations",
      allowedOperations: ["discover_suppliers", "compare_quotations"],
      resources: ["procurement/*"],
      maxInvocations: 5,
      ttlSeconds: 1800,
    });

    // Unauthorized delegator (rogue is not subject of root)
    await expect(
      delegation.delegateLease({
        parentLease: root,
        delegatorId: rogue.agentId,
        subjectId: worker.agentId,
        subjectOrigin: "http://127.0.0.1:4173",
        allowedOperations: ["discover_suppliers"],
        resources: ["procurement/suppliers/*"],
        maxInvocations: 1,
        ttlSeconds: 600,
      })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED_DELEGATOR" });

    const child = await delegation.delegateLease({
      parentLease: root,
      delegatorId: sup.agentId,
      subjectId: worker.agentId,
      subjectOrigin: "http://127.0.0.1:4173",
      allowedOperations: ["discover_suppliers"],
      resources: ["procurement/suppliers/*"],
      maxInvocations: 2,
      ttlSeconds: 600,
    });

    // 1. Invalid parent signature
    const tamperedRoot = { ...root, allowedOperations: ["discover_suppliers", "execute_purchase"] };
    expect((await verifyDelegationChain({ chain: [tamperedRoot, child], trustedIssuers: trusted, capabilityRegistry: capReg })).errorCode).toBe("INVALID_SIGNATURE");

    // 2. Missing root ancestor (passing only child)
    expect((await verifyDelegationChain({ chain: [child], trustedIssuers: trusted, capabilityRegistry: capReg })).errorCode).toBe("MISSING_ROOT_ANCESTOR");

    // 3. Cyclic delegation
    expect((await verifyDelegationChain({ chain: [root, child, root], trustedIssuers: trusted, capabilityRegistry: capReg })).errorCode).toBe("CYCLIC_DELEGATION");

    // 4. Parent substitution (unrelated root)
    const otherRoot = await authority.issueLease({
      issuerId: org.agentId,
      subjectId: sup.agentId,
      subjectOrigin: "http://127.0.0.1:4173",
      audience: "http://localhost:4174",
      capability: "attestlease:procurement:operations",
      allowedOperations: ["discover_suppliers"],
      resources: ["procurement/*"],
      maxInvocations: 5,
      ttlSeconds: 1800,
    });
    expect((await verifyDelegationChain({ chain: [otherRoot, child], trustedIssuers: trusted, capabilityRegistry: capReg })).errorCode).toBe("PARENT_REFERENCE_MISMATCH");

    // 5. Excessive delegation depth
    expect((await verifyDelegationChain({ chain: [root, child], trustedIssuers: trusted, capabilityRegistry: capReg, maxAllowedDepth: 0 })).errorCode).toBe("EXCESSIVE_DELEGATION_DEPTH");
  });
});
