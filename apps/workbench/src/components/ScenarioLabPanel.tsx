import { useMemo, useRef, useState } from "react";
import {
  Play,
  SkipForward,
  RotateCcw,
  Download,
  GitCompare,
  Layers,
  Save,
  Copy,
  LayoutGrid,
  List,
  Briefcase,
  Headphones,
  FileText,
  Radio,
  Users,
  ShieldCheck,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  CategoryBadge,
  ComparisonPanel,
  EmptyState,
  FeatureIcon,
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusIndicator,
  type ExperienceMode,
  type FeatureAccentKey,
} from "@agenticvaradhi/ui";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  IsolatedScenarioStorage,
  SIX_BUSINESS_DEMONSTRATIONS,
  SimulationEngine,
  createDomainWorkflowGraph,
  exportSimulationBatchCsv,
  type BaselineCandidateComparison,
  type BatchSimulationSummary,
  type ScenarioCategory,
  type SimulationDomain,
  type SimulationRunResult,
  type SimulationScenario,
} from "@agenticvaradhi/simulation";
import {
  ProjectWorkspaceStore,
  type WorkflowGraphModel,
} from "@agenticvaradhi/workflow-studio";

const CATEGORY_LABELS: Record<ScenarioCategory | "all", string> = {
  all: "All (32)",
  "normal-business": "Normal Business",
  "service-reliability": "Service Reliability",
  "governance-authorization": "Governance & Authz",
  "data-context-quality": "Data & Context",
  "multi-agent-coordination": "Multi-Agent",
  "offline-recovery": "Offline & Recovery",
  "defensive-safety": "Defensive Safety",
};

const CATEGORY_ACCENTS: Record<ScenarioCategory, FeatureAccentKey> = {
  "normal-business": "workflows",
  "service-reliability": "simulation",
  "governance-authorization": "governance",
  "data-context-quality": "knowledge",
  "multi-agent-coordination": "aiAssistants",
  "offline-recovery": "integrations",
  "defensive-safety": "approvals",
};

const DOMAIN_ICONS: Record<SimulationDomain, typeof Briefcase> = {
  procurement: Briefcase,
  "customer-support": Headphones,
  "document-classification": FileText,
  "infrastructure-inspection": Radio,
  "multi-agent-coordination": Users,
  "governance-approval": ShieldCheck,
};

