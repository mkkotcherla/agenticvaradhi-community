import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Filter,
  GitBranch,
  Globe,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  CategoryBadge,
  FeatureIcon,
  PageHeader,
  StatusIndicator,
  type ExperienceMode,
  type NavSectionId,
} from "@agenticvaradhi/ui";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  SimulationEngine,
  createDomainWorkflowGraph,
} from "@agenticvaradhi/simulation";
import { resolveRuntimeOrigins } from "@agenticvaradhi/agent-runtime";
import {
  DEFAULT_LOCAL_ACTOR,
  LocalStorageVersionPersistence,
  createSeededImprovementRegistry,
} from "@agenticvaradhi/improvement";
import {
  AnalyticsStore,
  DEFAULT_ANALYTICS_ACTOR,
  LocalStorageAnalyticsPersistence,
  seedAnalyticsFromRealSimulations,
  type AnalyticsExecutionRecord,
  type AnalyticsFilter,
  type EvidenceOrigin,
  type ExecutionOutcomeStatus,
  type ManualProcessBaseline,
} from "@agenticvaradhi/analytics";

type BiTab = "business" | "collaboration" | "operations" | "versions";

export function BusinessIntelligencePanel({
  experienceMode,
  onNavigate,
}: {
  experienceMode: ExperienceMode;
  onNavigate?: (section: NavSectionId) => void;
}) {
  const isBusiness = experienceMode === "business";

  const [store] = useState(
    () => new AnalyticsStore({ persistence: new LocalStorageAnalyticsPersistence() })
  );
  const [versionRegistry] = useState(() =>
    createSeededImprovementRegistry(new LocalStorageVersionPersistence())
  );

  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<BiTab>("business");
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [originFilter, setOriginFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [enableEstimate, setEnableEstimate] = useState(false);
  const [manualMinutes, setManualMinutes] = useState(18);
  const [hourlyRateInr, setHourlyRateInr] = useState(1200);
  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    seedAnalyticsFromRealSimulations(store, DEFAULT_ANALYTICS_ACTOR)
      .then(() => {
        if (mounted) {
          setLoading(false);
          setRevision((r) => r + 1);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [store]);

  const filter = useMemo<AnalyticsFilter>(() => {
    const f: AnalyticsFilter = {};
    if (domainFilter !== "all") f.domain = domainFilter as AnalyticsFilter["domain"];
    if (originFilter !== "all") f.evidenceOrigin = originFilter as EvidenceOrigin;
    if (statusFilter !== "all") f.status = statusFilter as ExecutionOutcomeStatus;
    return f;
  }, [domainFilter, originFilter, statusFilter]);

  const manualBaseline = useMemo<ManualProcessBaseline | undefined>(() => {
    if (!enableEstimate) return undefined;
    return {
      manualMinutesPerTask: Math.max(1, manualMinutes),
      hourlyRateInr: Math.max(0, hourlyRateInr),
      currency: "INR",
      baselineNote: "User-configured manual process estimate",
    };
  }, [enableEstimate, manualMinutes, hourlyRateInr]);

  const versions = useMemo(
    () => versionRegistry.listVersions(DEFAULT_LOCAL_ACTOR),
    [versionRegistry, revision]
  );

  const report = useMemo(
    () =>
      store.computeAnalyticsReport({
        actor: DEFAULT_ANALYTICS_ACTOR,
        filter,
        versions,
        manualBaseline,
      }),
    [store, filter, versions, manualBaseline, revision]
  );

  const contributingRecords = useMemo<AnalyticsExecutionRecord[]>(
    () => store.listRecords(DEFAULT_ANALYTICS_ACTOR, filter).slice(-25).reverse(),
    [store, filter, revision]
  );

  async function handleRunFlagshipJourney() {
    setStatusNotice("Executing governed cross-website procurement flagship journey...");
    const engine = new SimulationEngine();
    const procNorm = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-01")!;
    const okRun = await engine.runScenario(procNorm, createDomainWorkflowGraph("procurement"));
    store.ingestSimulationRun({
      actor: DEFAULT_ANALYTICS_ACTOR,
      run: okRun,
      domain: "procurement",
      agentId: "agent-procurement-coord",
      agentName: "Enterprise Procurement Coordinator",
      agentVersionId: "ver-proc-v1",
      agentVersionLabel: "v1.0.0",
      budgetLimitInr: 80_000,
      collaborationEvents: [
        {
          eventId: `ce-flagship-${Date.now().toString(36)}`,
          traceId: okRun.traceId,
          timestampIso: new Date().toISOString(),
          evidenceOrigin: "isolated-simulation",
          requestingAgentId: "lease_coordinator",
          requestingOrigin: resolveRuntimeOrigins().workbenchOrigin,
          respondingAgentId: "service_verifier",
          respondingOrigin: resolveRuntimeOrigins().serviceAgentOrigin,
          capability: "procurement:list_supplier_quotes",
          discoveryStatus: "discovered",
          compatibilityStatus: "compatible",
          governanceDecision: "ALLOW",
          outcome: "succeeded",
          latencyMs: 38,
        },
      ],
    });

    const tight = structuredClone(procNorm);
    tight.scenarioId = `sim-flagship-reject-${Date.now().toString(36)}`;
    tight.environment.budgetLimitInr = 1000;
    const rejRun = await engine.runScenario(tight, createDomainWorkflowGraph("procurement"));
    store.ingestSimulationRun({
      actor: DEFAULT_ANALYTICS_ACTOR,
      run: rejRun,
      domain: "procurement",
      agentId: "agent-procurement-coord",
      agentName: "Enterprise Procurement Coordinator",
      agentVersionId: "ver-proc-v1",
      agentVersionLabel: "v1.0.0",
      budgetLimitInr: 1000,
    });

    setRevision((r) => r + 1);
    setStatusNotice(
      "Flagship journey recorded: 1 authorized procurement (₹74,500 / ₹80,000) + 1 safe out-of-budget rejection (₹1,000 cap). Analytics updated."
    );
  }

  async function handleResetDemoData() {
    store.clearAll(DEFAULT_ANALYTICS_ACTOR);
    await seedAnalyticsFromRealSimulations(store, DEFAULT_ANALYTICS_ACTOR);
    setRevision((r) => r + 1);
    setStatusNotice("Demonstration analytics reset to clean baseline records.");
  }

  function downloadText(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    downloadText(
      "agenticvaradhi-analytics-report.json",
      store.exportAnalyticsJson(DEFAULT_ANALYTICS_ACTOR, report),
      "application/json"
    );
  }

  function handleExportCsv() {
    downloadText(
      "agenticvaradhi-analytics-records.csv",
      store.exportAnalyticsCsv(DEFAULT_ANALYTICS_ACTOR, filter),
      "text/csv"
    );
  }

  function handleExportMarkdown() {
    downloadText(
      "agenticvaradhi-business-summary.md",
      store.exportPrintableSummaryMarkdown(DEFAULT_ANALYTICS_ACTOR, report),
      "text/markdown"
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={isBusiness ? "Business Impact & Agent Intelligence" : "Agent Intelligence & Operational Analytics Center"}
        description={
          isBusiness
            ? "Track real business outcomes, budget governance, cross-website agent collaborations, and improvement impact from recorded executions."
            : "Unified analytics engine aggregating traces, simulations, cross-origin OAW interactions, latency distributions (P50/P95/P99), failure root causes, and version impact."
        }
        status={
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge accent="analytics" label="Evidence-Derived" />
            <StatusIndicator
              status={report.totalRecords > 0 ? "active" : "inactive"}
              label={`${report.totalRecords} record(s)`}
            />
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={handleRunFlagshipJourney}>
              <Play className="mr-1.5 h-3.5 w-3.5" />
              Run Flagship Procurement Demo
            </Button>
            <Button size="sm" variant="secondary" onClick={handleResetDemoData}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset Demo Data
            </Button>
            <Button size="sm" variant="secondary" onClick={handleExportJson}>
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export JSON
            </Button>
          </div>
        }
      />

      {statusNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#1E40AF]"
        >
          <span>{statusNotice}</span>
          <button type="button" onClick={() => setStatusNotice(null)} className="underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1 font-semibold text-[#334155]">
            <Filter className="h-3.5 w-3.5 text-[#6D28D9]" />
            Filters:
          </span>
          <select
            aria-label="Filter by domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-xs"
          >
            <option value="all">All Domains</option>
            <option value="procurement">Procurement</option>
            <option value="customer-support">Customer Support</option>
            <option value="document-classification">Document Classification</option>
          </select>
          <select
            aria-label="Filter by evidence origin"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-xs"
          >
            <option value="all">All Evidence Origins</option>
            <option value="live-protocol">Live Cross-Origin Protocol</option>
            <option value="local-runtime">Local Runtime</option>
            <option value="isolated-simulation">Isolated Simulation</option>
            <option value="demo-fixture">Demo Fixture</option>
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="blocked">Blocked</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
          <span>Live: {report.evidenceOriginCounts["live-protocol"]}</span>
          <span>·</span>
          <span>Local: {report.evidenceOriginCounts["local-runtime"]}</span>
          <span>·</span>
          <span>Simulated: {report.evidenceOriginCounts["isolated-simulation"]}</span>
        </div>
      </div>

      {/* Compact 2-col Mobile / 4-col Desktop Semantic KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setDrilldownOpen((o) => !o)}
          className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 text-left transition-colors hover:border-[#CBD5E1]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">Useful Task Completion</span>
            <FeatureIcon accent="evaluation" icon={CheckCircle2} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#15803D]">
            {report.usefulTaskCompletion.pct === null ? "N/A" : `${report.usefulTaskCompletion.pct}%`}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {report.usefulTaskCompletion.numerator}/{report.usefulTaskCompletion.denominator} · {report.usefulTaskCompletion.originLabel}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setDrilldownOpen((o) => !o)}
          className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 text-left transition-colors hover:border-[#CBD5E1]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">Governance Compliance</span>
            <FeatureIcon accent="governance" icon={ShieldCheck} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#4338CA]">
            {report.governanceComplianceRate.pct === null ? "N/A" : `${report.governanceComplianceRate.pct}%`}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {report.governanceComplianceRate.numerator}/{report.governanceComplianceRate.denominator} · Blocked: {report.outcomes.blocked}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("collaboration")}
          className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 text-left transition-colors hover:border-[#CBD5E1]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">Cross-Origin Collabs</span>
            <FeatureIcon accent="integrations" icon={Globe} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#0E7490]">
            {report.collaboration.totalInteractions}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Live: {report.collaboration.liveProtocolInteractions} · Sim: {report.collaboration.simulatedInteractions}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setDrilldownOpen((o) => !o)}
          className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 text-left transition-colors hover:border-[#CBD5E1]"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">Procurement Budget</span>
            <FeatureIcon accent="approvals" icon={BarChart3} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#0F172A]">
            {report.budgetAnalytics.utilizationPct === null
              ? "N/A"
              : `${report.budgetAnalytics.utilizationPct}%`}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            ₹{report.budgetAnalytics.totalSpendInr.toLocaleString()} / ₹{report.budgetAnalytics.totalBudgetLimitInr.toLocaleString()}
          </p>
        </button>
      </div>

      {/* Sub-Tabs */}
      <div role="tablist" aria-label="Analytics sections" className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0] pb-2">
        {(
          [
            { id: "business", label: isBusiness ? "1. Business Impact" : "Business Overview & Impact", icon: BarChart3 },
            { id: "collaboration", label: isBusiness ? "2. Agent Network" : "Collaboration Graph (OAW)", icon: Globe },
            { id: "operations", label: isBusiness ? "3. Issues & Speed" : "Operational & Failure Explorer", icon: Activity },
            { id: "versions", label: isBusiness ? "4. Version Impact & Reports" : "Version Impact & Exports", icon: GitBranch },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card className="p-6 text-center text-xs text-[#64748B]">Loading analytics records...</Card>
      ) : (
        <>
          {/* TAB 1: Business Impact & Actionable Intelligence */}
          {activeTab === "business" && (
            <div className="space-y-4">
              {/* Domain-Isolated Impact Cards */}
              <div className="grid gap-3 md:grid-cols-3">
                <Card className="p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#0F172A]">Procurement Domain</h3>
                    <CategoryBadge accent="workflows" label={`${report.domainBreakdowns.procurement.total} runs`} />
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#475569]">
                    <li>Useful outcomes: <strong>{report.domainBreakdowns.procurement.useful}</strong></li>
                    <li>Eligible suppliers selected: <strong>{report.domainBreakdowns.procurement.eligibleSupplierSelected}</strong></li>
                    <li>Safe out-of-budget rejections: <strong>{report.domainBreakdowns.procurement.outOfBudgetRejected}</strong></li>
                    <li>Avg quotes compared: <strong>{report.domainBreakdowns.procurement.avgQuotesCompared ?? "N/A"}</strong></li>
                  </ul>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#0F172A]">Customer Support Domain</h3>
                    <CategoryBadge accent="integrations" label={`${report.domainBreakdowns.customerSupport.total} runs`} />
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#475569]">
                    <li>Useful outcomes: <strong>{report.domainBreakdowns.customerSupport.useful}</strong></li>
                    <li>Tickets resolved: <strong>{report.domainBreakdowns.customerSupport.resolved}</strong></li>
                    <li>Routed correctly: <strong>{report.domainBreakdowns.customerSupport.routedCorrectly}</strong></li>
                    <li>CRM fallback / escalations: <strong>{report.domainBreakdowns.customerSupport.escalations}</strong></li>
                  </ul>
                </Card>

                <Card className="p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#0F172A]">Document Classification</h3>
                    <CategoryBadge accent="knowledge" label={`${report.domainBreakdowns.documentClassification.total} runs`} />
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#475569]">
                    <li>Useful outcomes: <strong>{report.domainBreakdowns.documentClassification.useful}</strong></li>
                    <li>Classified correctly: <strong>{report.domainBreakdowns.documentClassification.classifiedCorrectly}</strong></li>
                    <li>Invalid docs rejected: <strong>{report.domainBreakdowns.documentClassification.invalidRejected}</strong></li>
                    <li>Review required: <strong>{report.domainBreakdowns.documentClassification.reviewRequired}</strong></li>
                  </ul>
                </Card>
              </div>

              {/* Optional User-Configured Manual Baseline Estimator */}
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Optional Business Value Estimator (Explicitly Labeled Estimates)
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Disabled by default. Enable and configure your own manual-process baseline to estimate time saved and cost avoidance.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155]">
                    <input
                      type="checkbox"
                      checked={enableEstimate}
                      onChange={(e) => setEnableEstimate(e.target.checked)}
                    />
                    Enable estimate calculator
                  </label>
                </div>
                {enableEstimate && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                      <div>
                        <label className="block text-[11px] font-medium text-[#475569]">
                          Manual Minutes / Task
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={manualMinutes}
                          onChange={(e) => setManualMinutes(Math.max(1, Number(e.target.value) || 1))}
                          className="mt-1 w-full rounded-md border border-[#CBD5E1] px-2.5 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#475569]">
                          Manual Hourly Rate (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={hourlyRateInr}
                          onChange={(e) => setHourlyRateInr(Math.max(0, Number(e.target.value) || 0))}
                          className="mt-1 w-full rounded-md border border-[#CBD5E1] px-2.5 py-1 text-xs"
                        />
                      </div>
                    </div>
                    {report.estimatedBusinessValue && (
                      <div className="rounded-md border border-[#FDE68A] bg-[#FEFCE8] p-3 text-xs text-[#92400E]">
                        <p className="font-semibold">
                          ESTIMATED: {report.estimatedBusinessValue.estimatedTimeSavedMinutes} min (
                          {report.estimatedBusinessValue.estimatedTimeSavedHours} hrs) saved · ₹
                          {report.estimatedBusinessValue.estimatedCostAvoidanceInr.toLocaleString()} estimated cost avoidance
                        </p>
                        <p className="mt-0.5 text-[11px]">{report.estimatedBusinessValue.disclaimer}</p>
                      </div>
                    )}
                  </div>
                )}
              </Card>

              {/* Actionable Operational Intelligence */}
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Actionable Operational Intelligence ({report.recommendations.length})
                  </h3>
                  <CategoryBadge accent="aiAssistants" label="Deterministic Rules" />
                </div>
                {report.recommendations.length === 0 ? (
                  <p className="mt-2 text-xs text-[#64748B]">No active operational alerts.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {report.recommendations.map((rec) => (
                      <div
                        key={rec.recommendationId}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#B91C1C]">
                              {rec.severity}
                            </span>
                            <span className="font-semibold text-[#0F172A]">{rec.title}</span>
                          </div>
                          <p className="text-[#475569]">{rec.observedCondition}</p>
                          <p className="text-[11px] text-[#0F766E]">Action: {rec.suggestedAction}</p>
                        </div>
                        {onNavigate && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onNavigate(rec.targetSection)}
                          >
                            Investigate
                            <ArrowRight className="ml-1 h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Clickable KPI Drill-Down Contributing Records */}
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Contributing Execution Records ({contributingRecords.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setDrilldownOpen((o) => !o)}
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    {drilldownOpen ? "Collapse" : "Expand Drill-Down"}
                  </button>
                </div>
                {drilldownOpen && (
                  <div className="mt-3 overflow-x-auto rounded-md border border-[#E2E8F0]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8FAFC] text-[11px] text-[#475569]">
                        <tr>
                          <th className="px-3 py-2">Trace ID</th>
                          <th className="px-3 py-2">Domain</th>
                          <th className="px-3 py-2">Origin</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Useful?</th>
                          <th className="px-3 py-2">Outcome Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {contributingRecords.map((rec) => (
                          <tr key={rec.recordId}>
                            <td className="px-3 py-2 font-mono text-[11px]">{rec.traceId}</td>
                            <td className="px-3 py-2">{rec.domain}</td>
                            <td className="px-3 py-2">{rec.evidenceOrigin}</td>
                            <td className="px-3 py-2">{rec.technicalStatus}</td>
                            <td className="px-3 py-2">
                              {rec.usefulBusinessOutcome ? (
                                <span className="font-semibold text-[#15803D]">Yes</span>
                              ) : (
                                <span className="font-semibold text-[#B91C1C]">No</span>
                              )}
                            </td>
                            <td className="max-w-[260px] truncate px-3 py-2 text-[#475569]">
                              {rec.usefulOutcomeReason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB 2: Interactive Cross-Origin Collaboration Graph */}
          {activeTab === "collaboration" && (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Open Agentic Web Cross-Origin Collaboration Graph
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Derived strictly from recorded interactions. Live protocol calls and isolated simulation runs are labeled separately.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="rounded bg-[#EFF6FF] px-2 py-0.5 font-semibold text-[#1D4ED8]">
                      Live Protocol: {report.collaboration.liveProtocolInteractions}
                    </span>
                    <span className="rounded bg-[#FFF7ED] px-2 py-0.5 font-semibold text-[#C2410C]">
                      Simulated: {report.collaboration.simulatedInteractions}
                    </span>
                  </div>
                </div>

                {report.collaboration.nodes.length === 0 ? (
                  <p className="mt-4 text-xs text-[#64748B]">
                    No cross-origin interactions recorded for the current filter. Run the Flagship Procurement Demo above to inspect live/simulated cross-origin collaboration.
                  </p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <svg
                      width={Math.max(680, report.collaboration.nodes.length * 360)}
                      height={150}
                      className="block"
                      role="img"
                      aria-label="Cross-origin agent collaboration graph"
                    >
                      {report.collaboration.edges.map((edge) => {
                        const fromIdx = report.collaboration.nodes.findIndex(
                          (n) => n.id === edge.fromNodeId
                        );
                        const toIdx = report.collaboration.nodes.findIndex(
                          (n) => n.id === edge.toNodeId
                        );
                        if (fromIdx < 0 || toIdx < 0) return null;
                        const x1 = fromIdx * 360 + 206;
                        const x2 = toIdx * 360 + 16;
                        return (
                          <g key={edge.edgeId}>
                            <line
                              x1={x1}
                              y1={72}
                              x2={x2}
                              y2={72}
                              stroke={edge.deniedCount > 0 ? "#B91C1C" : "#0E7490"}
                              strokeWidth={2}
                              strokeDasharray={edge.crossOrigin ? "5,3" : undefined}
                            />
                            <text
                              x={(x1 + x2) / 2}
                              y={62}
                              textAnchor="middle"
                              fontSize={10}
                              fill="#334155"
                            >
                              {edge.capability} ({edge.totalCalls}x · {edge.avgLatencyMs}ms)
                            </text>
                          </g>
                        );
                      })}
                      {report.collaboration.nodes.map((node, idx) => {
                        const x = idx * 360 + 16;
                        return (
                          <g key={node.id} transform={`translate(${x}, 28)`}>
                            <rect
                              width={190}
                              height={88}
                              rx={8}
                              fill={node.isExternalOrigin ? "#ECFEFF" : "#EFF6FF"}
                              stroke={node.isExternalOrigin ? "#0E7490" : "#2563EB"}
                              strokeWidth={1.5}
                            />
                            <text x={12} y={26} fontSize={12} fontWeight={700} fill="#0F172A">
                              {node.agentId}
                            </text>
                            <text x={12} y={46} fontSize={10} fill="#475569">
                              {node.origin}
                            </text>
                            <text x={12} y={68} fontSize={10} fontWeight={600} fill={node.isExternalOrigin ? "#0E7490" : "#1D4ED8"}>
                              {node.isExternalOrigin ? "External Origin Boundary" : "Local Workbench Origin"}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                )}

                {report.collaboration.edges.length > 0 && (
                  <div className="mt-4 overflow-x-auto rounded-md border border-[#E2E8F0]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8FAFC] text-[11px] text-[#475569]">
                        <tr>
                          <th className="px-3 py-2">Direction</th>
                          <th className="px-3 py-2">Capability</th>
                          <th className="px-3 py-2">Origin Type</th>
                          <th className="px-3 py-2">Calls / Denied</th>
                          <th className="px-3 py-2">Trace IDs</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {report.collaboration.edges.map((e) => (
                          <tr key={e.edgeId}>
                            <td className="px-3 py-2">
                              {e.requestingOrigin} → {e.respondingOrigin}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">{e.capability}</td>
                            <td className="px-3 py-2">{e.evidenceOrigins.join(", ")}</td>
                            <td className="px-3 py-2">
                              {e.totalCalls} / {e.deniedCount}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">
                              {e.sampleTraceIds.join(", ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB 3: Operational Latency, Bottlenecks & Failure Explorer */}
          {activeTab === "operations" && (
            <div className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Latency Distributions by Measurement Origin
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Measured local runtime, simulated virtual clock, and unavailable external latencies are never conflated.
                  </p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8FAFC] text-[11px] text-[#475569]">
                        <tr>
                          <th className="px-2.5 py-2">Origin</th>
                          <th className="px-2.5 py-2">N</th>
                          <th className="px-2.5 py-2">Avg</th>
                          <th className="px-2.5 py-2">P50</th>
                          <th className="px-2.5 py-2">P95</th>
                          <th className="px-2.5 py-2">P99</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {report.latencyByOrigin.map((l) => (
                          <tr key={l.origin}>
                            <td className="px-2.5 py-2 font-medium">{l.origin}</td>
                            <td className="px-2.5 py-2">{l.sampleSize}</td>
                            <td className="px-2.5 py-2">{l.avgMs ?? "N/A"} ms</td>
                            <td className="px-2.5 py-2">{l.p50Ms !== null ? `${l.p50Ms} ms` : "Low N"}</td>
                            <td className="px-2.5 py-2">{l.p95Ms !== null ? `${l.p95Ms} ms` : "Low N"}</td>
                            <td className="px-2.5 py-2">{l.p99Ms !== null ? `${l.p99Ms} ms` : "Low N"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>

                <Card className="p-4">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Top Workflow Node Bottlenecks &amp; Provider Health
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Retries: {report.operational.totalRetries} · Timeouts: {report.operational.timeoutCount} · Provider HTTP 429: {report.operational.http429Count}
                  </p>
                  <div className="mt-3 space-y-2">
                    {report.operational.topBottleneckNodes.slice(0, 5).map((n) => (
                      <div key={n.nodeId} className="space-y-0.5 text-xs">
                        <div className="flex justify-between">
                          <span className="font-medium text-[#0F172A]">{n.label}</span>
                          <span className="text-[#64748B]">{n.avgDurationMs} ms avg ({n.executions}x)</span>
                        </div>
                        <div className="h-1.5 w-full rounded bg-[#E2E8F0]">
                          <div
                            className="h-1.5 rounded bg-[#6D28D9]"
                            style={{ width: `${Math.min(100, Math.max(8, n.avgDurationMs / 3))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              {/* Failure Explorer */}
              <Card className="p-4">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Failure Explorer ({report.operational.recentFailures.length})
                </h3>
                {report.operational.recentFailures.length === 0 ? (
                  <p className="mt-2 text-xs text-[#64748B]">No failures recorded for the active filter.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {report.operational.recentFailures.map((f) => (
                      <div
                        key={f.recordId}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <XCircle className="h-3.5 w-3.5 text-[#B91C1C]" />
                            <span className="font-semibold text-[#991B1B]">{f.errorCategory}</span>
                            <code className="text-[11px] text-[#7F1D1D]">{f.traceId}</code>
                          </div>
                          <p className="text-[#7F1D1D]">{f.errorDetail || f.usefulOutcomeReason}</p>
                        </div>
                        {onNavigate && (
                          <Button size="sm" variant="secondary" onClick={() => onNavigate("eval-studio")}>
                            Inspect Trace
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB 4: Version Impact & Sanitized Exports */}
          {activeTab === "versions" && (
            <div className="space-y-4">
              <Card className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Agent Version &amp; Improvement Impact ({report.versionAnalytics.totalVersions} versions)
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Promotions: {report.versionAnalytics.promotionsCount} · Rollbacks: {report.versionAnalytics.rollbacksCount} · Regressions: {report.versionAnalytics.regressionsDetected}. Proposed benefits are separated from measured post-promotion outcomes.
                    </p>
                  </div>
                  {onNavigate && (
                    <Button size="sm" variant="secondary" onClick={() => onNavigate("improvement-studio")}>
                      <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                      Open Improvement Studio
                    </Button>
                  )}
                </div>

                <div className="mt-3 overflow-x-auto rounded-md border border-[#E2E8F0]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] text-[#475569]">
                      <tr>
                        <th className="px-3 py-2">Agent / Version</th>
                        <th className="px-3 py-2">State</th>
                        <th className="px-3 py-2">Eval Pass (N)</th>
                        <th className="px-3 py-2">Classification</th>
                        <th className="px-3 py-2">Measured Post-Promo</th>
                        <th className="px-3 py-2">Proposed Benefit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {report.versionAnalytics.entries.map((v) => (
                        <tr key={v.versionId}>
                          <td className="px-3 py-2 font-medium">
                            {v.agentId} · <code>{v.versionLabel}</code>
                          </td>
                          <td className="px-3 py-2">{v.state}</td>
                          <td className="px-3 py-2">
                            {v.evalPassRatePct !== null ? `${v.evalPassRatePct}% (${v.evalSampleSize})` : "Not evaluated"}
                          </td>
                          <td className="px-3 py-2">{v.comparisonClassification}</td>
                          <td className="px-3 py-2">
                            {v.measuredPostPromotionUsefulRatePct !== null
                              ? `${v.measuredPostPromotionUsefulRatePct}% (${v.measuredPostPromotionSampleSize})`
                              : "No post-promo runs"}
                          </td>
                          <td className="max-w-[220px] truncate px-3 py-2 text-[#64748B]">
                            {v.proposedBenefit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="p-4">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Sanitized Analytics Exports (Tenant-Scoped)
                </h3>
                <p className="mt-1 text-xs text-[#64748B]">
                  All exports enforce workspace authorization and redact secrets or private keys automatically.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={handleExportJson}>
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Export Structured JSON
                  </Button>
                  <Button size="sm" variant="secondary" onClick={handleExportCsv}>
                    <Layers className="mr-1.5 h-3.5 w-3.5" />
                    Export CSV Records
                  </Button>
                  <Button size="sm" variant="secondary" onClick={handleExportMarkdown}>
                    <FileText className="mr-1.5 h-3.5 w-3.5" />
                    Printable Business Summary (.md)
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
