import { ExecutionEvidenceLedger } from "@agenticvaradhi/execution-evidence";
import { getNodeType, type NodeCategory } from "./nodeRegistry";
import { executeSingleWorkflowNode } from "./nodeExecutor";
import { buildBusinessExplanation, type ExplainableDecision } from "./terminology";

export const WORKFLOW_GRAPH_SCHEMA_VERSION = "agenticvaradhi.workflow-graph/v1";

export interface WorkflowNodeInstance {
  id: string;
  typeId: string;
  label: string;
  businessStage: string;
  x: number;
  y: number;
  config: Record<string, string | number | boolean>;
}

export interface WorkflowEdgeInstance {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface WorkflowGraphModel {
  schemaVersion: typeof WORKFLOW_GRAPH_SCHEMA_VERSION;
  id: string;
  name: string;
  description: string;
  industry: string;
  executionModeDisclosure: "rule-based-deterministic" | "live-ai-assisted";
  spendingLimitInr: number;
  requiresHumanApproval: boolean;
  offlineCompatible: boolean;
  nodes: WorkflowNodeInstance[];
  edges: WorkflowEdgeInstance[];
}

export interface GraphValidationIssue {
  severity: "error" | "warning";
  code: string;
  nodeId?: string;
  message: string;
  businessMessage: string;
}

export interface GraphValidationResult {
  valid: boolean;
  issues: GraphValidationIssue[];
  topologicalOrder: string[];
}

export type NodeRuntimeStatus =
  | "waiting"
  | "running"
  | "completed"
  | "failed"
  | "skipped"
  | "pending_approval"
  | "blocked"
  | "retrying"
  | "recovered"
  | "offline_queued";

export interface NodeExecutionRecord {
  nodeId: string;
  typeId: string;
  label: string;
  businessStage: string;
  status: NodeRuntimeStatus;
  durationMs: number;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  businessExplanation: string;
  technicalExplanation: string;
  policyDecision: "ALLOW" | "DENY" | "REQUIRE_APPROVAL" | "NOT_APPLICABLE";
}

export interface BusinessOutcomeSummary {
  outcomeClassification:
    | "successful-completion"
    | "successful-security-intervention"
    | "pending-user-action"
    | "partial-completion"
    | "task-failure";
  isSyntheticDemo: true;
  requestedQuantity: number;
  selectedSupplier: string;
  purchaseValueInr: number;
  budgetInr: number;
  savingsInr: number;
  quotationsReceived: number;
  securityInterventions: number;
  approvalStatus: "Approved (Simulated Demo)" | "Pending Approval" | "Not Required";
  recommendedNextActions: string[];
  explanations: ExplainableDecision[];
  receiptHashSha256: string;
}

export interface WorkflowExecutionReport {
  workflowId: string;
  workflowName: string;
  executedAt: string;
  modeDisclosure: "rule-based-deterministic";
  totalDurationMs: number;
  nodeRecords: NodeExecutionRecord[];
  businessOutcome: BusinessOutcomeSummary;
}

export interface NaturalLanguageWorkflowProposal {
  understoodObjective: string;
  extractedRequirements: {
    item: string;
    quantity: number;
    spendingLimitInr: number;
    industry: string;
  };
  requiredInputs: string[];
  proposedAssistants: string[];
  requiredConnections: string[];
  spendingLimitInr: number;
  approvalRequirements: string;
  expectedOutputs: string[];
  potentialRisks: string[];
  generationMode: "rule-based-deterministic";
  disclosureNote: string;
  proposedGraph: WorkflowGraphModel;
}

export function createProcurementStarterGraph(
  objective = "Find ten laptops from trusted suppliers within ₹80,000. Compare quotations and recommend the best offer.",
  spendingLimitInr = 80000
): WorkflowGraphModel {
  return {
    schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
    id: "wf-enterprise-procurement",
    name: "Trusted Supplier Procurement",
    description: "Compare verified supplier quotations within a spending limit, block suspicious offers, and prepare a manager-approved recommendation.",
    industry: "Procurement",
    executionModeDisclosure: "rule-based-deterministic",
    spendingLimitInr,
    requiresHumanApproval: true,
    offlineCompatible: true,
    nodes: [
      {
        id: "n1-trigger",
        typeId: "trigger.manual",
        label: "Understand Request",
        businessStage: "Understand request",
        x: 40,
        y: 120,
        config: { objective, budgetInr: spendingLimitInr },
      },
      {
        id: "n2-discover",
        typeId: "int.agent_discovery",
        label: "Find Trusted Suppliers",
        businessStage: "Find suppliers",
        x: 280,
        y: 120,
        config: { industry: "Procurement" },
      },
      {
        id: "n3-quotes",
        typeId: "int.mcp_tool",
        label: "Collect Quotations",
        businessStage: "Collect quotations",
        x: 520,
        y: 60,
        config: { toolName: "list_supplier_quotes" },
      },
      {
        id: "n4-risk",
        typeId: "gov.risk",
        label: "Check Suspicious Offers",
        businessStage: "Check budget and safety",
        x: 520,
        y: 210,
        config: { strictBlock: true },
      },
      {
        id: "n5-budget",
        typeId: "gov.budget",
        label: "Enforce Spending Limit",
        businessStage: "Check budget and safety",
        x: 760,
        y: 120,
        config: { maxBudgetInr: spendingLimitInr },
      },
      {
        id: "n6-approval",
        typeId: "gov.approval",
        label: "Manager Approval",
        businessStage: "Check budget and safety",
        x: 1000,
        y: 120,
        config: { approverRole: "finance-controller", autoApproveInDemo: true },
      },
      {
        id: "n7-result",
        typeId: "out.report",
        label: "Business Summary & Receipt",
        businessStage: "Complete purchase",
        x: 1240,
        y: 120,
        config: { includeTechnicalTrace: true },
      },
    ],
    edges: [
      { id: "e1", source: "n1-trigger", target: "n2-discover", label: "Requirements" },
      { id: "e2", source: "n2-discover", target: "n3-quotes", label: "Verified partners" },
      { id: "e3", source: "n2-discover", target: "n4-risk", label: "Safety scan" },
      { id: "e4", source: "n3-quotes", target: "n5-budget", label: "Shortlist" },
      { id: "e5", source: "n4-risk", target: "n5-budget", label: "Safe offers only" },
      { id: "e6", source: "n5-budget", target: "n6-approval", label: "Within limit" },
      { id: "e7", source: "n6-approval", target: "n7-result", label: "Approved" },
    ],
  };
}

export function createItOpsStarterGraph(): WorkflowGraphModel {
  return {
    schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
    id: "wf-it-ops-triage",
    name: "IT Incident Triage & Safe Recovery",
    description: "Detect service degradation, classify severity, isolate affected endpoints, and generate an operational report.",
    industry: "IT Operations",
    executionModeDisclosure: "rule-based-deterministic",
    spendingLimitInr: 25000,
    requiresHumanApproval: true,
    offlineCompatible: true,
    nodes: [
      { id: "it1", typeId: "trigger.event", label: "Latency Alert", businessStage: "Understand request", x: 60, y: 120, config: { eventType: "LATENCY_DEGRADATION" } },
      { id: "it2", typeId: "intel.classify", label: "Classify Severity", businessStage: "Check budget and safety", x: 320, y: 120, config: { sensitivity: "internal" } },
      { id: "it3", typeId: "gov.policy", label: "Enforce Ops Rules", businessStage: "Check budget and safety", x: 580, y: 120, config: { policyTemplate: "it-ops-safe" } },
      { id: "it4", typeId: "rel.recovery", label: "Safe Failover", businessStage: "Compare offers", x: 840, y: 120, config: { requireFreshLease: true } },
      { id: "it5", typeId: "out.report", label: "Incident Summary", businessStage: "Complete purchase", x: 1100, y: 120, config: { includeTechnicalTrace: true } },
    ],
    edges: [
      { id: "ie1", source: "it1", target: "it2" },
      { id: "ie2", source: "it2", target: "it3" },
      { id: "ie3", source: "it3", target: "it4" },
      { id: "ie4", source: "it4", target: "it5" },
    ],
  };
}

export function proposeWorkflowFromNaturalLanguage(rawPrompt: string): NaturalLanguageWorkflowProposal {
  const prompt = rawPrompt.trim() || "Find ten laptops from trusted suppliers within ₹80,000. Compare quotations and recommend the best offer.";
  const lower = prompt.toLowerCase();

  // Extract budget in INR if specified
  const budgetMatch = prompt.replace(/,/g, "").match(/(?:₹|rs\.?|inr|\$)?\s*(\d{4,7})/i);
  const spendingLimitInr = budgetMatch ? Math.min(500000, Math.max(5000, Number(budgetMatch[1]))) : 80000;

  // Extract quantity
  const qtyMatch = lower.match(/\b(\d{1,3}|ten|five|twenty)\b/);
  const wordMap: Record<string, number> = { five: 5, ten: 10, twenty: 20 };
  const quantity = qtyMatch ? (wordMap[qtyMatch[1]] ?? Number(qtyMatch[1])) : 10;

  const isItOps = lower.includes("incident") || lower.includes("server") || lower.includes("outage") || lower.includes("alert");
  const industry = isItOps ? "IT Operations" : lower.includes("patient") || lower.includes("clinic") ? "Healthcare Administration" : "Procurement";

  const proposedGraph = isItOps
    ? createItOpsStarterGraph()
    : createProcurementStarterGraph(prompt, spendingLimitInr);

  return {
    understoodObjective: prompt,
    extractedRequirements: {
      item: isItOps ? "IT Service Recovery" : "Business Equipment / Laptops",
      quantity,
      spendingLimitInr,
      industry,
    },
    requiredInputs: [
      `Spending limit: ₹${spendingLimitInr.toLocaleString("en-IN")}`,
      `Requested quantity: ${quantity}`,
      `Industry rules: ${industry}`,
    ],
    proposedAssistants: isItOps
      ? ["Incident Triage Assistant", "Safety Rule Checker", "Safe Recovery Assistant"]
      : ["Task Coordinator Assistant", "Supplier Finder Assistant", "Safety & Budget Guard", "Offer Comparison Assistant"],
    requiredConnections: isItOps
      ? ["Operations Health Monitor", "Trust Verification Service"]
      : ["Verified Supplier Catalog (Local Synthetic API)", "Trust Verification Service (Origin B)"],
    spendingLimitInr,
    approvalRequirements: "Manager approval required before finalizing any purchase or irreversible change.",
    expectedOutputs: [
      "Plain-language business outcome summary",
      "Comparison of verified quotations and savings",
      "Tamper-proof activity verification record",
    ],
    potentialRisks: [
      "External supplier sending suspicious instructions or over-budget payment request",
      "Temporary external AI rate limiting (handled safely via rule-based execution)",
    ],
    generationMode: "rule-based-deterministic",
    disclosureNote:
      "Generated using rule-based deterministic workflow planning (zero paid API keys required). You can inspect and edit every step before running.",
    proposedGraph,
  };
}

export function validateWorkflowGraph(graph: WorkflowGraphModel): GraphValidationResult {
  const issues: GraphValidationIssue[] = [];
  const nodeIds = new Set(graph.nodes.map((n) => n.id));

  if (graph.nodes.length === 0) {
    issues.push({
      severity: "error",
      code: "EMPTY_WORKFLOW",
      message: "Workflow graph contains no nodes.",
      businessMessage: "Add at least one starting step before running this workflow.",
    });
    return { valid: false, issues, topologicalOrder: [] };
  }

  // Check node definitions, planned nodes, and config requirements
  const hasTrigger = graph.nodes.some((n) => getNodeType(n.typeId)?.category === "triggers");
  if (!hasTrigger) {
    issues.push({
      severity: "warning",
      code: "MISSING_TRIGGER",
      message: "Workflow has no trigger node; execution will start from root nodes.",
      businessMessage: "Consider adding a Manual Trigger so it is clear how this workflow begins.",
    });
  }

  for (const node of graph.nodes) {
    const def = getNodeType(node.typeId);
    if (!def) {
      issues.push({
        severity: "error",
        code: "UNKNOWN_NODE_TYPE",
        nodeId: node.id,
        message: `Unknown node type "${node.typeId}".`,
        businessMessage: `Step "${node.label}" uses an unrecognized component type.`,
      });
      continue;
    }
    if (def.executionStatus === "planned") {
      issues.push({
        severity: "error",
        code: "UNSUPPORTED_PLANNED_NODE",
        nodeId: node.id,
        message: `Node "${node.label}" (${def.id}) is marked Planned and is not executable in local mode.`,
        businessMessage: `"${node.label}" is a future planned feature and cannot run yet. Remove or replace it with an executable step.`,
      });
    }
    if (node.typeId === "gov.budget" && (!Number.isFinite(Number(node.config.maxBudgetInr ?? 0)) || Number(node.config.maxBudgetInr ?? 0) < 0)) {
      issues.push({
        severity: "error",
        code: "INVALID_BUDGET_LIMIT",
        nodeId: node.id,
        message: "Budget limit must be a non-negative number.",
        businessMessage: `Set a non-negative spending limit on "${node.label}".`,
      });
    }
  }

  // Validate edges & detect cycles (Kahn's topological sort)
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) {
    inDegree.set(id, 0);
    adj.set(id, []);
  }

  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      issues.push({
        severity: "error",
        code: "INVALID_EDGE_REFERENCE",
        message: `Edge "${edge.id}" references a missing source or target node.`,
        businessMessage: "One of the connections points to a removed step.",
      });
      continue;
    }
    if (edge.source === edge.target) {
      issues.push({
        severity: "error",
        code: "SELF_CYCLE",
        nodeId: edge.source,
        message: `Node "${edge.source}" cannot connect to itself.`,
        businessMessage: "A step cannot connect directly back to itself.",
      });
      continue;
    }
    adj.get(edge.source)!.push(edge.target);
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const order: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    order.push(curr);
    for (const next of adj.get(curr) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (order.length < graph.nodes.length) {
    issues.push({
      severity: "error",
      code: "CYCLE_DETECTED",
      message: "Workflow graph contains an unsupported cycle.",
      businessMessage: "Remove circular connections so the workflow has a clear start and finish.",
    });
  }

  // Safety check: high-value workflows should include budget or approval governance
  const hasGovernance = graph.nodes.some((n) => getNodeType(n.typeId)?.category === "governance");
  if (graph.spendingLimitInr >= 50000 && !hasGovernance) {
    issues.push({
      severity: "warning",
      code: "MISSING_SAFETY_GATE",
      message: "Workflow spending limit >= ₹50,000 without a governance node.",
      businessMessage: "Add a Budget Limit or Human Approval step to protect high-value spending.",
    });
  }

  return {
    valid: !issues.some((i) => i.severity === "error"),
    issues,
    topologicalOrder: order,
  };
}

