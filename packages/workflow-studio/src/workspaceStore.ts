/**
 * Local Project & Multi-Workflow Workspace Store with persistence, versioning,
 * secret-redacted export, and strict unsafe-import validation.
 * Note: Uses browser localStorage locally; production multi-user persistence requires
 * an external transactional database (e.g. PostgreSQL).
 */
import {
  WORKFLOW_GRAPH_SCHEMA_VERSION,
  validateWorkflowGraph,
  type WorkflowGraphModel,
} from "./workflowGraph";

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  industry: string;
  defaultBudgetInr: number;
  createdAt: string;
  updatedAt: string;
}

export interface SavedWorkflowRecord {
  id: string;
  projectId: string;
  version: number;
  savedAt: string;
  graph: WorkflowGraphModel;
}

export interface WorkspaceSnapshot {
  schemaVersion: "agenticvaradhi.workspace/v1";
  projects: WorkspaceProject[];
  workflows: SavedWorkflowRecord[];
}

const SECRET_KEY_RE = /(api[_-]?key|secret|token|password|private[_-]?key)/i;
const SECRET_VALUE_RE = /(sk-or-v1-[a-zA-Z0-9]+|sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z-_]{20,})/;
const SSRF_HOST_RE = /(169\.254\.169\.254|metadata\.google\.internal|file:\/\/)/i;

export function createBlankWorkflowGraph(
  name = "Untitled Workflow",
  industry = "General",
  spendingLimitInr = 25000
): WorkflowGraphModel {
  return {
    schemaVersion: WORKFLOW_GRAPH_SCHEMA_VERSION,
    id: `wf-${Date.now().toString(36)}`,
    name,
    description: "Custom workflow created from a blank canvas.",
    industry,
    executionModeDisclosure: "rule-based-deterministic",
    spendingLimitInr,
    requiresHumanApproval: false,
    offlineCompatible: true,
    nodes: [],
    edges: [],
  };
}

/** Strips any accidental secret-like fields or values before exporting a workflow definition. */
export function sanitizeWorkflowForExport(graph: WorkflowGraphModel): {
  sanitized: WorkflowGraphModel;
  redactedFields: string[];
} {
  const copy = structuredClone(graph);
  const redactedFields: string[] = [];

  for (const node of copy.nodes) {
    for (const [k, v] of Object.entries(node.config)) {
      if (SECRET_KEY_RE.test(k) || (typeof v === "string" && SECRET_VALUE_RE.test(v))) {
        node.config[k] = "[REDACTED_SECRET_REF]";
        redactedFields.push(`${node.id}.${k}`);
      }
    }
  }
  return { sanitized: copy, redactedFields };
}