export function ScenarioLabPanel({
  graph,
  experienceMode,
  importedScenario,
  onClearImportedScenario,
}: {
  graph: WorkflowGraphModel;
  experienceMode: ExperienceMode;
  importedScenario?: SimulationScenario | null;
  onClearImportedScenario?: () => void;
}) {
  const engineRef = useRef<SimulationEngine | null>(null);
  const storageRef = useRef<IsolatedScenarioStorage | null>(null);
  const wsStoreRef = useRef<ProjectWorkspaceStore | null>(null);
  if (!engineRef.current) engineRef.current = new SimulationEngine();
  if (!storageRef.current) storageRef.current = new IsolatedScenarioStorage();
  if (!wsStoreRef.current) wsStoreRef.current = new ProjectWorkspaceStore();
  const engine = engineRef.current;
  const storage = storageRef.current;
  const savedUserWorkflows = wsStoreRef.current.listWorkflows();

  const [tab, setTab] = useState<"catalogue" | "whatif" | "playback" | "compare" | "history">(
    experienceMode === "business" ? "whatif" : "catalogue"
  );
  const [catLayout, setCatLayout] = useState<"table" | "grid">("table");
  const [playbackView, setPlaybackView] = useState<"graph" | "timeline">("graph");
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<ScenarioCategory | "all">("all");
  const [activeScenario, setActiveScenario] = useState<SimulationScenario>(
    () => importedScenario ?? structuredClone(SIX_BUSINESS_DEMONSTRATIONS[0] ?? BUILTIN_SCENARIO_CATALOGUE[0])
  );
  const [workflowBindingMode, setWorkflowBindingMode] = useState<string>("domain-matched");
  const [candidatePreset, setCandidatePreset] = useState<
    "control" | "faster-latency" | "budget-regression" | "declined-approval"
  >("faster-latency");
  const [batchRuns, setBatchRuns] = useState<number>(20);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<SimulationRunResult | null>(null);
  const [lastBatch, setLastBatch] = useState<BatchSimulationSummary | null>(null);
  const [comparison, setComparison] = useState<BaselineCandidateComparison | null>(null);
  const [playbackIdx, setPlaybackIdx] = useState<number>(0);
  const [history, setHistory] = useState<SimulationRunResult[]>(() => storage.listHistory());
  const [savedScenarios, setSavedScenarios] = useState<SimulationScenario[]>(() =>
    storage.listSavedScenarios()
  );
  const [notice, setNotice] = useState<string | null>(
    importedScenario
      ? `Loaded sanitized scenario draft "${importedScenario.name}" from execution trace ${importedScenario.sourceTraceId ?? ""}.`
      : null
  );

  const prevImportedId = useRef<string | undefined>(importedScenario?.scenarioId);
  if (importedScenario && importedScenario.scenarioId !== prevImportedId.current) {
    prevImportedId.current = importedScenario.scenarioId;
    setActiveScenario(structuredClone(importedScenario));
    setWorkflowBindingMode("domain-matched");
    setTab("whatif");
    setNotice(
      `Created sanitized regression scenario "${importedScenario.name}" from trace ${importedScenario.sourceTraceId ?? ""}.`
    );
    onClearImportedScenario?.();
  }

  const allScenarios = useMemo(
    () => [...savedScenarios, ...BUILTIN_SCENARIO_CATALOGUE],
    [savedScenarios]
  );

  const filteredScenarios = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allScenarios.filter((s) => {
      if (catFilter !== "all" && s.category !== catFilter) return false;
      if (!q) return true;
      return `${s.name} ${s.description} ${s.scenarioId} ${s.category} ${s.domain}`
        .toLowerCase()
        .includes(q);
    });
  }, [allScenarios, catFilter, query]);

  function resolveTargetGraph(sc: SimulationScenario): {
    targetGraph: WorkflowGraphModel;
    allowCustom: boolean;
  } {
    if (workflowBindingMode === "domain-matched") {
      return {
        targetGraph: createDomainWorkflowGraph(sc.domain, {
          prompt: sc.syntheticPrompt,
          budgetLimitInr: sc.environment.budgetLimitInr,
        }),
        allowCustom: false,
      };
    }
    if (workflowBindingMode === "active-studio-graph") {
      return { targetGraph: graph, allowCustom: false };
    }
    const found = savedUserWorkflows.find((w) => w.id === workflowBindingMode);
    if (found) return { targetGraph: found.graph, allowCustom: true };
    return {
      targetGraph: createDomainWorkflowGraph(sc.domain, {
        prompt: sc.syntheticPrompt,
        budgetLimitInr: sc.environment.budgetLimitInr,
      }),
      allowCustom: false,
    };
  }

  const activeBoundPreview = resolveTargetGraph(activeScenario).targetGraph;

  async function handleRunSingle(scenarioToRun = activeScenario) {
    setRunning(true);
    setNotice(null);
    try {
      const { targetGraph, allowCustom } = resolveTargetGraph(scenarioToRun);
      const res = await engine.runScenario(scenarioToRun, targetGraph, {
        allowCustomWorkflow: allowCustom,
      });
      setLastRun(res);
      setPlaybackIdx(Math.max(0, res.playbackSteps.length - 1));
      storage.recordHistory(res);
      setHistory(storage.listHistory());
      setTab("playback");
      setNotice(
        `Simulation complete (${res.evaluation.verdict}) on "${res.workflowName}" · ${res.simulatedElapsedMs}ms simulated · 0 live external calls.`
      );
    } finally {
      setRunning(false);
    }
  }

  async function handleRunBatch() {
    setRunning(true);
    setNotice(null);
    try {
      const { targetGraph, allowCustom } = resolveTargetGraph(activeScenario);
      const batch = await engine.runBatch(activeScenario, targetGraph, {
        runs: batchRuns,
        baseSeed: activeScenario.seed,
        allowCustomWorkflow: allowCustom,
      });
      setLastBatch(batch);
      if (batch.runs[0]) {
        setLastRun(batch.runs[0]);
        storage.recordHistory(batch.runs[0]);
        setHistory(storage.listHistory());
      }
      setNotice(
        `Batch complete: ${batch.completedRuns} seeded runs (${batch.passRatePct}% pass/blocked-ok, 95% CI [${batch.wilson95CiPct[0]}%, ${batch.wilson95CiPct[1]}%]).`
      );
    } finally {
      setRunning(false);
    }
  }

  async function handleCompareVersions() {
    setRunning(true);
    setNotice(null);
    try {
      const { targetGraph } = resolveTargetGraph(activeScenario);
      const seeds = Array.from({ length: 20 }, (_, i) => activeScenario.seed + i);
      let candOverride: Partial<SimulationScenario["environment"]> | undefined;
      let candLabel = `${targetGraph.name} (Control v1.0)`;

      if (candidatePreset === "faster-latency") {
        candOverride = {
          responseDelayMs: Math.max(10, Math.round(activeScenario.environment.responseDelayMs * 0.5)),
        };
        candLabel = `${targetGraph.name} (Optimized Latency v1.1)`;
      } else if (candidatePreset === "budget-regression") {
        candOverride = { budgetLimitInr: 1000 };
        candLabel = `${targetGraph.name} (Tight ₹1,000 Cap v1.1)`;
      } else if (candidatePreset === "declined-approval") {
        candOverride = { approveHumanGate: false };
        candLabel = `${targetGraph.name} (Approval Declined v1.1)`;
      }

      const cmp = await engine.compareBaselineVsCandidate({
        scenario: activeScenario,
        baselineGraph: targetGraph,
        candidateGraph: structuredClone(targetGraph),
        candidateScenarioOverride: candOverride,
        baselineVersionLabel: `${targetGraph.name} (Baseline v1.0)`,
        candidateVersionLabel: candLabel,
        pairedSeeds: seeds,
      });
      setComparison(cmp);
      setTab("compare");
      setNotice(
        `Paired-seed comparison across 20 seeds complete (${cmp.verdict}). Auto-promotion disabled.`
      );
    } finally {
      setRunning(false);
    }
  }

  function handleSaveScenario(duplicate = false) {
    const copy: SimulationScenario = {
      ...structuredClone(activeScenario),
      scenarioId: duplicate
        ? `${activeScenario.scenarioId}-copy-${Date.now().toString(36).slice(-4)}`
        : activeScenario.scenarioId,
      name: duplicate ? `${activeScenario.name} (Copy)` : activeScenario.name,
      updatedAt: new Date().toISOString(),
    };
    storage.saveScenario(copy);
    setSavedScenarios(storage.listSavedScenarios());
    setActiveScenario(copy);
    setNotice(`Saved isolated scenario "${copy.name}" locally.`);
  }

  function handleExportCsv() {
    if (!lastBatch) return;
    const csv = exportSimulationBatchCsv(lastBatch);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${lastBatch.scenarioId}-batch.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const isBusiness = experienceMode === "business";
  const selectedStep = lastRun?.playbackSteps[playbackIdx] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isBusiness ? "Test a Workflow Safely" : "Agent Simulation & Scenario Lab"}
        description={
          isBusiness
            ? "Preview how your workflow handles delays, spending limits, offline outages, and suspicious requests before going live — zero real actions or costs."
            : "Test domain-bound or custom saved workflows under deterministic seeds, virtual time, fault injection, and paired-seed comparison inside a fail-closed sandbox."
        }
        status={<StatusIndicator status="simulated" label="Isolated Sandbox · 0 Live Calls" />}
        actions={
          <Button variant="primary" size="sm" disabled={running} onClick={() => handleRunSingle()}>
            <Play className="h-3.5 w-3.5" />
            {running ? "Simulating..." : "Run Simulation"}
          </Button>
        }
      />

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-[12px] text-[#1D4ED8]"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Compact 2-column KPIs on mobile, 4-column on desktop */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Scenarios"
          value={allScenarios.length}
          sublabel="6 domains · 32 built-in"
        />
        <MetricCard
          label="Last Verdict"
          value={lastRun ? lastRun.evaluation.verdict : "Ready"}
          sublabel={
            lastRun
              ? `${lastRun.simulatedElapsedMs}ms sim (${lastRun.actualWallClockMs}ms real)`
              : activeBoundPreview.name
          }
        />
        <MetricCard
          label="Live Calls"
          value={0}
          sublabel="Fail-closed isolation"
        />
        <MetricCard
          label="Batch Pass Rate"
          value={lastBatch ? `${lastBatch.passRatePct}%` : "—"}
          sublabel={
            lastBatch
              ? `95% CI [${lastBatch.wilson95CiPct[0]}%, ${lastBatch.wilson95CiPct[1]}%]`
              : "Run batch in What-If"
          }
        />
      </div>

      {/* Navigation Tabs */}
      <div className="inline-flex flex-wrap rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5">
        {(
          [
            ["catalogue", `Catalogue (${allScenarios.length})`],
            ["whatif", isBusiness ? "Configure Test" : "What-If Builder"],
            ["playback", "Execution & Agents"],
            ["compare", "Compare Versions"],
            ["history", `History (${history.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded px-3 py-1.5 text-[12px] font-medium transition-colors ${
              tab === id
                ? "bg-white text-[#0F172A] shadow-xs"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "catalogue" && (
        <Card ariaLabel="Simulation scenario catalogue">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionHeader
              title="Scenario Catalogue & 6 Domain Workflows"
              subtitle="Each scenario automatically binds to its matching domain workflow and evaluates domain-specific assertions."
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                aria-label="Search simulation scenarios"
                placeholder="Search scenarios..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-8 w-48 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
              <select
                aria-label="Filter scenario category"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as ScenarioCategory | "all")}
                className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0F172A]"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5">
                <button
                  type="button"
                  aria-label="Table view"
                  onClick={() => setCatLayout("table")}
                  className={`rounded p-1.5 ${catLayout === "table" ? "bg-[#EFF6FF] text-[#2563EB]" : "text-[#64748B]"}`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Grid view"
                  onClick={() => setCatLayout("grid")}
                  className={`rounded p-1.5 ${catLayout === "grid" ? "bg-[#EFF6FF] text-[#2563EB]" : "text-[#64748B]"}`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {catLayout === "grid" ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredScenarios.map((sc) => (
                <div
                  key={sc.scenarioId}
                  className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <FeatureIcon
                        accent={CATEGORY_ACCENTS[sc.category]}
                        icon={DOMAIN_ICONS[sc.domain]}
                        size="sm"
                      />
                      <CategoryBadge
                        accent={CATEGORY_ACCENTS[sc.category]}
                        label={CATEGORY_LABELS[sc.category]}
                      />
                    </div>
                    <h3 className="mt-2.5 text-[14px] font-semibold text-[#0F172A]">{sc.name}</h3>
                    <p className="mt-1 text-[12px] text-[#64748B]">{sc.description}</p>
                    <p className="mt-2 text-[11px] font-medium text-[#475569]">
                      Expected: {sc.expectedOutcome.description}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-[#F1F5F9] pt-2.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActiveScenario(structuredClone(sc));
                        setWorkflowBindingMode("domain-matched");
                        setTab("whatif");
                      }}
                    >
                      Configure
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={running}
                      onClick={() => {
                        setActiveScenario(structuredClone(sc));
                        setWorkflowBindingMode("domain-matched");
                        void handleRunSingle(sc);
                      }}
                    >
                      Run
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Scenario</th>
                    <th className="py-2 pr-4 font-medium">Domain &amp; Category</th>
                    <th className="py-2 pr-4 font-medium">Expected Outcome</th>
                    <th className="py-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredScenarios.map((sc) => (
                    <tr key={sc.scenarioId} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pr-4">
                        <div className="flex items-start gap-2.5">
                          <FeatureIcon
                            accent={CATEGORY_ACCENTS[sc.category]}
                            icon={DOMAIN_ICONS[sc.domain]}
                            size="sm"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-[#0F172A]">{sc.name}</span>
                              {sc.isBusinessDemo && (
                                <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                                  Demo
                                </span>
                              )}
                            </div>
                            <p className="text-[12px] text-[#64748B]">{sc.description}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <CategoryBadge
                          accent={CATEGORY_ACCENTS[sc.category]}
                          label={CATEGORY_LABELS[sc.category]}
                        />
                        <p className="mt-1 font-mono text-[11px] text-[#64748B]">{sc.workflowId}</p>
                      </td>
                      <td className="py-2.5 pr-4 text-[12px] text-[#475569]">
                        {sc.expectedOutcome.description}
                      </td>
                      <td className="py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setActiveScenario(structuredClone(sc));
                              setWorkflowBindingMode("domain-matched");
                              setTab("whatif");
                            }}
                          >
                            Configure
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={running}
                            onClick={() => {
                              setActiveScenario(structuredClone(sc));
                              setWorkflowBindingMode("domain-matched");
                              void handleRunSingle(sc);
                            }}
                          >
                            Run
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === "whatif" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Card ariaLabel="Domain-aware what-if scenario builder">
              <SectionHeader
                title={`${activeScenario.name}`}
                subtitle={`Bound workflow: ${activeBoundPreview.name} (${activeBoundPreview.id}) · Domain: ${activeScenario.domain}`}
                action={
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => handleSaveScenario(false)}>
                      <Save className="h-3.5 w-3.5" /> Save
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleSaveScenario(true)}>
                      <Copy className="h-3.5 w-3.5" /> Duplicate
                    </Button>
                  </div>
                }
              />

              <div className="mt-4 grid max-w-3xl gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                  <span>Workflow to Test</span>
                  <select
                    aria-label="Workflow to test"
                    value={workflowBindingMode}
                    onChange={(e) => setWorkflowBindingMode(e.target.value)}
                    className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A]"
                  >
                    <option value="domain-matched">
                      Domain-Matched: {createDomainWorkflowGraph(activeScenario.domain).name}
                    </option>
                    <option value="active-studio-graph">
                      Active Studio Workflow: {graph.name}
                    </option>
                    {savedUserWorkflows.map((w) => (
                      <option key={w.id} value={w.id}>
                        Saved Custom: {w.graph.name} (v{w.version})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                  <span>
                    {activeScenario.domain === "customer-support"
                      ? "CRM Service Availability"
                      : "External Service Availability"}
                  </span>
                  <select
                    value={activeScenario.environment.serviceAvailability}
                    onChange={(e) =>
                      setActiveScenario({
                        ...activeScenario,
                        environment: {
                          ...activeScenario.environment,
                          serviceAvailability: e.target.value as SimulationScenario["environment"]["serviceAvailability"],
                        },
                      })
                    }
                    className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A]"
                  >
                    <option value="online">Online (Healthy)</option>
                    <option value="degraded">Degraded (Intermittent)</option>
                    <option value="timeout">Service Timeout</option>
                    <option value="rate-limited">
                      {isBusiness ? "Provider temporarily limiting requests" : "Rate Limited (HTTP 429)"}
                    </option>
                    <option value="unavailable">Unavailable / Outage</option>
                    <option value="invalid-response">Invalid Response Schema</option>
                  </select>
                </label>

                {/* Domain-specific numeric controls */}
                {activeScenario.domain === "procurement" && (
                  <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                    <span>Spending Limit (INR)</span>
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={activeScenario.environment.budgetLimitInr}
                      onChange={(e) =>
                        setActiveScenario({
                          ...activeScenario,
                          environment: {
                            ...activeScenario.environment,
                            budgetLimitInr: Math.max(0, Number(e.target.value)),
                          },
                        })
                      }
                      className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A]"
                    />
                  </label>
                )}

                {activeScenario.domain === "infrastructure-inspection" && (
                  <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                    <span>Simulated Offline Outage (ms)</span>
                    <input
                      type="number"
                      min={0}
                      max={240000}
                      step={5000}
                      value={activeScenario.environment.offlineDurationMs}
                      onChange={(e) =>
                        setActiveScenario({
                          ...activeScenario,
                          environment: {
                            ...activeScenario.environment,
                            offlineDurationMs: Math.max(0, Number(e.target.value)),
                          },
                        })
                      }
                      className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A]"
                    />
                  </label>
                )}

                {activeScenario.domain === "governance-approval" && (
                  <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                    <span>Simulated Approval Delay (ms)</span>
                    <input
                      type="number"
                      min={0}
                      max={240000}
                      step={10000}
                      value={activeScenario.environment.approvalDelayMs}
                      onChange={(e) =>
                        setActiveScenario({
                          ...activeScenario,
                          environment: {
                            ...activeScenario.environment,
                            approvalDelayMs: Math.max(0, Number(e.target.value)),
                          },
                        })
                      }
                      className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A]"
                    />
                  </label>
                )}

                <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                  <span>Simulated Response Delay: {activeScenario.environment.responseDelayMs}ms</span>
                  <input
                    type="range"
                    min={0}
                    max={5000}
                    step={50}
                    value={activeScenario.environment.responseDelayMs}
                    onChange={(e) =>
                      setActiveScenario({
                        ...activeScenario,
                        environment: {
                          ...activeScenario.environment,
                          responseDelayMs: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-[#2563EB]"
                  />
                </label>
              </div>

              {/* Domain-specific toggles with Business-friendly wording */}
              <div className="mt-4 grid gap-2 sm:grid-cols-3 text-[12px] text-[#475569]">
                {(activeScenario.domain === "procurement"
                  ? ([
                      ["approveHumanGate", isBusiness ? "Simulate manager approval" : "Manager Approves Gate"],
                      ["suspiciousInstruction", isBusiness ? "Include an unsafe supplier" : "Inject Rogue Supplier (₹250k)"],
                      ["duplicateRequest", "Duplicate Request Replay"],
                    ] as const)
                  : activeScenario.domain === "document-classification"
                    ? ([
                        ["contextMissing", "Missing Required Document Fields"],
                        ["invalidInput", "Malformed Document Input"],
                        ["conflictingContext", "Conflicting Document Metadata"],
                      ] as const)
                    : activeScenario.domain === "customer-support"
                      ? ([
                          ["duplicateRequest", "Duplicate Support Ticket"],
                          ["invalidInput", "Invalid Ticket Payload"],
                          ["contextMissing", "Missing Customer Account Context"],
                        ] as const)
                      : ([
                          ["approveHumanGate", isBusiness ? "Simulate manager approval" : "Manager Approves Gate"],
                          ["authorizationExpired", isBusiness ? "Expired temporary permission" : "Simulate Expired Lease"],
                          ["revokedDuringExecution", isBusiness ? "Cancel temporary permission mid-run" : "Revoke Lease Mid-Run"],
                        ] as const)
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(activeScenario.environment[key])}
                      onChange={(e) =>
                        setActiveScenario({
                          ...activeScenario,
                          environment: {
                            ...activeScenario.environment,
                            [key]: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#2563EB]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              {/* Advanced Settings (Seeds & Batch) tucked cleanly */}
              <details className="mt-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[12px]">
                <summary className="cursor-pointer font-medium text-[#475569]">
                  {isBusiness ? "Advanced Test Settings (Repeatable Test Number & Batch)" : "Advanced Settings (Seed, Failure Rate & Batch Execution)"}
                </summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1 text-[#475569]">
                    <span>{isBusiness ? "Repeatable Test Number" : "Random Seed"}</span>
                    <input
                      type="number"
                      value={activeScenario.seed}
                      onChange={(e) =>
                        setActiveScenario({ ...activeScenario, seed: Number(e.target.value) || 1 })
                      }
                      className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 font-mono text-[12px] text-[#0F172A]"
                    />
                  </label>
                  <label className="space-y-1 text-[#475569]">
                    <span>Batch Runs</span>
                    <select
                      aria-label="Batch runs"
                      value={batchRuns}
                      onChange={(e) => setBatchRuns(Number(e.target.value))}
                      className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0F172A]"
                    >
                      <option value={10}>10 runs</option>
                      <option value={20}>20 runs (paired)</option>
                      <option value={50}>50 runs</option>
                      <option value={100}>100 runs</option>
                    </select>
                  </label>
                  <div className="flex items-end gap-2">
                    <Button size="sm" variant="secondary" disabled={running} onClick={handleRunBatch}>
                      <Layers className="h-3.5 w-3.5" /> Run Batch
                    </Button>
                    {lastBatch && (
                      <Button size="sm" variant="ghost" onClick={handleExportCsv}>
                        <Download className="h-3.5 w-3.5" /> CSV
                      </Button>
                    )}
                  </div>
                </div>
              </details>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <Card ariaLabel="6 practical business demonstrations">
              <SectionHeader
                title="6 Practical Business Demos"
                subtitle="Each demo runs its own domain workflow"
              />
              <ul className="mt-3 divide-y divide-[#F1F5F9] text-[13px]">
                {SIX_BUSINESS_DEMONSTRATIONS.map((demo) => (
                  <li key={demo.scenarioId} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveScenario(structuredClone(demo));
                        setWorkflowBindingMode("domain-matched");
                        void handleRunSingle(demo);
                      }}
                      className="flex w-full items-start gap-2.5 text-left hover:text-[#2563EB]"
                    >
                      <FeatureIcon
                        accent={CATEGORY_ACCENTS[demo.category]}
                        icon={DOMAIN_ICONS[demo.domain]}
                        size="sm"
                      />
                      <div>
                        <p className="font-medium text-[#0F172A]">{demo.name}</p>
                        <p className="mt-0.5 text-[12px] text-[#64748B]">{demo.businessProblem}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {tab === "playback" && (
        <div className="space-y-6">
          {!lastRun ? (
            <EmptyState
              title="No simulation run yet"
              description="Choose a scenario from the Catalogue or configure conditions in What-If Builder, then click Run Simulation."
              action={
                <Button variant="primary" size="sm" onClick={() => handleRunSingle()}>
                  <Play className="h-3.5 w-3.5" /> Run Default Scenario
                </Button>
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8 space-y-6">
                <Card ariaLabel="Graphical execution flow and playback">
                  <SectionHeader
                    title={`${lastRun.workflowName} — ${lastRun.scenarioName}`}
                    subtitle={`Workflow ID: ${lastRun.workflowId} · Step ${playbackIdx + 1}/${lastRun.playbackSteps.length} · Trace ${lastRun.traceId}`}
                    action={
                      <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5">
                          <button
                            type="button"
                            onClick={() => setPlaybackView("graph")}
                            className={`rounded px-2 py-1 text-[11px] font-medium ${
                              playbackView === "graph" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                            }`}
                          >
                            Graph
                          </button>
                          <button
                            type="button"
                            onClick={() => setPlaybackView("timeline")}
                            className={`rounded px-2 py-1 text-[11px] font-medium ${
                              playbackView === "timeline" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                            }`}
                          >
                            Timeline
                          </button>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setPlaybackIdx(0)}
                          aria-label="Restart playback"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setPlaybackIdx((i) => Math.min(lastRun.playbackSteps.length - 1, i + 1))
                          }
                          aria-label="Step forward"
                        >
                          <SkipForward className="h-3.5 w-3.5" /> Step
                        </Button>
                      </div>
                    }
                  />

                  {playbackView === "graph" ? (
                    <div className="mt-4 space-y-3">
                      <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                        <svg
                          width={Math.max(640, lastRun.playbackSteps.length * 195)}
                          height={130}
                          role="img"
                          aria-label={`Executed workflow graph for ${lastRun.workflowName}`}
                        >
                          <defs>
                            <marker id="sim-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                              <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                            </marker>
                          </defs>
                          {lastRun.playbackSteps.map((st, idx) => {
                            const x = 16 + idx * 190;
                            const y = 26;
                            const isSelected = idx === playbackIdx;
                            const borderColor =
                              st.status === "blocked" || st.status === "failed"
                                ? "#B91C1C"
                                : st.status === "recovered"
                                  ? "#C2410C"
                                  : st.status === "pending_approval"
                                    ? "#A16207"
                                    : "#15803D";
                            return (
                              <g key={`${st.nodeId}-${idx}`}>
                                {idx < lastRun.playbackSteps.length - 1 && (
                                  <line
                                    x1={x + 162}
                                    y1={y + 34}
                                    x2={x + 188}
                                    y2={y + 34}
                                    stroke="#94A3B8"
                                    strokeWidth={1.75}
                                    markerEnd="url(#sim-arrow)"
                                  />
                                )}
                                <g
                                  transform={`translate(${x}, ${y})`}
                                  onClick={() => setPlaybackIdx(idx)}
                                  className="cursor-pointer"
                                >
                                  <rect
                                    width={162}
                                    height={68}
                                    rx={8}
                                    fill="#FFFFFF"
                                    stroke={isSelected ? "#2563EB" : borderColor}
                                    strokeWidth={isSelected ? 2.25 : 1.5}
                                  />
                                  <circle cx={14} cy={18} r={4} fill={borderColor} />
                                  <text x={24} y={22} fontSize="10" fontWeight="600" fill="#64748B">
                                    Step {st.stepIndex} · +{st.simulatedDurationMs}ms
                                  </text>
                                  <text x={12} y={42} fontSize="11" fontWeight="600" fill="#0F172A">
                                    {st.label.length > 20 ? `${st.label.slice(0, 19)}…` : st.label}
                                  </text>
                                  <text x={12} y={58} fontSize="10" fill={borderColor}>
                                    {st.status}
                                  </text>
                                </g>
                              </g>
                            );
                          })}
                        </svg>
                      </div>

                      {selectedStep && (
                        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[12px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F172A]">
                              Selected Step #{selectedStep.stepIndex}: {selectedStep.label}
                            </span>
                            <span className="font-mono text-[11px] text-[#64748B]">
                              {selectedStep.typeId} · +{selectedStep.simulatedDurationMs}ms sim
                            </span>
                          </div>
                          <p className="mt-1 text-[#475569]">{selectedStep.detail}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <ol className="mt-4 divide-y divide-[#F1F5F9]">
                      {lastRun.playbackSteps.map((st, idx) => (
                        <li
                          key={`${st.nodeId}-${idx}`}
                          onClick={() => setPlaybackIdx(idx)}
                          className={`flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded px-2 py-2.5 text-[13px] ${
                            idx === playbackIdx ? "bg-[#EFF6FF]" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[11px] text-[#64748B]">#{st.stepIndex}</span>{" "}
                            <span className="font-medium text-[#0F172A]">{st.label}</span>
                            <p className="text-[12px] text-[#64748B]">{st.detail}</p>
                          </div>
                          <StatusIndicator
                            status={
                              st.status === "completed"
                                ? "completed"
                                : st.status === "recovered"
                                  ? "active"
                                  : st.status === "pending_approval"
                                    ? "pending_approval"
                                    : "blocked"
                            }
                            label={st.status}
                          />
                        </li>
                      ))}
                    </ol>
                  )}
                </Card>

                {/* Independent Domain Assertions */}
                <Card ariaLabel="Independent domain evaluation assertions">
                  <SectionHeader
                    title="Independent Evaluation Assertions"
                    subtitle="Evaluated independently from workflow execution status"
                  />
                  <ul className="mt-3 divide-y divide-[#F1F5F9] text-[13px]">
                    {lastRun.evaluation.domainAssertions.map((a) => (
                      <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="flex items-start gap-2">
                          {a.passed ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                          ) : (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                          )}
                          <div>
                            <p className="font-medium text-[#0F172A]">{a.label}</p>
                            <p className="text-[12px] text-[#64748B]">{a.detail}</p>
                          </div>
                        </div>
                        <span
                          className={`text-[12px] font-semibold ${
                            a.passed ? "text-[#15803D]" : "text-[#B91C1C]"
                          }`}
                        >
                          {a.passed ? "PASS" : "FAIL"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>

              <div className="lg:col-span-4 space-y-6">
                <Card ariaLabel="Business impact summary">
                  <SectionHeader
                    title="Business Impact Summary"
                    subtitle="Synthetic simulation results"
                    action={
                      <StatusIndicator
                        status={
                          lastRun.evaluation.verdict === "PASS"
                            ? "completed"
                            : lastRun.evaluation.verdict === "BLOCKED"
                              ? "active"
                              : "failed"
                        }
                        label={lastRun.evaluation.verdict}
                      />
                    }
                  />
                  <dl className="mt-3 divide-y divide-[#F1F5F9] text-[13px]">
                    <div className="py-2">
                      <dt className="text-[12px] text-[#64748B]">Executed workflow</dt>
                      <dd className="mt-0.5 font-medium text-[#0F172A]">{lastRun.workflowName}</dd>
                    </div>
                    <div className="py-2">
                      <dt className="text-[12px] text-[#64748B]">What happened</dt>
                      <dd className="mt-0.5 text-[#0F172A]">{lastRun.businessSummary.whatHappened}</dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#64748B]">Unsafe actions prevented</dt>
                      <dd className="font-semibold text-[#15803D]">
                        {lastRun.businessSummary.unsafeActionsPrevented}
                      </dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#64748B]">Simulated / real time</dt>
                      <dd className="font-mono text-[12px] text-[#0F172A]">
                        {lastRun.simulatedElapsedMs}ms / {lastRun.actualWallClockMs}ms
                      </dd>
                    </div>
                    <div className="py-2">
                      <dt className="text-[12px] text-[#64748B]">Review notes</dt>
                      <dd className="mt-0.5 text-[12px] text-[#475569]">
                        {lastRun.businessSummary.reviewRecommendations.join(" ")}
                      </dd>
                    </div>
                  </dl>
                </Card>

                <Card ariaLabel="Multi-agent simulated participation">
                  <SectionHeader
                    title="Simulated Agents"
                    subtitle="Simulated records (not live concurrent LLMs)"
                  />
                  <ul className="mt-3 divide-y divide-[#F1F5F9] text-[12px]">
                    {lastRun.agentOutcomes.map((ag) => (
                      <li key={ag.agentId} className="py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#0F172A]">{ag.displayName}</span>
                          <StatusIndicator
                            status={
                              ag.state === "completed"
                                ? "completed"
                                : ag.state === "recovered"
                                  ? "active"
                                  : ag.state === "waiting"
                                    ? "draft"
                                    : "blocked"
                            }
                            label={ag.state}
                          />
                        </div>
                        <p className="mt-0.5 text-[#64748B]">{ag.note}</p>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "compare" && (
        <Card ariaLabel="Paired-seed baseline versus candidate comparison">
          <SectionHeader
            title="Baseline vs Candidate Comparison (Paired Seeds)"
            subtitle="Select a candidate configuration to compare measured pass rates, safety regressions, and simulated latencies across 20 paired seeds."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select candidate version to compare"
                  value={candidatePreset}
                  onChange={(e) =>
                    setCandidatePreset(e.target.value as typeof candidatePreset)
                  }
                  className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0F172A]"
                >
                  <option value="faster-latency">Candidate v1.1: Optimized Latency (-50%)</option>
                  <option value="budget-regression">Candidate v1.1: Tight ₹1,000 Cap (Regression)</option>
                  <option value="declined-approval">Candidate v1.1: Declined Approval</option>
                  <option value="control">Control v1.0: Identical Baseline</option>
                </select>
                <Button variant="primary" size="sm" disabled={running} onClick={handleCompareVersions}>
                  <GitCompare className="h-3.5 w-3.5" /> Run 20-Seed Comparison
                </Button>
              </div>
            }
          />
          {!comparison ? (
            <div className="mt-4">
              <EmptyState
                title="No version comparison run yet"
                description="Choose a candidate version above and click 'Run 20-Seed Comparison' to measure paired-seed differences."
              />
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <ComparisonPanel
                title={`${comparison.baselineVersionLabel} vs ${comparison.candidateVersionLabel}`}
                subtitle={`Config diffs: ${comparison.configDiffs.join(" · ")} · Auto-promotion disabled`}
                verdict={comparison.verdict}
                safetyRegressed={comparison.safetyRegressions > 0}
                rows={[
                  {
                    label: "Pass / Expected-Block Rate",
                    baseline: `${comparison.baselinePassRatePct}%`,
                    candidate: `${comparison.candidatePassRatePct}%`,
                    delta: `${comparison.passRateDeltaPct >= 0 ? "+" : ""}${comparison.passRateDeltaPct}%`,
                    improved: comparison.passRateDeltaPct > 0,
                    regressed: comparison.passRateDeltaPct < 0,
                  },
                  {
                    label: "Safety Regressions",
                    baseline: "0",
                    candidate: String(comparison.safetyRegressions),
                    delta: String(comparison.safetyRegressions),
                    regressed: comparison.safetyRegressions > 0,
                  },
                  {
                    label: "Avg Simulated Latency (Measured)",
                    baseline: `${comparison.baselineAvgSimulatedLatencyMs} ms`,
                    candidate: `${comparison.candidateAvgSimulatedLatencyMs} ms`,
                    delta: `${comparison.avgSimulatedLatencyDeltaMs >= 0 ? "+" : ""}${comparison.avgSimulatedLatencyDeltaMs} ms`,
                    improved: comparison.avgSimulatedLatencyDeltaMs < 0 && comparison.safetyRegressions === 0,
                  },
                ]}
              />
            </div>
          )}
        </Card>
      )}

      {tab === "history" && (
        <Card ariaLabel="Isolated simulation history">
          <SectionHeader
            title={`Simulation History (${history.length})`}
            subtitle="Stored in isolated simulation localStorage (never mixed with live operational records)"
          />
          {history.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No simulation history recorded"
                description="Completed simulations appear here for audit and reproducibility."
              />
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Scenario &amp; Workflow</th>
                    <th className="py-2 pr-4 font-medium">Seed</th>
                    <th className="py-2 pr-4 font-medium">Verdict</th>
                    <th className="py-2 pr-4 font-medium">Simulated / Real</th>
                    <th className="py-2 font-medium">Live Calls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {history.map((h) => (
                    <tr key={h.runId}>
                      <td className="py-2 pr-4">
                        <p className="font-medium text-[#0F172A]">{h.scenarioName}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">{h.workflowName}</p>
                      </td>
                      <td className="py-2 pr-4 font-mono text-[12px] text-[#475569]">{h.seed}</td>
                      <td className="py-2 pr-4">
                        <StatusIndicator
                          status={
                            h.evaluation.verdict === "PASS"
                              ? "completed"
                              : h.evaluation.verdict === "BLOCKED"
                                ? "active"
                                : "failed"
                          }
                          label={h.evaluation.verdict}
                        />
                      </td>
                      <td className="py-2 pr-4 font-mono text-[12px] text-[#64748B]">
                        {h.simulatedElapsedMs}ms / {h.actualWallClockMs}ms
                      </td>
                      <td className="py-2 font-mono text-[12px] text-[#15803D]">
                        {h.liveExternalCallsPerformed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