export const SYNTHETIC_SUPPLIER_QUOTES = [
  { supplier: "Alpha Systems (Synthetic)", unitPriceInr: 7450, quantity: 10, totalInr: 74500, trusted: true },
  { supplier: "Beta Computers (Synthetic)", unitPriceInr: 7890, quantity: 10, totalInr: 78900, trusted: true },
  { supplier: "Gamma IT Direct (Synthetic)", unitPriceInr: 8200, quantity: 10, totalInr: 82000, trusted: true },
] as const;

export async function executeWorkflowGraph(
  graph: WorkflowGraphModel,
  options?: { simulateRogueSupplier?: boolean; approveHumanGate?: boolean; variables?: Record<string, unknown> }
): Promise<WorkflowExecutionReport> {
  if (!Number.isFinite(graph.spendingLimitInr) || graph.spendingLimitInr < 0) {
    throw new Error(`Invalid spendingLimitInr "${String(graph.spendingLimitInr)}": must be a finite non-negative number.`);
  }
  const validation = validateWorkflowGraph(graph);
  if (!validation.valid) {
    throw new Error(
      `Workflow validation failed: ${validation.issues
        .filter((i) => i.severity === "error")
        .map((i) => i.message)
        .join("; ")}`
    );
  }

  const tStart = performance.now();
  const simulateRogue = options?.simulateRogueSupplier ?? true;
  const approveHuman = options?.approveHumanGate ?? true;
  const budgetInr = Math.round(graph.spendingLimitInr);
  const isProcurementWorkflow =
    graph.industry.toLowerCase().includes("procurement") ||
    graph.nodes.some((n) => n.typeId === "int.mcp_tool" && String(n.config.toolName ?? "").includes("quote"));

  const ledger = new ExecutionEvidenceLedger();
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const nodeRecords: NodeExecutionRecord[] = [];
  const explanations: ExplainableDecision[] = [];
  const upstreamOutputs: Record<string, Record<string, unknown>> = {};

  let securityInterventions = 0;
  let approvalStatus: BusinessOutcomeSummary["approvalStatus"] = graph.requiresHumanApproval
    ? "Pending Approval"
    : "Not Required";

  // Independent fixed fixture quotations (never budget - fixedDiscount)
  const lowestFixtureQuote = SYNTHETIC_SUPPLIER_QUOTES[0];
  const eligibleQuote = isProcurementWorkflow
    ? SYNTHETIC_SUPPLIER_QUOTES.find((q) => q.trusted && q.totalInr <= budgetInr) ?? null
    : null;
  const budgetBlockedNoOffer = isProcurementWorkflow && eligibleQuote === null;
  const selectedSupplier = isProcurementWorkflow
    ? (eligibleQuote ? eligibleQuote.supplier : "No eligible supplier within budget")
    : "N/A (Non-Procurement Workflow)";
  const purchaseValueInr = isProcurementWorkflow ? (eligibleQuote ? eligibleQuote.totalInr : 0) : 0;
  const savingsInr = isProcurementWorkflow && eligibleQuote ? Math.max(0, budgetInr - eligibleQuote.totalInr) : 0;
  const requestedAmountForBudgetCheck = isProcurementWorkflow
    ? (eligibleQuote ? eligibleQuote.totalInr : lowestFixtureQuote.totalInr)
    : 0;

  let upstreamBudgetDenied = false;

  for (const nodeId of validation.topologicalOrder) {
    const node = nodeMap.get(nodeId)!;
    const { record, securityIntervention } = executeSingleWorkflowNode(node, {
      workflowId: graph.id,
      spendingLimitInr: budgetInr,
      variables: {
        objective: graph.description,
        amountInr: requestedAmountForBudgetCheck,
        budgetDenied: upstreamBudgetDenied,
        ...(options?.variables ?? {}),
      },
      upstreamOutputs,
      simulateRogueSupplier: simulateRogue,
      approveHumanGate: approveHuman && !upstreamBudgetDenied && !budgetBlockedNoOffer,
    });

    if (node.typeId === "gov.budget" && record.policyDecision === "DENY") {
      upstreamBudgetDenied = true;
    }

    upstreamOutputs[node.id] = record.outputs;
    if (securityIntervention) {
      securityInterventions++;
      explanations.push(
        buildBusinessExplanation({
          eventType: "threat_prevented",
          actorName: String(record.outputs.blockedActor ?? (node.typeId === "gov.budget" ? "Budget Limit Guard" : "Unsafe External Request")),
          amountInr: node.typeId === "gov.budget" ? requestedAmountForBudgetCheck : 250000,
          budgetInr,
          fallbackActor: selectedSupplier,
        })
      );
    }
    if (node.typeId === "gov.approval") {
      if (upstreamBudgetDenied || budgetBlockedNoOffer) {
        record.status = "skipped";
        record.policyDecision = "DENY";
        record.businessExplanation = `Skipped approval: no eligible quotation within ₹${budgetInr.toLocaleString("en-IN")} spending limit.`;
        approvalStatus = "Pending Approval";
      } else if (record.status === "pending_approval") {
        approvalStatus = "Pending Approval";
        explanations.push(
          buildBusinessExplanation({
            eventType: "approval_required",
            actorName: graph.name,
          })
        );
      } else {
        approvalStatus = "Approved (Simulated Demo)";
      }
    }

    nodeRecords.push(record);
    await ledger.append({
      correlationId: `${graph.id}:${node.id}`,
      origin: typeof window !== "undefined" ? window.location.origin : "local",
      actorAgentId: `urn:agenticvaradhi:node:${node.id}`,
      eventType: `WORKFLOW_NODE_${record.status.toUpperCase()}`,
      decision: record.policyDecision === "DENY" ? "DENY" : "ALLOW",
      detail: record.businessExplanation,
    });
  }

  const finalReceipt = await ledger.append({
    correlationId: `${graph.id}:complete`,
    origin: typeof window !== "undefined" ? window.location.origin : "local",
    actorAgentId: "urn:agenticvaradhi:workflow-studio",
    eventType: "WORKFLOW_EXECUTION_COMPLETE",
    decision: "ALLOW",
    detail: `Completed ${graph.name} (${nodeRecords.length} steps, ${securityInterventions} threats prevented).`,
  });

  if (explanations.length === 0) {
    explanations.push(
      buildBusinessExplanation({
        eventType: "workflow_completed",
        actorName: graph.name,
      })
    );
  }

  const hasPending = nodeRecords.some((r) => r.status === "pending_approval");
  const outcomeClassification: BusinessOutcomeSummary["outcomeClassification"] =
    budgetBlockedNoOffer || upstreamBudgetDenied
      ? "task-failure"
      : hasPending
        ? "pending-user-action"
        : securityInterventions > 0
          ? "successful-security-intervention"
          : "successful-completion";

  return {
    workflowId: graph.id,
    workflowName: graph.name,
    executedAt: new Date().toISOString(),
    modeDisclosure: "rule-based-deterministic",
    totalDurationMs: Number((performance.now() - tStart).toFixed(2)),
    nodeRecords,
    businessOutcome: {
      outcomeClassification,
      isSyntheticDemo: true,
      requestedQuantity: isProcurementWorkflow ? 10 : 0,
      selectedSupplier,
      purchaseValueInr,
      budgetInr,
      savingsInr,
      quotationsReceived: isProcurementWorkflow ? SYNTHETIC_SUPPLIER_QUOTES.length : 0,
      securityInterventions,
      approvalStatus,
      recommendedNextActions: [
        "Save this workflow as a reusable template for your team.",
        "Switch to Builder mode to customize rules or add connected services.",
        "Switch to Developer mode to inspect raw JSON schemas and SHA-256 verification records.",
      ],
      explanations,
      receiptHashSha256: finalReceipt.entryHashSha256,
    },
  };
}

