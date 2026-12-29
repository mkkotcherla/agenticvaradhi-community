import {
  createProcurementStarterGraph,
  type WorkflowGraphModel,
} from "@agenticvaradhi/workflow-studio";
import type { SimulationDomain } from "./schema";

export function createCustomerSupportWorkflow(prompt?: string): WorkflowGraphModel {
  return {
    schemaVersion: "agenticvaradhi.workflow-graph/v1",
    id: "wf-domain-customer-support",
    name: "Customer Support Ticket Routing",
    description:
      prompt ?? "Classify urgent customer support tickets, select the right queue, and preserve tickets during CRM outages.",
    industry: "Customer Support",
    spendingLimitInr: 0,
    requiresHumanApproval: false,
    offlineCompatible: true,
    executionModeDisclosure: "rule-based-deterministic",
    nodes: [
      { id: "cs1", typeId: "trigger.event", label: "Receive Support Ticket", businessStage: "Understand request", x: 40, y: 120, config: { eventType: "SUPPORT_TICKET_RECEIVED" } },
      { id: "cs2", typeId: "intel.classify", label: "Classify Priority & Urgency", businessStage: "Understand request", x: 260, y: 120, config: { sensitivity: "internal" } },
      { id: "cs3", typeId: "logic.switch", label: "Select Support Queue", businessStage: "Compare offers", x: 480, y: 120, config: { defaultRoute: "billing-tier-1" } },
      { id: "cs4", typeId: "rel.fallback", label: "CRM Outage Fallback Queue", businessStage: "Check budget and safety", x: 700, y: 120, config: { backupSupplier: "standby-support-queue" } },
      { id: "cs5", typeId: "int.notification", label: "Notify Support Queue", businessStage: "Complete purchase", x: 920, y: 120, config: { channel: "support-ops" } },
      { id: "cs6", typeId: "out.report", label: "Ticket Routing Receipt", businessStage: "Complete purchase", x: 1140, y: 120, config: { includeTechnicalTrace: true } },
    ],
    edges: [
      { id: "cse1", source: "cs1", target: "cs2" },
      { id: "cse2", source: "cs2", target: "cs3" },
      { id: "cse3", source: "cs3", target: "cs4" },
      { id: "cse4", source: "cs4", target: "cs5" },
      { id: "cse5", source: "cs5", target: "cs6" },
    ],
  };
}

export function createDocumentClassificationWorkflow(prompt?: string): WorkflowGraphModel {
  return {
    schemaVersion: "agenticvaradhi.workflow-graph/v1",
    id: "wf-domain-document-classification",
    name: "Document Classification & Finance Routing",
    description:
      prompt ?? "Extract required fields from synthetic vendor invoices/contracts, classify document type, and route valid records to finance.",
    industry: "Document Processing",
    spendingLimitInr: 0,
    requiresHumanApproval: false,
    offlineCompatible: true,
    executionModeDisclosure: "rule-based-deterministic",
    nodes: [
      { id: "doc1", typeId: "trigger.manual", label: "Ingest Synthetic Document", businessStage: "Understand request", x: 40, y: 120, config: {} },
      { id: "doc2", typeId: "gov.context", label: "Validate Required Fields", businessStage: "Check budget and safety", x: 260, y: 120, config: { maxSensitivity: "internal" } },
      { id: "doc3", typeId: "intel.extract", label: "Extract Invoice Fields", businessStage: "Understand request", x: 480, y: 120, config: { currency: "INR" } },
      { id: "doc4", typeId: "intel.classify", label: "Classify Document Type", businessStage: "Compare offers", x: 700, y: 120, config: { sensitivity: "internal" } },
      { id: "doc5", typeId: "logic.switch", label: "Route to Finance Queue", businessStage: "Complete purchase", x: 920, y: 120, config: { defaultRoute: "finance-ap-queue" } },
      { id: "doc6", typeId: "out.report", label: "Classification Summary", businessStage: "Complete purchase", x: 1140, y: 120, config: { includeTechnicalTrace: true } },
    ],
    edges: [
      { id: "doce1", source: "doc1", target: "doc2" },
      { id: "doce2", source: "doc2", target: "doc3" },
      { id: "doce3", source: "doc3", target: "doc4" },
      { id: "doce4", source: "doc4", target: "doc5" },
      { id: "doce5", source: "doc5", target: "doc6" },
    ],
  };
}

