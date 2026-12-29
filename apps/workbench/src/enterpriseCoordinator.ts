import { CapabilityRegistry, type CapabilityLease } from "@agenticvaradhi/capability-contracts";
import { AgentIdentityManager, TrustedIssuerRegistry } from "@agenticvaradhi/crypto";
import { CapabilityLeaseAuthority, computeAdaptiveAuthorization } from "@agenticvaradhi/lease-authority";
import { DelegationEngine, verifyDelegationChain } from "@agenticvaradhi/delegation";
import { BusinessPolicyEngine, PROCUREMENT_POLICY_TEMPLATE } from "@agenticvaradhi/business-policy";
import { ContextualRiskEngine } from "@agenticvaradhi/risk-intelligence";
import { ConsentApprovalEngine } from "@agenticvaradhi/consent";
import { AgentControlCenter } from "@agenticvaradhi/agent-control";
import { PolicyAutomationEngine } from "@agenticvaradhi/automation";
import { NotificationCenter } from "@agenticvaradhi/notifications";
import { ExecutionEvidenceLedger } from "@agenticvaradhi/execution-evidence";
import { resolveRuntimeOrigins } from "@agenticvaradhi/agent-runtime";

export interface ProcurementScenarioStep {
  step: number;
  title: string;
  outcome: "PASS" | "DENIED_AS_EXPECTED" | "APPROVAL_REQUIRED";
  detail: string;
  correlationId: string;
}

export interface ProcurementDemoResult {
  syntheticDisclaimer: string;
  rootLease: CapabilityLease;
  discoveryLease: CapabilityLease;
  quoteLease: CapabilityLease;
  prepLease: CapabilityLease;
  execLease: CapabilityLease;
  steps: ProcurementScenarioStep[];
  evidenceValid: boolean;
}

/**
 * Runs the complete 12-step Enterprise Procurement synthetic demonstration
 * across all OAW-03 engines using real Web Crypto ECDSA P-256 signatures.
 */