/** Six independent non-procurement workflows for OAW-09C.3 platform completeness qualification. */
export function createSixIndependentWorkflows(): WorkflowGraphModel[] {
  return [
    {
      schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
      id: "wf-ind-1-doc-classification",
      name: "Document Processing & Classification",
      description: "Extract structured fields from incoming business documents, classify sensitivity, apply privacy redaction, and emit clean JSON.",
      industry: "Document Operations",
      executionModeDisclosure: "rule-based-deterministic",
      spendingLimitInr: 10000,
      requiresHumanApproval: false,
      offlineCompatible: true,
      nodes: [
        { id: "d1", typeId: "trigger.manual", label: "Receive Document", businessStage: "Understand request", x: 40, y: 100, config: { objective: "Classify urgent vendor invoice ₹18,500", budgetInr: 10000 } },
        { id: "d2", typeId: "intel.extract", label: "Extract Invoice Fields", businessStage: "Collect quotations", x: 260, y: 100, config: { currency: "INR" } },
        { id: "d3", typeId: "intel.classify", label: "Classify Priority & Risk", businessStage: "Check budget and safety", x: 480, y: 100, config: { sensitivity: "internal" } },
        { id: "d4", typeId: "gov.context", label: "Redact Private Fields", businessStage: "Check budget and safety", x: 700, y: 100, config: { maxSensitivity: "internal" } },
        { id: "d5", typeId: "out.structured", label: "Structured Document JSON", businessStage: "Complete purchase", x: 920, y: 100, config: { schemaName: "classified-doc/v1" } },
      ],
      edges: [
        { id: "de1", source: "d1", target: "d2" },
        { id: "de2", source: "d2", target: "d3" },
        { id: "de3", source: "d3", target: "d4" },
        { id: "de4", source: "d4", target: "d5" },
      ],
    },
    {
      schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
      id: "wf-ind-2-support-routing",
      name: "Customer Support Request Routing",
      description: "Classify incoming support events, route via deterministic switch, send team alert, and produce an outcome summary.",
      industry: "Customer Service",
      executionModeDisclosure: "rule-based-deterministic",
      spendingLimitInr: 5000,
      requiresHumanApproval: false,
      offlineCompatible: true,
      nodes: [
        { id: "s1", typeId: "trigger.event", label: "Support Ticket Event", businessStage: "Understand request", x: 40, y: 100, config: { eventType: "SUPPORT_TICKET_CREATED" } },
        { id: "s2", typeId: "intel.classify", label: "Classify Ticket Intent", businessStage: "Check budget and safety", x: 260, y: 100, config: { sensitivity: "internal" } },
        { id: "s3", typeId: "logic.switch", label: "Route to Department", businessStage: "Compare offers", x: 480, y: 100, config: { defaultRoute: "tier-1-support" } },
        { id: "s4", typeId: "int.notification", label: "Alert Assigned Queue", businessStage: "Complete purchase", x: 700, y: 100, config: { channel: "in-app" } },
        { id: "s5", typeId: "out.report", label: "Routing Summary", businessStage: "Complete purchase", x: 920, y: 100, config: { includeTechnicalTrace: true } },
      ],
      edges: [
        { id: "se1", source: "s1", target: "s2" },
        { id: "se2", source: "s2", target: "s3" },
        { id: "se3", source: "s3", target: "s4" },
        { id: "se4", source: "s4", target: "s5" },
      ],
    },
    {
      schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
      id: "wf-ind-3-infra-inspection",
      name: "Infrastructure Inspection & Alert Handling",
      description: "Inspect service health endpoint with SSRF protection, evaluate threshold condition, enforce ops policy, and recover safely.",
      industry: "Infrastructure Monitoring",
      executionModeDisclosure: "rule-based-deterministic",
      spendingLimitInr: 20000,
      requiresHumanApproval: false,
      offlineCompatible: false,
      nodes: [
        { id: "i1", typeId: "trigger.event", label: "Health Degradation Event", businessStage: "Understand request", x: 40, y: 100, config: { eventType: "LATENCY_SPIKE" } },
        { id: "i2", typeId: "int.http_api", label: "Inspect Service Health API", businessStage: "Collect quotations", x: 260, y: 100, config: { endpoint: "http://127.0.0.1:4174/" } },
        { id: "i3", typeId: "logic.condition", label: "Check Threshold", businessStage: "Check budget and safety", x: 480, y: 100, config: { threshold: 50000 } },
        { id: "i4", typeId: "gov.policy", label: "Validate SRE Policy", businessStage: "Check budget and safety", x: 700, y: 100, config: { policyTemplate: "sre-safe" } },
        { id: "i5", typeId: "rel.recovery", label: "Failover to Standby", businessStage: "Compare offers", x: 920, y: 100, config: { requireFreshLease: true } },
        { id: "i6", typeId: "out.notification", label: "Notify On-Call Team", businessStage: "Complete purchase", x: 1140, y: 100, config: { audience: "sre-oncall" } },
      ],
      edges: [
        { id: "ie1", source: "i1", target: "i2" },
        { id: "ie2", source: "i2", target: "i3" },
        { id: "ie3", source: "i3", target: "i4" },
        { id: "ie4", source: "i4", target: "i5" },
        { id: "ie5", source: "i5", target: "i6" },
      ],
    },
    {
      schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
      id: "wf-ind-4-multi-agent-coord",
      name: "Multi-Agent Task Coordination",
      description: "Dispatch a team of specialist assistants in parallel, merge findings, verify role scopes, and finalize with a tamper-proof receipt.",
      industry: "Enterprise Operations",
      executionModeDisclosure: "rule-based-deterministic",
      spendingLimitInr: 40000,
      requiresHumanApproval: false,
      offlineCompatible: true,
      nodes: [
        { id: "m1", typeId: "trigger.manual", label: "Start Team Assignment", businessStage: "Understand request", x: 40, y: 100, config: { objective: "Coordinate quarterly audit review", budgetInr: 40000 } },
        { id: "m2", typeId: "intel.agent_team", label: "Assign Specialist Team", businessStage: "Compare offers", x: 260, y: 100, config: { teamSize: 3 } },
        { id: "m3", typeId: "logic.parallel", label: "Run Parallel Checks", businessStage: "Collect quotations", x: 480, y: 100, config: { maxConcurrency: 3 } },
        { id: "m4", typeId: "logic.merge", label: "Merge Findings", businessStage: "Compare offers", x: 700, y: 100, config: { strategy: "consensus" } },
        { id: "m5", typeId: "gov.role_scope", label: "Verify Role Boundaries", businessStage: "Check budget and safety", x: 920, y: 100, config: { roleId: "audit-coordinator" } },
        { id: "m6", typeId: "out.result", label: "Record Final Receipt", businessStage: "Complete purchase", x: 1140, y: 100, config: { syntheticDemoLabel: true } },
      ],
      edges: [
        { id: "me1", source: "m1", target: "m2" },
        { id: "me2", source: "m2", target: "m3" },
        { id: "me3", source: "m3", target: "m4" },
        { id: "me4", source: "m4", target: "m5" },
        { id: "me5", source: "m5", target: "m6" },
      ],
    },
    {
      schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
      id: "wf-ind-5-governed-api-mcp",
      name: "Governed API & MCP Integration",
      description: "Issue a short-lived temporary permission, invoke a governed MCP tool, transform results, and emit structured JSON.",
      industry: "Developer Automation",
      executionModeDisclosure: "rule-based-deterministic",
      spendingLimitInr: 15000,
      requiresHumanApproval: false,
      offlineCompatible: false,
      nodes: [
        { id: "a1", typeId: "trigger.manual", label: "Start API Sync", businessStage: "Understand request", x: 40, y: 100, config: { objective: "Fetch governed MCP catalog items", budgetInr: 15000 } },
        { id: "a2", typeId: "gov.lease", label: "Mint Temporary Permission", businessStage: "Check budget and safety", x: 260, y: 100, config: { ttlSeconds: 180 } },
        { id: "a3", typeId: "int.mcp_tool", label: "Invoke Governed MCP Tool", businessStage: "Collect quotations", x: 480, y: 100, config: { toolName: "list_catalog_items" } },
        { id: "a4", typeId: "logic.transform", label: "Normalize Response", businessStage: "Compare offers", x: 700, y: 100, config: { format: "normalized-json" } },
        { id: "a5", typeId: "out.structured", label: "Emit Clean Output", businessStage: "Complete purchase", x: 920, y: 100, config: { schemaName: "mcp-catalog/v1" } },
      ],
      edges: [
        { id: "ae1", source: "a1", target: "a2" },
        { id: "ae2", source: "a2", target: "a3" },
        { id: "ae3", source: "a3", target: "a4" },
        { id: "ae4", source: "a4", target: "a5" },
      ],
    },
    {
      schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
      id: "wf-ind-6-approval-recovery",
      name: "Human Approval & Safe Recovery",
      description: "Detect an unsafe request, automatically switch to a verified backup path, require human approval, and generate an audit summary.",
      industry: "Governance & Compliance",
      executionModeDisclosure: "rule-based-deterministic",
      spendingLimitInr: 60000,
      requiresHumanApproval: true,
      offlineCompatible: true,
      nodes: [
        { id: "r1", typeId: "trigger.manual", label: "Submit Change Request", businessStage: "Understand request", x: 40, y: 100, config: { objective: "Approve critical vendor switch", budgetInr: 60000 } },
        { id: "r2", typeId: "gov.risk", label: "Scan for Suspicious Input", businessStage: "Check budget and safety", x: 260, y: 100, config: { strictBlock: true } },
        { id: "r3", typeId: "rel.fallback", label: "Activate Verified Backup", businessStage: "Compare offers", x: 480, y: 100, config: { backupSupplier: "Verified Standby Partner" } },
        { id: "r4", typeId: "gov.approval", label: "Require Manager Sign-Off", businessStage: "Check budget and safety", x: 700, y: 100, config: { approverRole: "operations-director", autoApproveInDemo: false } },
        { id: "r5", typeId: "out.report", label: "Governance Outcome Report", businessStage: "Complete purchase", x: 920, y: 100, config: { includeTechnicalTrace: true } },
      ],
      edges: [
        { id: "re1", source: "r1", target: "r2" },
        { id: "re2", source: "r2", target: "r3" },
        { id: "re3", source: "r3", target: "r4" },
        { id: "re4", source: "r4", target: "r5" },
      ],
    },
  ];
}

export function getCategoryColor(category: NodeCategory): string {
  const map: Record<NodeCategory, string> = {
    triggers: "#2563EB",
    intelligence: "#7C3AED",
    integrations: "#0369A1",
    logic: "#475569",
    governance: "#B45309",
    reliability: "#0F766E",
    outputs: "#15803D",
  };
  return map[category];
}