export function createInfrastructureInspectionWorkflow(prompt?: string): WorkflowGraphModel {
  return {
    schemaVersion: "agenticvaradhi.workflow-graph/v1",
    id: "wf-domain-infrastructure-inspection",
    name: "Infrastructure Field Inspection & Offline Sync",
    description:
      prompt ?? "Validate substation inspection context, checkpoint offline during network interruptions, and reconcile safely on reconnect.",
    industry: "Infrastructure Inspection",
    spendingLimitInr: 0,
    requiresHumanApproval: false,
    offlineCompatible: true,
    executionModeDisclosure: "rule-based-deterministic",
    nodes: [
      { id: "inf1", typeId: "trigger.event", label: "Start Field Inspection", businessStage: "Understand request", x: 40, y: 120, config: { eventType: "FIELD_INSPECTION_ASSIGNED" } },
      { id: "inf2", typeId: "gov.context", label: "Validate Site Context", businessStage: "Check budget and safety", x: 260, y: 120, config: { maxSensitivity: "internal" } },
      { id: "inf3", typeId: "rel.offline_queue", label: "Checkpoint Offline Queue", businessStage: "Check budget and safety", x: 480, y: 120, config: { maxQueueItems: 25 } },
      { id: "inf4", typeId: "rel.recovery", label: "Reconnect & Revalidate", businessStage: "Compare offers", x: 700, y: 120, config: { requireFreshLease: true } },
      { id: "inf5", typeId: "out.report", label: "Inspection Integrity Report", businessStage: "Complete purchase", x: 920, y: 120, config: { includeTechnicalTrace: true } },
    ],
    edges: [
      { id: "infe1", source: "inf1", target: "inf2" },
      { id: "infe2", source: "inf2", target: "inf3" },
      { id: "infe3", source: "inf3", target: "inf4" },
      { id: "infe4", source: "inf4", target: "inf5" },
    ],
  };
}

export function createMultiAgentCoordinationWorkflow(prompt?: string): WorkflowGraphModel {
  return {
    schemaVersion: "agenticvaradhi.workflow-graph/v1",
    id: "wf-domain-multi-agent-coordination",
    name: "Multi-Agent Coordination & Policy Arbitration",
    description:
      prompt ?? "Coordinate specialist agents, detect conflicting recommendations, and resolve ties deterministically under policy.",
    industry: "Multi-Agent Coordination",
    spendingLimitInr: 0,
    requiresHumanApproval: false,
    offlineCompatible: true,
    executionModeDisclosure: "rule-based-deterministic",
    nodes: [
      { id: "ma1", typeId: "trigger.manual", label: "Assign Team Objective", businessStage: "Understand request", x: 40, y: 120, config: {} },
      { id: "ma2", typeId: "intel.agent_team", label: "Run Specialist Team", businessStage: "Compare offers", x: 260, y: 120, config: { teamSize: 3 } },
      { id: "ma3", typeId: "gov.policy", label: "Arbitrate Conflicts by Policy", businessStage: "Check budget and safety", x: 480, y: 120, config: { policyTemplate: "multi-agent-arbitration" } },
      { id: "ma4", typeId: "rel.recovery", label: "Fallback Agent Handoff", businessStage: "Compare offers", x: 700, y: 120, config: { requireFreshLease: true } },
      { id: "ma5", typeId: "out.report", label: "Combined Team Outcome", businessStage: "Complete purchase", x: 920, y: 120, config: { includeTechnicalTrace: true } },
    ],
    edges: [
      { id: "mae1", source: "ma1", target: "ma2" },
      { id: "mae2", source: "ma2", target: "ma3" },
      { id: "mae3", source: "ma3", target: "ma4" },
      { id: "mae4", source: "ma4", target: "ma5" },
    ],
  };
}

