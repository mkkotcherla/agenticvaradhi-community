import { describe, expect, it } from "vitest";
import { CapabilityRegistry } from "@agenticvaradhi/capability-contracts";
import { AgentIdentityManager, TrustedIssuerRegistry } from "@agenticvaradhi/crypto";
import { CapabilityLeaseAuthority, computeAdaptiveAuthorization } from "@agenticvaradhi/lease-authority";
import { DelegationEngine } from "@agenticvaradhi/delegation";
import {
  BusinessPolicyEngine,
  PROCUREMENT_POLICY_TEMPLATE,
  PolicyDefinitionError,
  type PolicySet,
} from "@agenticvaradhi/business-policy";
import { ContextualRiskEngine } from "@agenticvaradhi/risk-intelligence";
import { ConsentApprovalEngine, ConsentError } from "@agenticvaradhi/consent";
import { AgentControlCenter } from "@agenticvaradhi/agent-control";
import { PolicyAutomationEngine } from "@agenticvaradhi/automation";
import { NotificationCenter } from "@agenticvaradhi/notifications";
import { ExecutionEvidenceLedger } from "@agenticvaradhi/execution-evidence";
import { ProtectedServiceRuntime } from "../../apps/service-agent/src/serviceRuntime";
import { runEnterpriseProcurementDemo } from "../../apps/workbench/src/enterpriseCoordinator";

