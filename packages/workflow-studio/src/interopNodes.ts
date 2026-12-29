import type { NodeTypeDefinition } from "./nodeRegistry";
import { getNodeType } from "./nodeRegistry";
import type { WorkflowGraphModel, WorkflowNodeInstance } from "./workflowGraph";

export type SideEffectClassification = "read-only" | "stateful-local" | "external-network" | "governance-gate";

export interface InteropNodeContract extends NodeTypeDefinition {
  sideEffectClass: SideEffectClassification;
  defaultTimeoutMs: number;
  maxBoundedIterations?: number;
  maxBoundedRetries?: number;
}

export const OAW_INTEROP_NODE_CONTRACTS: InteropNodeContract[] = [
  {
    id: "oaw.discover_site",
    category: "integrations",
    displayName: "Discover Agentic Website",
    businessStage: "Find suppliers",
    businessDescription: "Discovers a partner website's public agent-manifest.json and advertised agents.",
    technicalDescription: "Fetches & validates OAW MVP Profile 0.3 manifest with strict origin & size checks.",
    inputSchema: { targetOrigin: "string" },
    outputSchema: { valid: "boolean", agents: "array", capabilities: "array" },
    configSchema: { targetOrigin: { type: "string", default: "http://localhost:4174", label: "Partner Origin URL" } },
    requiredPermissions: ["oaw.discover"],
    runtimeCapability: "agenticvaradhi:oaw:discover",
    executionStatus: "executable",
    offlineCompatible: false,
    validationRules: ["targetOrigin must be HTTPS or loopback HTTP"],
    sideEffectClass: "external-network",
    defaultTimeoutMs: 5000,
  },
  {
    id: "oaw.match_capability",
    category: "integrations",
    displayName: "Match Advertised Capability",
    businessStage: "Find suppliers",
    businessDescription: "Matches an advertised partner capability to the workflow task requirements.",
    technicalDescription: "Evaluates input/output schema compatibility and governance restrictions.",
    inputSchema: { capabilityQuery: "string", providedInputKeys: "array" },
    outputSchema: { matched: "boolean", score: "number", capabilityId: "string" },
    configSchema: { capabilityQuery: { type: "string", default: "verify_lease", label: "Capability Query" } },
    requiredPermissions: ["oaw.inspect"],
    runtimeCapability: "agenticvaradhi:oaw:match",
    executionStatus: "executable",
    offlineCompatible: true,
    validationRules: ["capabilityQuery required"],
    sideEffectClass: "read-only",
    defaultTimeoutMs: 1000,
  },
  {
    id: "oaw.invoke_agent",
    category: "integrations",
    displayName: "Invoke Cross-Origin Agent",
    businessStage: "Compare offers",
    businessDescription: "Sends a governed, correlated request to an approved partner website agent.",
    technicalDescription: "Executes correlated cross-origin call with delegation check, loop guard, and timeout.",
    inputSchema: { targetOrigin: "string", capabilityId: "string", payload: "object" },
    outputSchema: { ok: "boolean", decision: "string", output: "object" },
    configSchema: { timeoutMs: { type: "number", default: 4000, label: "Timeout (ms)" } },
    requiredPermissions: ["oaw.invoke", "delegation.authorized"],
    runtimeCapability: "agenticvaradhi:oaw:invoke",
    executionStatus: "executable",
    offlineCompatible: false,
    validationRules: ["delegation must be explicitly authorized", "timeoutMs <= 30000"],
    sideEffectClass: "external-network",
    defaultTimeoutMs: 4000,
    maxBoundedRetries: 3,
  },
  {
    id: "oaw.validate_response",
    category: "governance",
    displayName: "Validate Structured Response",
    businessStage: "Check budget and safety",
    businessDescription: "Verifies that an external agent's reply matches expected fields and contains no unsafe instructions.",
    technicalDescription: "Validates JSON structure and rejects remote attempts to expand local permissions.",
    inputSchema: { rawResponse: "object", requiredFields: "array" },
    outputSchema: { valid: "boolean", missingFields: "array" },
    configSchema: { strictMode: { type: "boolean", default: true, label: "Strict Schema Validation" } },
    requiredPermissions: ["governance.validate"],
    runtimeCapability: "agenticvaradhi:oaw:validate-response",
    executionStatus: "executable",
    offlineCompatible: true,
    validationRules: ["remote responses treated as untrusted data"],
    sideEffectClass: "governance-gate",
    defaultTimeoutMs: 1000,
  },
  {
    id: "logic.bounded_loop",
    category: "logic",
    displayName: "Bounded Iteration",
    businessStage: "Compare offers",
    businessDescription: "Repeats a step over a list with a strict upper limit to prevent infinite loops.",
    technicalDescription: "Deterministic bounded iterator enforcing maxIterations <= 50.",
    inputSchema: { items: "array" },
    outputSchema: { processedCount: "number", results: "array" },
    configSchema: { maxIterations: { type: "number", default: 10, label: "Max Iterations (1-50)" } },
    requiredPermissions: ["workflow.execute"],
    runtimeCapability: "agenticvaradhi:logic:bounded-loop",
    executionStatus: "executable",
    offlineCompatible: true,
    validationRules: ["maxIterations must be between 1 and 50"],
    sideEffectClass: "read-only",
    defaultTimeoutMs: 2000,
    maxBoundedIterations: 50,
  },
  {
    id: "rel.dedupe_guard",
    category: "reliability",
    displayName: "Duplicate Request Guard",
    businessStage: "Check budget and safety",
    businessDescription: "Blocks accidental duplicate requests so actions are never executed twice.",
    technicalDescription: "Idempotency key guard rejecting duplicate requestId side effects.",
    inputSchema: { requestId: "string" },
    outputSchema: { allowed: "boolean", duplicateDetected: "boolean" },
    configSchema: { ttlSeconds: { type: "number", default: 300, label: "Dedupe Window (sec)" } },
    requiredPermissions: ["reliability.dedupe"],
    runtimeCapability: "agenticvaradhi:reliability:dedupe",
    executionStatus: "executable",
    offlineCompatible: true,
    validationRules: ["requestId must be non-empty"],
    sideEffectClass: "stateful-local",
    defaultTimeoutMs: 500,
  },
];