/** Strictly validates an imported workflow JSON string against schema, SSRF, secrets, and cycles. */
export function importWorkflowGraphJson(rawJson: string): {
  ok: boolean;
  graph?: WorkflowGraphModel;
  errors: string[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errors: ["Invalid JSON syntax."] };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, errors: ["Workflow definition must be a JSON object."] };
  }
  const obj = parsed as Partial<WorkflowGraphModel>;
  if (obj.schemaVersion !== WORKFLOW_GRAPH_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [`Unsupported schemaVersion "${String(obj.schemaVersion)}". Expected "${WORKFLOW_GRAPH_SCHEMA_VERSION}".`],
    };
  }
  if (!obj.id || !obj.name || !Array.isArray(obj.nodes) || !Array.isArray(obj.edges)) {
    return { ok: false, errors: ["Missing required fields: id, name, nodes[], edges[]."] };
  }

  // Reject embedded plaintext secrets or SSRF metadata targets on import
  const errors: string[] = [];
  for (const node of obj.nodes) {
    if (!node || typeof node !== "object" || !node.id || !node.typeId) {
      errors.push("Malformed node entry in imported workflow.");
      continue;
    }
    for (const [k, v] of Object.entries(node.config ?? {})) {
      if (typeof v === "string" && SECRET_VALUE_RE.test(v)) {
        errors.push(`Rejected embedded secret in node "${node.id}" field "${k}". Use secret references only.`);
      }
      if (typeof v === "string" && SSRF_HOST_RE.test(v)) {
        errors.push(`Blocked unsafe SSRF endpoint in node "${node.id}" field "${k}".`);
      }
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  const graph = obj as WorkflowGraphModel;
  if (graph.nodes.length > 0) {
    const val = validateWorkflowGraph(graph);
    if (!val.valid) {
      return {
        ok: false,
        errors: val.issues.filter((i) => i.severity === "error").map((i) => i.message),
      };
    }
  }
  return { ok: true, graph, errors: [] };
}

export class ProjectWorkspaceStore {
  private readonly storageKey: string;
  private snapshot: WorkspaceSnapshot;

  constructor(storageKey = "agenticvaradhi.workspace.v1") {
    this.storageKey = storageKey;
    this.snapshot = this.load();
  }

  private load(): WorkspaceSnapshot {
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(this.storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as WorkspaceSnapshot;
          if (parsed?.schemaVersion === "agenticvaradhi.workspace/v1") {
            return parsed;
          }
        }
      }
    } catch {
      // fall through to default
    }
    const now = new Date().toISOString();
    return {
      schemaVersion: "agenticvaradhi.workspace/v1",
      projects: [
        {
          id: "proj-default",
          name: "Default Enterprise Workspace",
          description: "Primary local workspace for building and testing governed agentic workflows.",
          industry: "General",
          defaultBudgetInr: 80000,
          createdAt: now,
          updatedAt: now,
        },
      ],
      workflows: [],
    };
  }

  private persist(): void {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(this.storageKey, JSON.stringify(this.snapshot));
      }
    } catch {
      // non-browser or quota-limited environment
    }
  }

  listProjects(): WorkspaceProject[] {
    return [...this.snapshot.projects];
  }

  createProject(input: {
    name: string;
    description?: string;
    industry?: string;
    defaultBudgetInr?: number;
  }): WorkspaceProject {
    const name = input.name.trim();
    if (!name) throw new Error("Project name is required.");
    const now = new Date().toISOString();
    const project: WorkspaceProject = {
      id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      description: input.description?.trim() || "Independent user project",
      industry: input.industry?.trim() || "General",
      defaultBudgetInr: Math.max(1000, Number(input.defaultBudgetInr ?? 50000)),
      createdAt: now,
      updatedAt: now,
    };
    this.snapshot.projects.push(project);
    this.persist();
    return project;
  }

  listWorkflows(projectId?: string): SavedWorkflowRecord[] {
    return this.snapshot.workflows
      .filter((w) => (!projectId ? true : w.projectId === projectId))
      .map((w) => structuredClone(w));
  }

  saveWorkflow(projectId: string, graph: WorkflowGraphModel): SavedWorkflowRecord {
    const proj = this.snapshot.projects.find((p) => p.id === projectId);
    if (!proj) throw new Error(`Unknown project "${projectId}".`);
    const { sanitized } = sanitizeWorkflowForExport(graph);
    const existingIdx = this.snapshot.workflows.findIndex(
      (w) => w.id === sanitized.id && w.projectId === projectId
    );
    const version = existingIdx >= 0 ? this.snapshot.workflows[existingIdx].version + 1 : 1;
    const record: SavedWorkflowRecord = {
      id: sanitized.id,
      projectId,
      version,
      savedAt: new Date().toISOString(),
      graph: sanitized,
    };
    if (existingIdx >= 0) this.snapshot.workflows[existingIdx] = record;
    else this.snapshot.workflows.push(record);
    this.persist();
    return structuredClone(record);
  }

  duplicateWorkflow(projectId: string, workflowId: string): SavedWorkflowRecord {
    const src = this.snapshot.workflows.find(
      (w) => w.id === workflowId && w.projectId === projectId
    );
    if (!src) throw new Error(`Workflow "${workflowId}" not found in project "${projectId}".`);
    const copy: WorkflowGraphModel = {
      ...structuredClone(src.graph),
      id: `${src.graph.id}-copy-${Date.now().toString(36).slice(-4)}`,
      name: `${src.graph.name} (Copy)`,
    };
    return this.saveWorkflow(projectId, copy);
  }

  deleteWorkflow(projectId: string, workflowId: string): boolean {
    const before = this.snapshot.workflows.length;
    this.snapshot.workflows = this.snapshot.workflows.filter(
      (w) => !(w.id === workflowId && w.projectId === projectId)
    );
    this.persist();
    return this.snapshot.workflows.length < before;
  }

  exportSnapshotJson(): string {
    return JSON.stringify(this.snapshot, null, 2);
  }
}