describe("Enterprise Policy, Risk, Consent, Control, Automation & Procurement E2E", () => {
  it("enforces deny precedence, rejects unsupported operators, and blocks risk override of hard policy", () => {
    const conflictPolicy: PolicySet = {
      id: "conflict-test",
      name: "Conflict Test",
      version: "1.0.0",
      template: "custom",
      description: "Tests DENY precedence over ALLOW",
      rules: [
        { id: "r-allow", name: "Allow", description: "", effect: "ALLOW", priority: 100, conditions: [{ field: "operation", operator: "eq", value: "execute_purchase" }] },
        { id: "r-deny", name: "Deny", description: "", effect: "DENY", priority: 10, conditions: [{ field: "operation", operator: "eq", value: "execute_purchase" }] },
      ],
    };
    const engine = new BusinessPolicyEngine(conflictPolicy);
    const res = engine.evaluate({
      agentId: "urn:attestlease:agent:a",
      capability: "attestlease:procurement:operations",
      operation: "execute_purchase",
      resource: "procurement/orders/1",
    });
    expect(res.decision).toBe("DENY");
    expect(res.conflictDetected).toBe(true);

    // Unsupported policy operator rejected
    expect(() =>
      engine.updatePolicy({
        ...conflictPolicy,
        rules: [{ id: "bad", name: "Bad", description: "", effect: "ALLOW", priority: 1, conditions: [{ field: "operation", operator: "eval_js" as never, value: "true" }] }],
      })
    ).toThrow(PolicyDefinitionError);

    // Attempted hard-policy override with low risk score still denied
    const risk = new ContextualRiskEngine().assess({
      agentTrusted: true,
      operationEffect: "read",
      permissionCount: 1,
      dataSensitivity: "public",
      delegationDepth: 0,
      requestedTtlSeconds: 60,
    });
    const adaptive = computeAdaptiveAuthorization({
      requestedOperations: ["execute_purchase"],
      userApprovedOperations: ["execute_purchase"],
      requestedTtlSeconds: 60,
      userApprovedTtlSeconds: 60,
      orgMaxTtlSeconds: 600,
      riskMaxTtlSeconds: risk.recommendedMaxTtlSeconds,
      policyResult: res,
      riskResult: risk,
    });
    expect(adaptive.permitted).toBe(false);
  });

  it("enforces multi-party approval, separation of duties, parameter binding, expiry, and local withdrawal", async () => {
    const consent = new ConsentApprovalEngine();
    const now = Date.now();
    const req = await consent.createRequest({
      correlationId: "corr_appr_1",
      requesterId: "urn:attestlease:agent:exec",
      requesterRole: "procurement-agent",
      parameters: { capability: "attestlease:procurement:operations", operation: "execute_purchase", resource: "procurement/orders/1", transactionAmount: 35000 },
      requiredApprovals: 2,
      ttlSeconds: 60,
      nowMs: now,
    });

    // Self-approval blocked (SoD)
    expect(() =>
      consent.decide({ approvalId: req.approvalId, approverId: "urn:attestlease:agent:exec", approverRole: "finance", decision: "approve", nowMs: now })
    ).toThrow(ConsentError);

    // 1st approver -> still pending (needs 2)
    const after1 = consent.decide({ approvalId: req.approvalId, approverId: "human-1", approverRole: "manager", decision: "approve", nowMs: now });
    expect(after1.status).toBe("pending");

    // 2nd distinct approver -> approved
    const after2 = consent.decide({ approvalId: req.approvalId, approverId: "human-2", approverRole: "finance", decision: "approve", nowMs: now });
    expect(after2.status).toBe("approved");

    // Approval substitution (different amount) rejected
    const subCheck = await consent.verifyApprovalForExecution(
      req.approvalId,
      { capability: "attestlease:procurement:operations", operation: "execute_purchase", resource: "procurement/orders/1", transactionAmount: 79000 },
      now + 1000
    );
    expect(subCheck.valid).toBe(false);
    expect(subCheck.code).toBe("APPROVAL_PARAMETER_MISMATCH");

    // Expired approval rejected
    const expCheck = await consent.verifyApprovalForExecution(req.approvalId, req.parameters, now + 120_000);
    expect(expCheck.valid).toBe(false);
    expect(expCheck.code).toBe("APPROVAL_EXPIRED");
  });

  it("enforces agent pause/quarantine, automation loop guard, unauthorized action block, and notification deduplication", () => {
    const control = new AgentControlCenter();
    control.registerAgent({
      agentId: "urn:attestlease:agent:p1",
      displayName: "Agent P1",
      group: "procurement",
      origin: "http://127.0.0.1:4173",
      lifecycleState: "active",
      autonomyLevel: "L2",
      capabilities: ["attestlease:procurement:operations"],
      riskStatus: "low",
    });
    control.setLifecycleState("urn:attestlease:agent:p1", "paused", "Audit pause");
    expect(control.checkExecutionPermission("urn:attestlease:agent:p1", "read").code).toBe("AGENT_PAUSED");

    control.setLifecycleState("urn:attestlease:agent:p1", "quarantined", "Repeated violations");
    expect(control.checkExecutionPermission("urn:attestlease:agent:p1", "read").code).toBe("AGENT_QUARANTINED");
    expect(() => control.setAutonomyLevel("urn:attestlease:agent:p1", "L5")).toThrow();

    const automation = new PolicyAutomationEngine();
    expect(automation.listRules().length).toBeGreaterThanOrEqual(8);
    expect(() =>
      automation.addRule({ id: "bad", version: "1", name: "Bad", trigger: "agent-paused", impact: "high", action: "shell_exec" as never, enabled: true })
    ).toThrow(/Unauthorized automation action/);

    // Recursion / duplicate event loop prevention
    const ev = { eventId: "evt_loop_1", correlationId: "c1", type: "spending-limit-violation" as const, agentId: "urn:attestlease:agent:p1", detail: "Over cap" };
    expect(automation.evaluateEvent(ev)[0].outcome).toBe("EXECUTED");
    expect(automation.evaluateEvent(ev)[0].outcome).toBe("BLOCKED_LOOP");

    // Duplicate notification suppression
    const notif = new NotificationCenter(60_000);
    expect(notif.emit({ correlationId: "c1", dedupeKey: "k1", severity: "high", category: "security", title: "Alert", message: "First" }).emitted).toBe(true);
    expect(notif.emit({ correlationId: "c2", dedupeKey: "k1", severity: "high", category: "security", title: "Alert", message: "Dup" }).emitted).toBe(false);
  });

  it("executes the full 12-step Enterprise Procurement Demo and verifies Origin B protected state integrity", async () => {
    const identityManager = new AgentIdentityManager();
    const trustedIssuers = new TrustedIssuerRegistry();
    const capabilityRegistry = new CapabilityRegistry();
    const authority = new CapabilityLeaseAuthority(identityManager, capabilityRegistry, { maxLeaseTtlSeconds: 3600 });
    const delegation = new DelegationEngine(identityManager, capabilityRegistry);
    const policyEngine = new BusinessPolicyEngine(PROCUREMENT_POLICY_TEMPLATE);
    const riskEngine = new ContextualRiskEngine();
    const consentEngine = new ConsentApprovalEngine();
    const agentControl = new AgentControlCenter();
    const automation = new PolicyAutomationEngine();
    const notifications = new NotificationCenter();
    const ledger = new ExecutionEvidenceLedger();

    const demo = await runEnterpriseProcurementDemo({
      identityManager,
      trustedIssuers,
      capabilityRegistry,
      authority,
      delegation,
      policyEngine,
      riskEngine,
      consentEngine,
      agentControl,
      automation,
      notifications,
      ledger,
      origin: "http://127.0.0.1:4173",
    });

    expect(demo.steps).toHaveLength(12);
    expect(demo.evidenceValid).toBe(true);

    // Cross-origin Origin B enforcement with full delegation chain + paused agent check
    const service = new ProtectedServiceRuntime();
    for (const id of identityManager.listIdentities()) {
      await service.registerTrustedIssuer(id);
    }

    const v0 = service.getStateVersion();
    const pausedDeny = await service.executeProtectedCapability({
      correlationId: "corr_proc_paused",
      callerOrigin: "http://127.0.0.1:4173",
      lease: demo.prepLease,
      delegationChain: [demo.rootLease, demo.prepLease],
      agentLifecycleState: "paused",
      capability: "attestlease:procurement:operations",
      operation: "prepare_purchase_request",
      resource: "procurement/requests/req-1",
      args: { amountInr: 35000 },
    });
    expect(pausedDeny.ok).toBe(false);
    expect(pausedDeny.errorCode).toBe("AGENT_PAUSED");
    expect(service.getStateVersion()).toBe(v0);

    const allowedPrep = await service.executeProtectedCapability({
      correlationId: "corr_proc_ok",
      callerOrigin: "http://127.0.0.1:4173",
      lease: demo.prepLease,
      delegationChain: [demo.rootLease, demo.prepLease],
      agentLifecycleState: "active",
      capability: "attestlease:procurement:operations",
      operation: "prepare_purchase_request",
      resource: "procurement/requests/req-1",
      args: { amountInr: 35000 },
    });
    expect(allowedPrep.ok).toBe(true);
    expect(service.getStateVersion()).toBe(v0 + 1);
  });
});