export function getAnyNodeContract(typeId: string): NodeTypeDefinition | undefined {
  return getNodeType(typeId) ?? OAW_INTEROP_NODE_CONTRACTS.find((n) => n.id === typeId);
}

export function validateEdgeConnection(
  source: WorkflowNodeInstance,
  target: WorkflowNodeInstance
): { valid: boolean; reason?: string } {
  if (source.id === target.id) {
    return { valid: false, reason: `Self-loop connection rejected on node "${source.id}".` };
  }
  const srcDef = getAnyNodeContract(source.typeId);
  const tgtDef = getAnyNodeContract(target.typeId);
  if (!srcDef) return { valid: false, reason: `Unknown source node type "${source.typeId}".` };
  if (!tgtDef) return { valid: false, reason: `Unknown target node type "${target.typeId}".` };
  if (srcDef.executionStatus === "planned") {
    return { valid: false, reason: `Cannot connect planned node "${srcDef.displayName}" as an executable source.` };
  }
  if (tgtDef.executionStatus === "planned") {
    return { valid: false, reason: `Cannot connect to planned node "${tgtDef.displayName}".` };
  }
  if (srcDef.category === "outputs") {
    return { valid: false, reason: `Terminal output node "${srcDef.displayName}" cannot connect to downstream nodes.` };
  }
  if (tgtDef.category === "triggers") {
    return { valid: false, reason: `Trigger node "${tgtDef.displayName}" cannot receive incoming edges.` };
  }
  return { valid: true };
}

const IMPORT_SECRET_RE =
  /(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|-----BEGIN\s+[A-Z ]+PRIVATE KEY-----)/i;
const IMPORT_UNSAFE_CODE_RE =
  /(\beval\s*\(|\bnew\s+Function\s*\(|<script\b|\bchild_process\b|javascript:)/i;

export function validateImportedWorkflowGraph(raw: unknown): {
  valid: boolean;
  errors: string[];
  graph?: WorkflowGraphModel;
} {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, errors: ["Imported workflow must be a JSON object."] };
  }
  const serialized = JSON.stringify(raw).replace(/"\[REDACTED(?:_PATTERN)?\]"/g, '""');
  if (IMPORT_SECRET_RE.test(serialized)) {
    errors.push("Imported workflow contains secret or credential material.");
  }
  if (IMPORT_UNSAFE_CODE_RE.test(serialized)) {
    errors.push("Imported workflow contains unsafe executable code or script patterns.");
  }

  const g = raw as Partial<WorkflowGraphModel>;
  if (g.schemaVersion !== "agenticvaradhi.workflow-graph/v1") {
    errors.push('schemaVersion must be "agenticvaradhi.workflow-graph/v1".');
  }
  if (!g.id || !g.name || !Array.isArray(g.nodes) || !Array.isArray(g.edges)) {
    errors.push("Workflow must contain id, name, nodes[], and edges[].");
  }
  if (typeof g.spendingLimitInr === "number" && (!Number.isFinite(g.spendingLimitInr) || g.spendingLimitInr < 0)) {
    errors.push("spendingLimitInr must be a non-negative finite number.");
  }

  if (Array.isArray(g.nodes)) {
    const nodeMap = new Map(g.nodes.map((n) => [n.id, n]));
    for (const node of g.nodes) {
      const def = getAnyNodeContract(node.typeId);
      if (!def) {
        errors.push(`Unknown node type "${node.typeId}" on node "${node.id}".`);
        continue;
      }
      if (def.executionStatus === "planned") {
        errors.push(`Planned node "${node.typeId}" cannot be activated in an imported workflow.`);
      }
      const maxIter = Number(node.config?.maxIterations ?? 0);
      if (maxIter > 50) {
        errors.push(`Node "${node.id}" exceeds bounded iteration ceiling (maxIterations=${maxIter} > 50).`);
      }
      const maxRet = Number(node.config?.maxRetries ?? 0);
      if (maxRet > 10) {
        errors.push(`Node "${node.id}" exceeds bounded retry ceiling (maxRetries=${maxRet} > 10).`);
      }
    }
    if (Array.isArray(g.edges)) {
      for (const edge of g.edges) {
        const s = nodeMap.get(edge.source);
        const t = nodeMap.get(edge.target);
        if (!s || !t) {
          errors.push(`Edge "${edge.id}" references missing node.`);
        } else {
          const check = validateEdgeConnection(s, t);
          if (!check.valid) errors.push(check.reason ?? "Invalid edge connection.");
        }
      }
    }
  }

  return errors.length === 0
    ? { valid: true, errors: [], graph: g as WorkflowGraphModel }
    : { valid: false, errors };
}
