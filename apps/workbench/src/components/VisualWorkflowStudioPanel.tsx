import { useMemo, useRef, useState } from "react";
import {
  Button,
  CodeBlock,
  StatusIndicator,
  type ExperienceMode,
  type OperationalStatus,
} from "@agenticvaradhi/ui";
import {
  NODE_CATEGORY_LABELS,
  NODE_REGISTRY,
  ProjectWorkspaceStore,
  createBlankWorkflowGraph,
  createSixIndependentWorkflows,
  executeSingleWorkflowNode,
  executeWorkflowGraph,
  getCategoryColor,
  getNodeType,
  importWorkflowGraphJson,
  sanitizeWorkflowForExport,
  validateWorkflowGraph,
  type NodeCategory,
  type NodeExecutionRecord,
  type NodeRuntimeStatus,
  type SavedWorkflowRecord,
  type WorkflowExecutionReport,
  type WorkflowGraphModel,
  type WorkflowNodeInstance,
  type WorkspaceProject,
} from "@agenticvaradhi/workflow-studio";
import {
  Copy,
  Download,
  FilePlus2,
  FolderPlus,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

function mapNodeRuntimeToStatus(status?: NodeRuntimeStatus): OperationalStatus {
  if (!status || status === "waiting") return "draft";
  if (status === "running" || status === "retrying") return "running";
  if (status === "completed" || status === "recovered") return "completed";
  if (status === "blocked") return "blocked";
  if (status === "pending_approval") return "pending_approval";
  if (status === "offline_queued") return "queued";
  if (status === "failed") return "failed";
  return "inactive";
}

export function VisualWorkflowStudioPanel({
  graph,
  onChangeGraph,
  experienceMode,
  lastReport,
  onExecutionComplete,
}: {
  graph: WorkflowGraphModel;
  onChangeGraph: (next: WorkflowGraphModel) => void;
  experienceMode: ExperienceMode;
  lastReport: WorkflowExecutionReport | null;
  onExecutionComplete: (report: WorkflowExecutionReport) => void;
}) {
  const storeRef = useRef<ProjectWorkspaceStore | null>(null);
  if (!storeRef.current) storeRef.current = new ProjectWorkspaceStore();

  const [projects, setProjects] = useState<WorkspaceProject[]>(() =>
    storeRef.current!.listProjects()
  );
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () => storeRef.current!.listProjects()[0]?.id ?? "proj-default"
  );
  const [savedWorkflows, setSavedWorkflows] = useState<SavedWorkflowRecord[]>(() =>
    storeRef.current!.listWorkflows()
  );
  const [newProjectName, setNewProjectName] = useState("");
  const [showNewProjectForm, setShowNewProjectForm] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(graph.nodes[0]?.id ?? null);
  const [singleNodeTestResult, setSingleNodeTestResult] = useState<NodeExecutionRecord | null>(null);
  const [singleNodeTestError, setSingleNodeTestError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"technical" | "business" | "table">("technical");
  const [libraryQuery, setLibraryQuery] = useState("");
  const [zoom, setZoom] = useState(1);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [fullScreen, setFullScreen] = useState(false);
  const [showBottomPanel, setShowBottomPanel] = useState(false);
  const [bottomTab, setBottomTab] = useState<"results" | "validation" | "json">("results");
  const [undoStack, setUndoStack] = useState<WorkflowGraphModel[]>([]);
  const [redoStack, setRedoStack] = useState<WorkflowGraphModel[]>([]);
  const [unsaved, setUnsaved] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(graph.name);
  const [banner, setBanner] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [draggingNode, setDraggingNode] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const validation = useMemo(() => validateWorkflowGraph(graph), [graph]);
  const independentSamples = useMemo(() => createSixIndependentWorkflows(), []);
  const recordByNodeId = useMemo(() => {
    const map = new Map<string, NodeExecutionRecord>();
    if (lastReport) {
      for (const r of lastReport.nodeRecords) map.set(r.nodeId, r);
    }
    return map;
  }, [lastReport]);

  function flashBanner(msg: string) {
    setBanner(msg);
    setTimeout(() => setBanner(null), 2800);
  }

  function commitGraph(next: WorkflowGraphModel) {
    setUndoStack((prev) => [...prev.slice(-19), graph]);
    setRedoStack([]);
    setUnsaved(true);
    onChangeGraph(next);
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, graph]);
    onChangeGraph(prev);
  }

  function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, graph]);
    onChangeGraph(next);
  }

  function handleCreateProject() {
    if (!newProjectName.trim()) return;
    const p = storeRef.current!.createProject({ name: newProjectName });
    setProjects(storeRef.current!.listProjects());
    setActiveProjectId(p.id);
    setNewProjectName("");
    setShowNewProjectForm(false);
    flashBanner(`Created project "${p.name}".`);
  }

  function handleBlankWorkflow() {
    const blank = createBlankWorkflowGraph("Untitled Workflow", "General", 25000);
    commitGraph(blank);
    setSelectedNodeId(null);
    setSingleNodeTestResult(null);
  }

  function handleSaveWorkflow() {
    const saved = storeRef.current!.saveWorkflow(activeProjectId, graph);
    setSavedWorkflows(storeRef.current!.listWorkflows());
    setUnsaved(false);
    flashBanner(`Saved "${saved.graph.name}" (v${saved.version}).`);
  }

  function handleAddNode(typeId: string) {
    const def = getNodeType(typeId);
    if (!def) return;
    const id = `n-${Date.now().toString(36).slice(-4)}`;
    const maxX = graph.nodes.length === 0 ? -180 : graph.nodes.reduce((m, n) => Math.max(m, n.x), 40);
    const x = snapToGrid ? Math.round((maxX + 220) / 20) * 20 : maxX + 220;
    const y = 100;
    const defaults: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(def.configSchema)) defaults[k] = v.default;
    const newNode: WorkflowNodeInstance = {
      id,
      typeId: def.id,
      label: def.displayName,
      businessStage: def.businessStage,
      x,
      y,
      config: defaults,
    };
    const nextEdges = [...graph.edges];
    if (selectedNodeId && graph.nodes.some((n) => n.id === selectedNodeId)) {
      nextEdges.push({ id: `e-${Date.now().toString(36).slice(-4)}`, source: selectedNodeId, target: id });
    }
    commitGraph({ ...graph, nodes: [...graph.nodes, newNode], edges: nextEdges });
    setSelectedNodeId(id);
  }

  function handleDuplicateSelected() {
    const node = graph.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    const copy: WorkflowNodeInstance = {
      ...structuredClone(node),
      id: `n-${Date.now().toString(36).slice(-4)}`,
      label: `${node.label} (Copy)`,
      x: node.x + 40,
      y: node.y + 80,
    };
    commitGraph({ ...graph, nodes: [...graph.nodes, copy] });
    setSelectedNodeId(copy.id);
  }

  function handleDeleteSelected() {
    if (!selectedNodeId) return;
    commitGraph({
      ...graph,
      nodes: graph.nodes.filter((n) => n.id !== selectedNodeId),
      edges: graph.edges.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId),
    });
    setSelectedNodeId(null);
    setSingleNodeTestResult(null);
  }

  function handleTestSingleNode() {
    const node = graph.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    setSingleNodeTestError(null);
    try {
      const res = executeSingleWorkflowNode(node, {
        workflowId: graph.id,
        spendingLimitInr: graph.spendingLimitInr,
        variables: { objective: graph.description, amountInr: 25000 },
        upstreamOutputs: {},
        simulateRogueSupplier: true,
        approveHumanGate: true,
      });
      setSingleNodeTestResult(res.record);
    } catch (err: unknown) {
      setSingleNodeTestResult(null);
      setSingleNodeTestError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleAutoLayout() {
    const laidOut = graph.nodes.map((n, idx) => ({
      ...n,
      x: 40 + (idx % 4) * 240,
      y: 70 + Math.floor(idx / 4) * 150,
    }));
    commitGraph({ ...graph, nodes: laidOut });
  }

  function handleExportJson() {
    const { sanitized } = sanitizeWorkflowForExport(graph);
    const blob = new Blob([JSON.stringify(sanitized, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sanitized.id}.workflow.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashBanner("Exported secret-safe workflow JSON.");
  }

  function handleImportJson() {
    setImportError(null);
    const res = importWorkflowGraphJson(importText);
    if (!res.ok || !res.graph) {
      setImportError(res.errors.join(" "));
      return;
    }
    commitGraph(res.graph);
    setSelectedNodeId(res.graph.nodes[0]?.id ?? null);
    setShowImportModal(false);
    setImportText("");
    flashBanner(`Imported "${res.graph.name}".`);
  }

  async function handleRunWorkflow() {
    if (!validation.valid) {
      setBottomTab("validation");
      setShowBottomPanel(true);
      return;
    }
    setRunning(true);
    try {
      const report = await executeWorkflowGraph(graph, {
        simulateRogueSupplier: true,
        approveHumanGate: true,
      });
      onExecutionComplete(report);
      setBottomTab("results");
      setShowBottomPanel(true);
    } finally {
      setRunning(false);
    }
  }

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedNodeDef = selectedNode ? getNodeType(selectedNode.typeId) : undefined;
  const selectedExecRecord = selectedNode
    ? singleNodeTestResult?.nodeId === selectedNode.id
      ? singleNodeTestResult
      : recordByNodeId.get(selectedNode.id)
    : undefined;

  const filteredLibrary = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return NODE_REGISTRY.filter((n) =>
      !q
        ? true
        : `${n.displayName} ${n.category} ${n.businessDescription}`.toLowerCase().includes(q)
    );
  }, [libraryQuery]);

  const categories = Object.keys(NODE_CATEGORY_LABELS) as NodeCategory[];
  const projectWorkflows = savedWorkflows.filter((w) => w.projectId === activeProjectId);
  const nodePositions = new Map(graph.nodes.map((n) => [n.id, n]));

  const businessStages = useMemo(() => {
    const map = new Map<string, WorkflowNodeInstance[]>();
    for (const n of graph.nodes) {
      const list = map.get(n.businessStage) ?? [];
      list.push(n);
      map.set(n.businessStage, list);
    }
    return Array.from(map.entries());
  }, [graph.nodes]);

  return (
    <div className={fullScreen ? "fixed inset-0 z-50 flex flex-col bg-[#F8FAFC] p-4" : "space-y-4"}>
      {/* Unified Single-Row Studio Header Bar (eliminates triple-stacked bars) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <h1 className="sr-only">Visual Workflow Studio</h1>
          <select
            id="project-select"
            aria-label="Project"
            value={activeProjectId}
            onChange={(e) => setActiveProjectId(e.target.value)}
            className="h-8 max-w-[160px] shrink-0 truncate rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[12px] font-medium text-[#475569]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="shrink-0 text-[#CBD5E1]" aria-hidden="true">/</span>
          {editingTitle ? (
            <input
              id="workflow-name-input"
              aria-label="Workflow name"
              type="text"
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                const next = titleDraft.trim() || graph.name;
                if (next !== graph.name) commitGraph({ ...graph, name: next });
                setEditingTitle(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const next = titleDraft.trim() || graph.name;
                  if (next !== graph.name) commitGraph({ ...graph, name: next });
                  setEditingTitle(false);
                } else if (e.key === "Escape") {
                  setTitleDraft(graph.name);
                  setEditingTitle(false);
                }
              }}
              className="h-8 min-w-[12rem] max-w-full flex-1 rounded-md border border-[#2563EB] bg-white px-2 text-[14px] font-semibold text-[#0F172A] focus:outline-none sm:max-w-[26rem]"
            />
          ) : (
            <button
              id="workflow-name-input"
              type="button"
              title={graph.name}
              aria-label={`Workflow name: ${graph.name}. Click to rename.`}
              onClick={() => {
                setTitleDraft(graph.name);
                setEditingTitle(true);
              }}
              className="group inline-flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-md border border-transparent px-1.5 text-left text-[14px] font-semibold text-[#0F172A] hover:border-[#E2E8F0] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] sm:max-w-[22rem] lg:max-w-[26rem]"
            >
              <span className="truncate">{graph.name}</span>
            </button>
          )}
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium ${
              validation.valid ? "text-[#15803D]" : "text-[#B91C1C]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                validation.valid ? "bg-[#15803D]" : "bg-[#B91C1C]"
              }`}
            />
            {validation.valid ? (unsaved ? "Unsaved" : "Valid") : `${validation.issues.length} issue(s)`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
            {(["technical", "business", "table"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded px-2.5 py-1 text-[12px] font-medium ${
                  viewMode === m ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {m === "technical" ? "Canvas" : m === "business" ? "Stages" : "Table"}
              </button>
            ))}
          </div>

          <select
            aria-label="Load saved or starter workflow"
            value=""
            onChange={(e) => {
              const val = e.target.value;
              if (!val) return;
              const saved = projectWorkflows.find((w) => w.id === val);
              if (saved) {
                onChangeGraph(saved.graph);
                setSelectedNodeId(saved.graph.nodes[0]?.id ?? null);
                setUnsaved(false);
                return;
              }
              const ind = independentSamples.find((w) => w.id === val);
              if (ind) {
                commitGraph(structuredClone(ind));
                setSelectedNodeId(ind.nodes[0]?.id ?? null);
              }
            }}
            className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-[12px] text-[#475569]"
          >
            <option value="">Load workflow...</option>
            {projectWorkflows.length > 0 && (
              <optgroup label="Saved in Project">
                {projectWorkflows.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.graph.name} (v{w.version})
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Independent Starters">
              {independentSamples.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </optgroup>
          </select>

          <Button size="sm" variant="ghost" onClick={() => setShowNewProjectForm((v) => !v)} title="New project" aria-label="New project">
            <FolderPlus className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={handleBlankWorkflow} title="Blank canvas" aria-label="Create blank workflow">
            <FilePlus2 className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setShowImportModal(true)} title="Import JSON" aria-label="Import workflow JSON">
            <Upload className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={handleExportJson} title="Export JSON" aria-label="Export workflow JSON">
            <Download className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="secondary" onClick={handleSaveWorkflow}>
            <Save className="h-3.5 w-3.5" /> Save
          </Button>
          <Button size="sm" variant="primary" disabled={running} onClick={handleRunWorkflow}>
            <Play className="h-3.5 w-3.5" /> {running ? "Running..." : "Run"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setFullScreen((v) => !v)} title="Toggle fullscreen" aria-label={fullScreen ? "Exit fullscreen" : "Enter fullscreen"}>
            {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      {showNewProjectForm && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs">
          <input
            type="text"
            aria-label="New project name"
            placeholder="Enter new project name..."
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            className="w-64 rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
          />
          <Button size="sm" variant="primary" onClick={handleCreateProject}>
            Create project
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setShowNewProjectForm(false)}>
            Cancel
          </Button>
        </div>
      )}

      {banner && (
        <div role="status" className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2 text-xs text-[#15803D]">
          {banner}
        </div>
      )}

      {/* Clean 3-Pane n8n-Style Workspace */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Palette (3 cols) */}
        <aside className="rounded-lg border border-[#E2E8F0] bg-white p-3 lg:col-span-3">
          <input
            type="search"
            aria-label="Search nodes"
            placeholder="Search 43 nodes..."
            value={libraryQuery}
            onChange={(e) => setLibraryQuery(e.target.value)}
            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[12px] text-[#0F172A] placeholder:text-[#94A3B8]"
          />
          <div className="mt-3 max-h-[520px] space-y-4 overflow-y-auto pr-1">
            {categories.map((cat) => {
              const items = filteredLibrary.filter((n) => n.category === cat);
              if (items.length === 0) return null;
              return (
                <div key={cat}>
                  <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    {NODE_CATEGORY_LABELS[cat].label}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {items.map((nodeDef) => (
                      <li
                        key={nodeDef.id}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-[#F8FAFC]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: getCategoryColor(nodeDef.category) }}
                          />
                          <span className="truncate text-[12px] font-medium text-[#0F172A]">
                            {nodeDef.displayName}
                          </span>
                          {nodeDef.executionStatus === "planned" && (
                            <span className="text-[10px] italic text-[#94A3B8]">Planned</span>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={`Add ${nodeDef.displayName}`}
                          onClick={() => handleAddNode(nodeDef.id)}
                          className="rounded p-1 text-[#64748B] hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Spacious Center Canvas (6 cols) */}
        <section
          aria-label="Workflow canvas"
          className="relative overflow-hidden rounded-lg border border-[#E2E8F0] bg-white lg:col-span-6"
        >
          {graph.nodes.length === 0 ? (
            <div className="flex h-[560px] flex-col items-center justify-center bg-[#F8FAFC] p-6 text-center">
              <p className="text-[15px] font-semibold text-[#0F172A]">Blank canvas</p>
              <p className="mt-1 max-w-xs text-[13px] text-[#64748B]">
                Add a trigger from the left palette to begin building your workflow.
              </p>
            </div>
          ) : viewMode === "technical" ? (
            <div className="relative h-[560px] w-full">
              <div
                className="h-full w-full overflow-auto bg-[#F8FAFC] select-none"
                style={{
                  backgroundImage: "radial-gradient(#CBD5E1 1px, transparent 1px)",
                  backgroundSize: "20px 20px",
                }}
                onPointerMove={(e) => {
                  if (!draggingNode) return;
                  const dx = (e.clientX - draggingNode.startClientX) / zoom;
                  const dy = (e.clientY - draggingNode.startClientY) / zoom;
                  let nx = Math.max(16, draggingNode.origX + dx);
                  let ny = Math.max(16, draggingNode.origY + dy);
                  if (snapToGrid) {
                    nx = Math.round(nx / 20) * 20;
                    ny = Math.round(ny / 20) * 20;
                  }
                  onChangeGraph({
                    ...graph,
                    nodes: graph.nodes.map((n) =>
                      n.id === draggingNode.id ? { ...n, x: nx, y: ny } : n
                    ),
                  });
                  setUnsaved(true);
                }}
                onPointerUp={() => setDraggingNode(null)}
              >
                <div
                  className="relative"
                  style={{
                    width: 1520,
                    height: 460,
                    transform: `scale(${zoom})`,
                    transformOrigin: "top left",
                  }}
                >
                  <svg className="pointer-events-none absolute inset-0 h-full w-full">
                    {graph.edges.map((edge) => {
                      const src = nodePositions.get(edge.source);
                      const dst = nodePositions.get(edge.target);
                      if (!src || !dst) return null;
                      const x1 = src.x + 196;
                      const y1 = src.y + 34;
                      const x2 = dst.x;
                      const y2 = dst.y + 34;
                      const mx = (x1 + x2) / 2;
                      return (
                        <g key={edge.id}>
                          <path
                            d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                            fill="none"
                            stroke="#94A3B8"
                            strokeWidth={1.75}
                          />
                          <circle cx={x2} cy={y2} r={3.5} fill="#2563EB" />
                        </g>
                      );
                    })}
                  </svg>

                  {graph.nodes.map((node) => {
                    const def = getNodeType(node.typeId);
                    const rec = recordByNodeId.get(node.id);
                    const isSel = node.id === selectedNodeId;
                    const accent = def ? getCategoryColor(def.category) : "#475569";
                    return (
                      <div
                        key={node.id}
                        role="button"
                        tabIndex={0}
                        onPointerDown={(e) => {
                          setSelectedNodeId(node.id);
                          setDraggingNode({
                            id: node.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: node.x,
                            origY: node.y,
                          });
                        }}
                        onClick={() => {
                          if (connectSourceId && connectSourceId !== node.id) {
                            commitGraph({
                              ...graph,
                              edges: [
                                ...graph.edges,
                                {
                                  id: `e-${Date.now().toString(36).slice(-4)}`,
                                  source: connectSourceId,
                                  target: node.id,
                                },
                              ],
                            });
                            setConnectSourceId(null);
                          } else {
                            setSelectedNodeId(node.id);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") setSelectedNodeId(node.id);
                        }}
                        style={{
                          left: node.x,
                          top: node.y,
                          width: 196,
                        }}
                        className={`absolute cursor-grab rounded-lg border bg-white px-3 py-2.5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] active:cursor-grabbing ${
                          isSel ? "border-[#2563EB] ring-2 ring-[#2563EB]/20" : "border-[#E2E8F0] hover:border-[#CBD5E1]"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: accent }}
                          />
                          <span className="truncate text-[13px] font-semibold text-[#0F172A]">
                            {node.label}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
                          <span className="truncate font-mono">{node.typeId}</span>
                          {rec && (
                            <span
                              className={`shrink-0 font-medium ${
                                rec.status === "blocked" ? "text-[#B45309]" : "text-[#15803D]"
                              }`}
                            >
                              {rec.durationMs}ms
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Floating Minimal Canvas Controls */}
              <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white/95 px-2 py-1 shadow-sm backdrop-blur">
                <button type="button" onClick={handleUndo} disabled={undoStack.length === 0} title="Undo" className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-40">
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo" className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-40">
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
                <span className="mx-1 h-3.5 w-px bg-[#E2E8F0]" />
                <button type="button" onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(1))))} title="Zoom out" className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9]">
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-9 text-center font-mono text-[11px] text-[#64748B]">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(1))))} title="Zoom in" className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9]">
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => setZoom(1)} title="Fit view" className="rounded p-1 text-[#475569] hover:bg-[#F1F5F9]">
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <span className="mx-1 h-3.5 w-px bg-[#E2E8F0]" />
                <button type="button" onClick={handleAutoLayout} className="rounded px-2 py-0.5 text-[11px] font-medium text-[#475569] hover:bg-[#F1F5F9]">
                  Auto-layout
                </button>
                <label className="ml-1 inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                  <input type="checkbox" checked={snapToGrid} onChange={(e) => setSnapToGrid(e.target.checked)} />
                  Snap
                </label>
              </div>
            </div>
          ) : viewMode === "business" ? (
            <div className="h-[560px] space-y-3 overflow-y-auto p-5">
              {businessStages.map(([stage, stageNodes], idx) => (
                <div key={stage} className="border-b border-[#F1F5F9] pb-3 last:border-none">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Stage {idx + 1} · {stage}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {stageNodes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => setSelectedNodeId(n.id)}
                        className={`rounded-md border px-3 py-1.5 text-[13px] font-medium ${
                          n.id === selectedNodeId
                            ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                            : "border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#CBD5E1]"
                        }`}
                      >
                        {n.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-[560px] overflow-auto p-4">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-3">Step</th>
                    <th className="py-2 pr-3">Stage</th>
                    <th className="py-2 pr-3">Node ID</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {graph.nodes.map((n) => (
                    <tr key={n.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pr-3 font-medium text-[#0F172A]">{n.label}</td>
                      <td className="py-2.5 pr-3 text-[#475569]">{n.businessStage}</td>
                      <td className="py-2.5 pr-3 font-mono text-[12px] text-[#64748B]">{n.typeId}</td>
                      <td className="py-2.5">
                        <StatusIndicator status={mapNodeRuntimeToStatus(recordByNodeId.get(n.id)?.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Clean Right Inspector (3 cols) */}
        <aside className="rounded-lg border border-[#E2E8F0] bg-white p-4 lg:col-span-3">
          <h2 className="text-[13px] font-semibold text-[#0F172A]">Inspector</h2>
          {!selectedNode || !selectedNodeDef ? (
            <p className="mt-3 text-[12px] text-[#64748B]">
              Select a step on the canvas to edit its configuration or run an isolated test.
            </p>
          ) : (
            <div className="mt-4 space-y-4 text-[12px]">
              <div>
                <label htmlFor="node-label-input" className="block font-medium text-[#475569]">
                  Label
                </label>
                <input
                  id="node-label-input"
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) =>
                    commitGraph({
                      ...graph,
                      nodes: graph.nodes.map((n) =>
                        n.id === selectedNode.id ? { ...n, label: e.target.value } : n
                      ),
                    })
                  }
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-[13px] text-[#0F172A]"
                />
              </div>

              <p className="text-[12px] leading-relaxed text-[#64748B]">
                {experienceMode === "developer"
                  ? selectedNodeDef.technicalDescription
                  : selectedNodeDef.businessDescription}
              </p>

              {Object.entries(selectedNodeDef.configSchema).map(([key, meta]) => (
                <div key={key}>
                  <label className="block font-medium text-[#475569]">{meta.label}</label>
                  {meta.type === "boolean" ? (
                    <input
                      type="checkbox"
                      checked={Boolean(selectedNode.config[key])}
                      onChange={(e) =>
                        commitGraph({
                          ...graph,
                          nodes: graph.nodes.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, config: { ...n.config, [key]: e.target.checked } }
                              : n
                          ),
                        })
                      }
                      className="mt-1.5"
                    />
                  ) : (
                    <input
                      type={meta.type === "number" ? "number" : "text"}
                      value={String(selectedNode.config[key] ?? meta.default)}
                      onChange={(e) =>
                        commitGraph({
                          ...graph,
                          nodes: graph.nodes.map((n) =>
                            n.id === selectedNode.id
                              ? {
                                  ...n,
                                  config: {
                                    ...n.config,
                                    [key]: meta.type === "number" ? Number(e.target.value) : e.target.value,
                                  },
                                }
                              : n
                          ),
                        })
                      }
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0F172A]"
                    />
                  )}
                </div>
              ))}

              <Button size="sm" variant="secondary" className="w-full" onClick={handleTestSingleNode}>
                <Play className="h-3 w-3" /> Test step
              </Button>

              {singleNodeTestError && (
                <p role="alert" className="rounded-md bg-[#FEF2F2] p-2.5 text-[12px] text-[#B91C1C]">
                  {singleNodeTestError}
                </p>
              )}

              {selectedExecRecord && (
                <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-2.5 text-[12px]">
                  <p className="font-semibold text-[#15803D]">
                    {selectedExecRecord.status} · {selectedExecRecord.durationMs} ms
                  </p>
                  <p className="mt-1 text-[#0F172A]">{selectedExecRecord.businessExplanation}</p>
                </div>
              )}

              <div className="flex items-center gap-1.5 border-t border-[#F1F5F9] pt-3">
                <Button size="sm" variant="ghost" onClick={() => setConnectSourceId(selectedNode.id)}>
                  Connect
                </Button>
                <Button size="sm" variant="ghost" onClick={handleDuplicateSelected}>
                  <Copy className="h-3 w-3" />
                </Button>
                <Button size="sm" variant="ghost" onClick={handleDeleteSelected} title="Delete step">
                  <Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" />
                </Button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Slim Collapsible Execution / Validation / JSON Drawer */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {(["results", "validation", "json"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setBottomTab(tab);
                  setShowBottomPanel(true);
                }}
                className={`rounded px-2.5 py-1 text-[12px] font-medium ${
                  bottomTab === tab && showBottomPanel
                    ? "bg-[#EFF6FF] text-[#1D4ED8]"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {tab === "results"
                  ? "Execution"
                  : tab === "validation"
                    ? `Validation (${validation.issues.length})`
                    : "JSON"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowBottomPanel((v) => !v)}
            className="text-[12px] font-medium text-[#64748B] hover:text-[#0F172A]"
          >
            {showBottomPanel ? "Hide" : "Expand"}
          </button>
        </div>

        {showBottomPanel && (
          <div className="mt-3 border-t border-[#F1F5F9] pt-3">
            {bottomTab === "results" &&
              (lastReport ? (
                <div className="divide-y divide-[#F1F5F9] text-[12px]">
                  {lastReport.nodeRecords.map((rec) => (
                    <div key={rec.nodeId} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-[#0F172A]">
                        <strong>{rec.label}</strong> — {rec.businessExplanation}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                        {rec.status} · {rec.durationMs}ms
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-[#64748B]">Run the workflow to inspect step-by-step execution.</p>
              ))}

            {bottomTab === "validation" &&
              (validation.issues.length === 0 ? (
                <p className="text-[12px] text-[#15803D]">All checks passed — zero cycles and all steps executable.</p>
              ) : (
                <ul className="space-y-1.5 text-[12px]">
                  {validation.issues.map((iss, idx) => (
                    <li key={idx} className="text-[#B91C1C]">
                      <strong>[{iss.code}]</strong> {iss.businessMessage}
                    </li>
                  ))}
                </ul>
              ))}

            {bottomTab === "json" && (
              <CodeBlock
                label="Canonical Workflow JSON"
                code={JSON.stringify(sanitizeWorkflowForExport(graph).sanitized, null, 2)}
              />
            )}
          </div>
        )}
      </div>

      {/* Import JSON Modal */}
      {showImportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import workflow JSON"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
            <h3 className="text-[15px] font-semibold text-[#0F172A]">Import workflow JSON</h3>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Validates schema, cycles, planned nodes, SSRF endpoints, and blocks embedded secrets.
            </p>
            <textarea
              aria-label="Workflow JSON payload"
              rows={7}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              className="mt-3 w-full rounded-md border border-[#CBD5E1] p-2.5 font-mono text-[12px]"
            />
            {importError && (
              <p role="alert" className="mt-2 rounded bg-[#FEF2F2] px-2.5 py-1.5 text-[12px] text-[#B91C1C]">
                {importError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setShowImportModal(false)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" onClick={handleImportJson}>
                Validate &amp; import
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