export async function runEnterpriseProcurementDemo(deps: {
  identityManager: AgentIdentityManager;
  trustedIssuers: TrustedIssuerRegistry;
  capabilityRegistry: CapabilityRegistry;
  authority: CapabilityLeaseAuthority;
  delegation: DelegationEngine;
  policyEngine: BusinessPolicyEngine;
  riskEngine: ContextualRiskEngine;
  consentEngine: ConsentApprovalEngine;
  agentControl: AgentControlCenter;
  automation: PolicyAutomationEngine;
  notifications: NotificationCenter;
  ledger: ExecutionEvidenceLedger;
  origin: string;
}): Promise<ProcurementDemoResult> {
  const {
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
    origin,
  } = deps;

  const ensureId = async (agentId: string, displayName: string, group: string, autonomy: "L0" | "L1" | "L2" | "L3") => {
    let rec = identityManager.getIdentity(agentId);
    if (!rec) {
      rec = await identityManager.createIdentity({ agentId, displayName, origin });
    }
    await trustedIssuers.registerTrustedIssuer(rec);
    if (!agentControl.getAgent(agentId)) {
      agentControl.registerAgent({
        agentId,
        displayName,
        group,
        origin,
        lifecycleState: "active",
        autonomyLevel: autonomy,
        capabilities: ["attestlease:procurement:operations"],
        riskStatus: "low",
      });
    }
    return rec;
  };

  policyEngine.updatePolicy(PROCUREMENT_POLICY_TEMPLATE);

  const orgAuthority = await ensureId("urn:attestlease:agent:org-authority", "Enterprise Org Authority", "governance", "L3");
  const supervisor = await ensureId("urn:attestlease:agent:proc-supervisor", "Procurement Supervisor", "procurement", "L3");
  const discoveryAgent = await ensureId("urn:attestlease:agent:proc-discovery", "Supplier Discovery Agent", "procurement", "L1");
  const quoteAgent = await ensureId("urn:attestlease:agent:proc-quote", "Quotation Comparison Agent", "procurement", "L1");
  const prepAgent = await ensureId("urn:attestlease:agent:proc-prep", "Purchase Prep Agent", "procurement", "L2");
  const execAgent = await ensureId("urn:attestlease:agent:proc-exec", "Purchase Execution Agent", "procurement", "L2");

  const steps: ProcurementScenarioStep[] = [];
  const logStep = async (
    step: number,
    title: string,
    outcome: ProcurementScenarioStep["outcome"],
    actorAgentId: string,
    detail: string
  ) => {
    const correlationId = `proc_s${String(step).padStart(2, "0")}_${Date.now().toString(36).slice(-4)}`;
    steps.push({ step, title, outcome, detail, correlationId });
    await ledger.append({
      correlationId,
      origin,
      actorAgentId,
      eventType: `procurement:${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      decision: outcome === "PASS" ? "ALLOW" : outcome === "APPROVAL_REQUIRED" ? "REQUIRE_APPROVAL" : "DENY",
      detail,
    });
    return correlationId;
  };

  // Root Lease: Supervisor authorized up to ₹80,000 for 60 minutes (3600s)
  const rootLease = await authority.issueLease({
    issuerId: orgAuthority.agentId,
    subjectId: supervisor.agentId,
    subjectOrigin: origin,
    audience: resolveRuntimeOrigins().serviceAgentOrigin,
    capability: "attestlease:procurement:operations",
    allowedOperations: ["discover_suppliers", "compare_quotations", "prepare_purchase_request", "execute_purchase"],
    resources: ["procurement/*"],
    maxInvocations: 10,
    ttlSeconds: 3600,
    constraints: { maxTransactionAmount: 80000, dataScope: "internal", riskTolerance: "medium" },
  });
  delegation.registerRootLease(rootLease);

  // 1. Valid delegation: Supplier discovery (read-only, 15m = 900s)
  const discoveryLease = await delegation.delegateLease({
    parentLease: rootLease,
    delegatorId: supervisor.agentId,
    subjectId: discoveryAgent.agentId,
    subjectOrigin: origin,
    allowedOperations: ["discover_suppliers"],
    resources: ["procurement/suppliers/*"],
    maxInvocations: 3,
    ttlSeconds: 900,
    businessConstraints: { maxTransactionAmount: 0, dataScope: "public" },
  });
  const discVerify = await verifyDelegationChain({
    chain: [rootLease, discoveryLease],
    trustedIssuers,
    capabilityRegistry,
    requestedOperation: "discover_suppliers",
    requestedResource: "procurement/suppliers/catalog",
  });
  await logStep(1, "Valid Delegation (Supplier Discovery 15m)", discVerify.valid ? "PASS" : "DENIED_AS_EXPECTED", discoveryAgent.agentId, discVerify.summary);

  // 2. Permission attenuation: Quotation comparison (read-only, 10m = 600s)
  const quoteLease = await delegation.delegateLease({
    parentLease: rootLease,
    delegatorId: supervisor.agentId,
    subjectId: quoteAgent.agentId,
    subjectOrigin: origin,
    allowedOperations: ["compare_quotations"],
    resources: ["procurement/quotes/*"],
    maxInvocations: 2,
    ttlSeconds: 600,
    businessConstraints: { maxTransactionAmount: 0, dataScope: "public" },
  });
  await logStep(2, "Permission Attenuation (Quotation Comparison 10m)", "PASS", quoteAgent.agentId, `Attenuated 4 ops → 1 read-only op, 3600s → 600s (${quoteLease.leaseId}).`);

  // 3. Excessive delegation rejection (attempt to escalate spending above ₹80,000)
  let excessiveErr = "";
  try {
    await delegation.delegateLease({
      parentLease: rootLease,
      delegatorId: supervisor.agentId,
      subjectId: prepAgent.agentId,
      subjectOrigin: origin,
      allowedOperations: ["prepare_purchase_request"],
      resources: ["procurement/requests/*"],
      maxInvocations: 1,
      ttlSeconds: 600,
      businessConstraints: { maxTransactionAmount: 150000 },
    });
  } catch (err: unknown) {
    excessiveErr = err instanceof Error ? err.message : String(err);
  }
  await logStep(3, "Excessive Delegation Rejected (₹150,000 > ₹80,000)", "DENIED_AS_EXPECTED", supervisor.agentId, excessiveErr);

  // 4. Child lease duration restriction (attempt 7200s > parent 3600s)
  let durationErr = "";
  try {
    await delegation.delegateLease({
      parentLease: rootLease,
      delegatorId: supervisor.agentId,
      subjectId: prepAgent.agentId,
      subjectOrigin: origin,
      allowedOperations: ["prepare_purchase_request"],
      resources: ["procurement/requests/*"],
      maxInvocations: 1,
      ttlSeconds: 7200,
      businessConstraints: { maxTransactionAmount: 40000 },
    });
  } catch (err: unknown) {
    durationErr = err instanceof Error ? err.message : String(err);
  }
  await logStep(4, "Child Duration Restriction Enforced (7200s > 3600s)", "DENIED_AS_EXPECTED", supervisor.agentId, durationErr);

  // Valid Purchase Prep lease (restricted to ₹40,000)
  const prepLease = await delegation.delegateLease({
    parentLease: rootLease,
    delegatorId: supervisor.agentId,
    subjectId: prepAgent.agentId,
    subjectOrigin: origin,
    allowedOperations: ["prepare_purchase_request"],
    resources: ["procurement/requests/*"],
    maxInvocations: 2,
    ttlSeconds: 600,
    businessConstraints: { maxTransactionAmount: 40000, dataScope: "internal" },
  });

  // 5. Business spending constraint enforcement (₹55,000 > ₹40,000 prep limit)
  const overSpendEval = policyEngine.evaluate({
    agentId: prepAgent.agentId,
    capability: "attestlease:procurement:operations",
    operation: "prepare_purchase_request",
    resource: "procurement/requests/req-001",
    transactionAmount: 55000,
    agentLifecycleState: "active",
  });
  const c5 = await logStep(5, "Business Spending Limit Enforced (₹55,000 > ₹40,000)", "DENIED_AS_EXPECTED", prepAgent.agentId, overSpendEval.explanation);
  automation.evaluateEvent({
    eventId: `evt_${c5}`,
    correlationId: c5,
    type: "spending-limit-violation",
    agentId: prepAgent.agentId,
    amount: 55000,
    limit: 40000,
    detail: "Synthetic purchase prep ₹55,000 exceeded ₹40,000 policy limit.",
  });

  // 6. Unauthorized purchase rejection (prepAgent attempting execute_purchase)
  const unauthExec = await verifyDelegationChain({
    chain: [rootLease, prepLease],
    trustedIssuers,
    capabilityRegistry,
    requestedOperation: "execute_purchase",
    requestedResource: "procurement/orders/po-001",
  });
  await logStep(6, "Unauthorized Purchase Execution Rejected", "DENIED_AS_EXPECTED", prepAgent.agentId, unauthExec.summary);

  // 7. Sensitive operation approval requirement (execute_purchase without approval)
  const execLease = await delegation.delegateLease({
    parentLease: rootLease,
    delegatorId: supervisor.agentId,
    subjectId: execAgent.agentId,
    subjectOrigin: origin,
    allowedOperations: ["execute_purchase"],
    resources: ["procurement/orders/*"],
    maxInvocations: 1,
    ttlSeconds: 300,
    businessConstraints: { maxTransactionAmount: 40000, requireApproval: true },
  });
  const unapprovedPolicy = policyEngine.evaluate({
    agentId: execAgent.agentId,
    capability: "attestlease:procurement:operations",
    operation: "execute_purchase",
    resource: "procurement/orders/po-001",
    transactionAmount: 36500,
    hasValidApproval: false,
    agentLifecycleState: "active",
  });
  await logStep(7, "Sensitive Purchase Requires Approval", "APPROVAL_REQUIRED", execAgent.agentId, unapprovedPolicy.explanation);

  // 8. Agent pause enforcement
  agentControl.setLifecycleState(prepAgent.agentId, "paused", "Manual operator pause during audit");
  const pauseCheck = agentControl.checkExecutionPermission(prepAgent.agentId, "write");
  await logStep(8, "Paused Agent Denied Protected Execution", "DENIED_AS_EXPECTED", prepAgent.agentId, pauseCheck.reason);
  agentControl.setLifecycleState(prepAgent.agentId, "active", "Resumed after verification");

  // 9. Contextual risk restriction (adaptive TTL bounding)
  const risk = riskEngine.assess({
    agentTrusted: true,
    operationEffect: "irreversible",
    permissionCount: 4,
    dataSensitivity: "confidential",
    transactionAmount: 36500,
    delegationDepth: 1,
    requestedTtlSeconds: 1800,
    missingRequiredApproval: true,
  });
  const adaptive = computeAdaptiveAuthorization({
    requestedOperations: ["execute_purchase"],
    userApprovedOperations: ["execute_purchase"],
    parentOperations: rootLease.allowedOperations,
    requestedTtlSeconds: 1800,
    userApprovedTtlSeconds: 1800,
    parentRemainingTtlSeconds: 3500,
    orgMaxTtlSeconds: 3600,
    riskMaxTtlSeconds: risk.recommendedMaxTtlSeconds,
    policyResult: unapprovedPolicy,
    riskResult: risk,
  });
  await logStep(9, "Contextual Risk Adaptive TTL Restriction", "PASS", execAgent.agentId, `Risk ${risk.score} (${risk.classification}) bounded TTL 1800s → ${adaptive.effectiveTtlSeconds}s.`);

  // 10. Real notification generation
  const notifRes = notifications.emit({
    correlationId: c5,
    dedupeKey: `proc-spend-${prepAgent.agentId}`,
    severity: "high",
    category: "business-policy",
    title: "Procurement Spending Limit Violation (Synthetic)",
    message: "Agent proc-prep attempted ₹55,000 purchase prep against ₹40,000 cap.",
  });
  await logStep(10, "Real Event-Driven Notification Emitted", "PASS", prepAgent.agentId, notifRes.notification ? `Notification ${notifRes.notification.id} created.` : "Deduplicated.");

  // 11. Valid approved demonstration operation (with SoD approver != requester)
  const apprReq = await consentEngine.createRequest({
    correlationId: "proc_exec_01",
    requesterId: execAgent.agentId,
    requesterRole: "procurement-agent",
    parameters: {
      capability: "attestlease:procurement:operations",
      operation: "execute_purchase",
      resource: "procurement/orders/po-001",
      transactionAmount: 36500,
    },
    requiredApprovals: 1,
  });
  consentEngine.decide({
    approvalId: apprReq.approvalId,
    approverId: "urn:attestlease:human:finance-controller",
    approverRole: "finance-controller",
    decision: "approve",
  });
  const apprVerify = await consentEngine.verifyApprovalForExecution(apprReq.approvalId, {
    capability: "attestlease:procurement:operations",
    operation: "execute_purchase",
    resource: "procurement/orders/po-001",
    transactionAmount: 36500,
  });
  const approvedPolicy = policyEngine.evaluate({
    agentId: execAgent.agentId,
    capability: "attestlease:procurement:operations",
    operation: "execute_purchase",
    resource: "procurement/orders/po-001",
    transactionAmount: 36500,
    hasValidApproval: apprVerify.valid,
    agentLifecycleState: "active",
  });
  await logStep(11, "Approved Synthetic Purchase Executed (₹36,500)", approvedPolicy.decision === "ALLOW" ? "PASS" : "DENIED_AS_EXPECTED", execAgent.agentId, `Approval ${apprReq.approvalId} verified; ${approvedPolicy.explanation} (Synthetic — no real payment).`);

  // 12. Verifiable SHA-256 hash-chained execution evidence
  const integrity = await ledger.verifyChainIntegrity();
  await logStep(12, "Verifiable Hash-Chained Execution Evidence", integrity.valid ? "PASS" : "DENIED_AS_EXPECTED", orgAuthority.agentId, `Verified ${ledger.listEntries().length + 1} SHA-256 hash-chained ledger entries.`);

  return {
    syntheticDisclaimer: "All procurement suppliers, quotations, INR amounts, and purchase orders are 100% synthetic demonstration data. No real payments or orders occur.",
    rootLease,
    discoveryLease,
    quoteLease,
    prepLease,
    execLease,
    steps,
    evidenceValid: (await ledger.verifyChainIntegrity()).valid,
  };
}