export function createGovernanceApprovalWorkflow(prompt?: string): WorkflowGraphModel {
  return {
    schemaVersion: "agenticvaradhi.workflow-graph/v1",
    id: "wf-domain-governance-approval",
    name: "Governed Approval & Temporary Permission Check",
    description:
      prompt ?? "Issue bounded temporary permission, pause for human approval, validate expiry under virtual time, and reject stale permissions.",
    industry: "Governance & Approvals",
    spendingLimitInr: 0,
    requiresHumanApproval: true,
    offlineCompatible: true,
    executionModeDisclosure: "rule-based-deterministic",
    nodes: [
      { id: "ga1", typeId: "trigger.manual", label: "Create Approval Request", businessStage: "Understand request", x: 40, y: 120, config: {} },
      { id: "ga2", typeId: "gov.lease", label: "Issue Temporary Permission", businessStage: "Check budget and safety", x: 260, y: 120, config: { ttlSeconds: 120 } },
      { id: "ga3", typeId: "gov.approval", label: "Manager Sign-Off Gate", businessStage: "Approve and complete", x: 480, y: 120, config: { approverRole: "finance-controller" } },
      { id: "ga4", typeId: "gov.policy", label: "Verify Permission Freshness", businessStage: "Check budget and safety", x: 700, y: 120, config: { policyTemplate: "strict-approval" } },
      { id: "ga5", typeId: "out.report", label: "Governance Decision Record", businessStage: "Complete purchase", x: 920, y: 120, config: { includeTechnicalTrace: true } },
    ],
    edges: [
      { id: "gae1", source: "ga1", target: "ga2" },
      { id: "gae2", source: "ga2", target: "ga3" },
      { id: "gae3", source: "ga3", target: "ga4" },
      { id: "gae4", source: "ga4", target: "ga5" },
    ],
  };
}

export function createDomainWorkflowGraph(
  domain: SimulationDomain,
  options?: { prompt?: string; budgetLimitInr?: number }
): WorkflowGraphModel {
  switch (domain) {
    case "procurement":
      return createProcurementStarterGraph(options?.prompt, options?.budgetLimitInr ?? 80000);
    case "customer-support":
      return createCustomerSupportWorkflow(options?.prompt);
    case "document-classification":
      return createDocumentClassificationWorkflow(options?.prompt);
    case "infrastructure-inspection":
      return createInfrastructureInspectionWorkflow(options?.prompt);
    case "multi-agent-coordination":
      return createMultiAgentCoordinationWorkflow(options?.prompt);
    case "governance-approval":
      return createGovernanceApprovalWorkflow(options?.prompt);
  }
}

export function inferWorkflowDomain(graph: WorkflowGraphModel): SimulationDomain | "custom" {
  const id = graph.id.toLowerCase();
  const ind = graph.industry.toLowerCase();
  if (id === "wf-domain-customer-support" || ind.includes("support") || ind.includes("customer")) {
    return "customer-support";
  }
  if (id === "wf-domain-document-classification" || ind.includes("document")) {
    return "document-classification";
  }
  if (id === "wf-domain-infrastructure-inspection" || ind.includes("infrastructure") || ind.includes("field")) {
    return "infrastructure-inspection";
  }
  if (id === "wf-domain-multi-agent-coordination" || ind.includes("multi-agent")) {
    return "multi-agent-coordination";
  }
  if (id === "wf-domain-governance-approval" || ind.includes("governance") || ind.includes("approval")) {
    return "governance-approval";
  }
  if (
    id.includes("procurement") ||
    ind.includes("procurement") ||
    graph.nodes.some((n) => n.typeId === "int.mcp_tool" && String(n.config.toolName ?? "").includes("quote"))
  ) {
    return "procurement";
  }
  return "custom";
}
