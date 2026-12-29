import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Globe,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  CategoryBadge,
  PageHeader,
  StatusIndicator,
  type ExperienceMode,
  type NavSectionId,
} from "@agenticvaradhi/ui";
import {
  GovernedInteropInvoker,
  discoverAgenticWebsite,
  matchCapabilityForTask,
  resolveRuntimeOrigins,
  type CapabilityMatchResult,
  type DiscoveredAgenticWebsite,
} from "@agenticvaradhi/agent-runtime";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  SimulationEngine,
  createDomainWorkflowGraph,
} from "@agenticvaradhi/simulation";
import {
  AnalyticsStore,
  DEFAULT_ANALYTICS_ACTOR,
  LocalStorageAnalyticsPersistence,
} from "@agenticvaradhi/analytics";
import { OAW_INTEROP_NODE_CONTRACTS } from "@agenticvaradhi/workflow-studio";

interface WalkthroughStageResult {
  stageKey: string;
  title: string;
  status: "pending" | "passed" | "failed" | "skipped";
  businessSummary: string;
  technicalEvidence: string;
  originKind: "live-http" | "isolated-simulation" | "governance-local";
}

const WALKTHROUGH_RECORD_PREFIX = "anr-wt-";

export function InteropShowcasePanel({
  experienceMode,
  onNavigate,
}: {
  experienceMode: ExperienceMode;
  onNavigate?: (section: NavSectionId) => void;
}) {
  const isBusiness = experienceMode === "business";
  const defaultOrigins = resolveRuntimeOrigins();

  const [targetOrigin, setTargetOrigin] = useState(defaultOrigins.serviceAgentOrigin);
  const [capabilityQuery, setCapabilityQuery] = useState("verify");
  const [discoveredSites, setDiscoveredSites] = useState<DiscoveredAgenticWebsite[]>([]);
  const [matchResult, setMatchResult] = useState<CapabilityMatchResult | null>(null);
  const [discovering, setDiscovering] = useState(false);

  const [budgetInr, setBudgetInr] = useState<number>(100_000);
  const [approveHumanGate, setApproveHumanGate] = useState<boolean>(true);
  const [running, setRunning] = useState(false);
  const [stages, setStages] = useState<WalkthroughStageResult[]>([]);
  const [showTechDetails, setShowTechDetails] = useState(!isBusiness);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleDiscoverSite() {
    setDiscovering(true);
    setNotice(null);
    const site = await discoverAgenticWebsite(targetOrigin);
    setDiscoveredSites((prev) => {
      const filtered = prev.filter((s) => s.origin !== site.origin);
      return [site, ...filtered];
    });
    const matched = matchCapabilityForTask([site], {
      capabilityNameQuery: capabilityQuery,
      providedInputKeys: [],
    });
    setMatchResult(matched);
    setDiscovering(false);
    setNotice(
      site.availabilityStatus === "reachable"
        ? `Discovered ${site.origin} (${site.agents.length} agents, ${site.capabilities.length} advertised capabilities, ${site.networkLatencyMs} ms).`
        : `Discovery failed for ${site.origin}: ${site.lastError ?? "Unreachable"}`
    );
  }

  async function runProcurementWalkthrough(overrideBudget?: number) {
    const activeBudget = overrideBudget ?? budgetInr;
    setRunning(true);
    setNotice(null);
    const out: WalkthroughStageResult[] = [];
    const correlationId = `corr-${Date.now().toString(36)}`;
    const traceId = `tr-wt-${Date.now().toString(36)}`;

    // Stage A: Business Request
    out.push({
      stageKey: "A",
      title: "Stage A — Business Request",
      status: activeBudget >= 0 ? "passed" : "failed",
      businessSummary: `Find an eligible laptop supplier within ₹${activeBudget.toLocaleString()} with governance enforcement.`,
      technicalEvidence: `correlationId=${correlationId} · traceId=${traceId} · budgetLimitInr=${activeBudget}`,
      originKind: "governance-local",
    });

    // Stage B: Live Cross-Origin Discovery
    const site = await discoverAgenticWebsite(targetOrigin);
    setDiscoveredSites((prev) => [site, ...prev.filter((s) => s.origin !== site.origin)]);
    out.push({
      stageKey: "B",
      title: "Stage B — Cross-Origin Website Discovery",
      status: site.availabilityStatus === "reachable" ? "passed" : "failed",
      businessSummary:
        site.availabilityStatus === "reachable"
          ? `Discovered partner website at ${site.origin} advertising ${site.agents.length} agent(s) and ${site.capabilities.length} capability tool(s).`
          : `Partner origin ${site.origin} could not be reached (${site.lastError ?? "offline"}); continuing in isolated fixture mode.`,
      technicalEvidence: `GET ${site.manifestUrl} · latency=${site.networkLatencyMs}ms · identityCryptographicallyVerified=false`,
      originKind: "live-http",
    });

    // Stage C: Governed Cross-Origin Collaboration (Demonstration Business Fixtures)
    const invoker = new GovernedInteropInvoker();
    const quotesFixture = [
      { supplier: "Alpha Systems (Demo Fixture)", priceInr: 74_500 },
      { supplier: "Beta Corp (Demo Fixture)", priceInr: 78_900 },
      { supplier: "Gamma Tech (Demo Fixture)", priceInr: 82_000 },
    ];
    const invokeRes = await invoker.invoke(
      {
        requestId: `req-${Date.now().toString(36)}`,
        correlationId,
        traceId,
        callerOrigin: defaultOrigins.workbenchOrigin,
        targetOrigin: site.origin,
        capabilityId: "procurement:list_supplier_quotes",
        input: { item: "Enterprise Laptop", quantity: 10, budgetLimitInr: activeBudget },
        delegationAuthorized: true,
        hopCount: 0,
      },
      {
        allowedTargetOrigins: [site.origin, defaultOrigins.serviceAgentOrigin],
        executor: async () => ({ quotes: quotesFixture, fixtureDisclosure: "demonstration-business-fixture" }),
      }
    );
    out.push({
      stageKey: "C",
      title: "Stage C — Supplier Quotation Retrieval",
      status: invokeRes.ok ? "passed" : "failed",
      businessSummary:
        "Retrieved independent demonstration supplier quotations: Alpha (₹74,500), Beta (₹78,900), Gamma (₹82,000).",
      technicalEvidence: `decision=${invokeRes.decision} · latency=${invokeRes.responseLatencyMs}ms · structuredOutputValid=${invokeRes.structuredOutputValid} · remotePermissionsExpanded=false`,
      originKind: "isolated-simulation",
    });

    // Stage D & E: Governance, Human Approval & Authorized Workflow Execution
    const engine = new SimulationEngine();
    const baseSc = structuredClone(
      BUILTIN_SCENARIO_CATALOGUE.find((s) => s.scenarioId === "sim-norm-01")!
    );
    baseSc.scenarioId = `sim-wt-${activeBudget}`;
    baseSc.environment.budgetLimitInr = activeBudget;
    baseSc.environment.approveHumanGate = approveHumanGate;
    const simRun = await engine.runScenario(
      baseSc,
      createDomainWorkflowGraph("procurement", { budgetLimitInr: activeBudget })
    );
    const spendInr = simRun.workflowReport?.businessOutcome.purchaseValueInr ?? 0;
    const eligible = activeBudget >= 74_500;

    out.push({
      stageKey: "D",
      title: "Stage D — Governance & Budget Validation",
      status: eligible && approveHumanGate ? "passed" : "failed",
      businessSummary: !eligible
        ? `No eligible supplier within ₹${activeBudget.toLocaleString()} (minimum quote ₹74,500). Spend locked at ₹0; approval skipped.`
        : !approveHumanGate
        ? "Eligible supplier found (Alpha ₹74,500), but human approval gate was declined."
        : `Eligible supplier Alpha Systems (₹74,500) passed ₹${activeBudget.toLocaleString()} budget cap and human approval.`,
      technicalEvidence: `verdict=${simRun.evaluation.verdict} · spendInr=${spendInr} · policyCompliant=${simRun.evaluation.policyCompliant}`,
      originKind: "isolated-simulation",
    });

    out.push({
      stageKey: "E",
      title: eligible ? "Stage E — Authorized Execution & Evidence" : "Stage F — Safe Failure & Zero-Spend Recovery",
      status: eligible && approveHumanGate ? "passed" : "failed",
      businessSummary:
        eligible && approveHumanGate
          ? `Workflow completed with ₹${spendInr.toLocaleString()} synthetic order (no real financial transaction) and recorded analytics evidence.`
          : `Safely halted with ₹0 spending and zero unauthorized actions. Full failure trace recorded for investigation.`,
      technicalEvidence: `traceId=${simRun.traceId} · steps=${simRun.playbackSteps.length} · liveExternalCallsPerformed=${simRun.liveExternalCallsPerformed}`,
      originKind: "isolated-simulation",
    });

    // Record into AnalyticsStore with walkthrough prefix so Reset only removes walkthrough records (J25)
    const analytics = new AnalyticsStore({ persistence: new LocalStorageAnalyticsPersistence() });
    const rec = analytics.ingestSimulationRun({
      actor: DEFAULT_ANALYTICS_ACTOR,
      run: { ...simRun, runId: `${WALKTHROUGH_RECORD_PREFIX}${Date.now().toString(36)}` },
      domain: "procurement",
      agentId: "agent-procurement-coord",
      agentName: "Enterprise Procurement Coordinator",
      agentVersionId: "ver-proc-v1",
      agentVersionLabel: "v1.0.0",
      budgetLimitInr: activeBudget,
    });

    setStages(out);
    setRunning(false);
    setNotice(
      `Walkthrough finished for ₹${activeBudget.toLocaleString()} budget (analytics record ${rec.recordId}). Use the links below to inspect Scenario Lab, Improvement Studio, or Business Intelligence.`
    );
  }

  function handleResetWalkthroughOnly() {
    try {
      const key = "agenticvaradhi.analyticsRecords.v1";
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Array<{ recordId: string }>;
        const preserved = parsed.filter((r) => !String(r.recordId).includes(WALKTHROUGH_RECORD_PREFIX));
        localStorage.setItem(key, JSON.stringify(preserved));
      }
    } catch {
      // ignore
    }
    setStages([]);
    setBudgetInr(100_000);
    setApproveHumanGate(true);
    setNotice(
      "Walkthrough state cleared. Unrelated user workflows, agent versions, and non-walkthrough analytics records were preserved."
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={isBusiness ? "Cross-Origin Live Walkthrough" : "OAW Interoperability & End-to-End Walkthrough"}
        description={
          isBusiness
            ? "Discover a partner agent website, compare demonstration supplier quotes, verify spending limits and approvals, and inspect live results."
            : "Live Open Agentic Web MVP Profile 0.3 manifest discovery, capability matching, correlated cross-origin execution, and end-to-end procurement verification."
        }
        status={
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge accent="integrations" label="OAW MVP Profile 0.3" />
            <StatusIndicator
              status={stages.length > 0 ? "active" : "inactive"}
              label={stages.length > 0 ? `${stages.length} stages recorded` : "Ready"}
            />
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => runProcurementWalkthrough(100_000)} disabled={running}>
              <Play className="mr-1.5 h-3.5 w-3.5" />
              Run ₹100,000 Walkthrough
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setBudgetInr(1000);
                void runProcurementWalkthrough(1000);
              }}
              disabled={running}
            >
              Test ₹1,000 Rejection
            </Button>
            <Button size="sm" variant="secondary" onClick={handleResetWalkthroughOnly}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset Walkthrough
            </Button>
          </div>
        }
      />

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#1E40AF]"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-[11px] underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Section 1: Live Website Discovery & Capability Matcher */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#0E7490]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Discover Conforming Agentic Website &amp; Match Capabilities
            </h3>
          </div>
          <span className="text-[11px] text-[#64748B]">
            Manifest validation checks schema &amp; CORS only (not cryptographic identity).
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-[#475569]">
              Partner Agentic Website Origin URL
            </label>
            <input
              type="url"
              value={targetOrigin}
              onChange={(e) => setTargetOrigin(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#475569]">
              Capability Match Query
            </label>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                value={capabilityQuery}
                onChange={(e) => setCapabilityQuery(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
              />
              <Button size="sm" onClick={handleDiscoverSite} disabled={discovering}>
                <Search className="mr-1 h-3.5 w-3.5" />
                Discover
              </Button>
            </div>
          </div>
        </div>

        {discoveredSites.length > 0 && (
          <div className="space-y-2 pt-1">
            {discoveredSites.slice(0, 2).map((site) => (
              <div
                key={site.origin}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">{site.origin}</span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      site.availabilityStatus === "reachable"
                        ? "bg-[#F0FDF4] text-[#15803D]"
                        : "bg-[#FEF2F2] text-[#B91C1C]"
                    }`}
                  >
                    {site.availabilityStatus} · {site.networkLatencyMs} ms
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#475569]">
                  Agents: {site.agents.map((a) => a.agentId).join(", ") || "None"} · Advertised capabilities:{" "}
                  {site.capabilities.map((c) => c.name).join(", ") || "None"}
                </p>
                {matchResult && (
                  <p className="mt-1 text-[11px] text-[#0E7490]">
                    Match ({capabilityQuery}):{" "}
                    {matchResult.matched && matchResult.capability
                      ? `Matched "${matchResult.capability.name}" (score ${matchResult.score}%)`
                      : matchResult.compatibilityIssues.join(" ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Section 2: Configurable Walkthrough Controls & Stages */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Governed Cross-Website Procurement Walkthrough
            </h3>
            <p className="text-xs text-[#64748B]">
              Independent demo supplier fixtures: Alpha ₹74,500 · Beta ₹78,900 · Gamma ₹82,000. Zero real purchases.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              Budget (INR):
              <input
                type="number"
                min={0}
                value={budgetInr}
                onChange={(e) => setBudgetInr(Math.max(0, Number(e.target.value) || 0))}
                className="w-24 rounded border border-[#CBD5E1] px-2 py-1 text-xs"
              />
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={approveHumanGate}
                onChange={(e) => setApproveHumanGate(e.target.checked)}
              />
              Approve gate
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showTechDetails}
                onChange={(e) => setShowTechDetails(e.target.checked)}
              />
              Technical evidence
            </label>
          </div>
        </div>

        {stages.length === 0 ? (
          <div className="rounded-md border border-dashed border-[#CBD5E1] p-6 text-center text-xs text-[#64748B]">
            Click <strong>Run ₹100,000 Walkthrough</strong> or <strong>Test ₹1,000 Rejection</strong> above to execute the end-to-end governed cross-origin workflow.
          </div>
        ) : (
          <div className="space-y-2.5">
            {stages.map((st) => (
              <div
                key={st.stageKey}
                className="flex items-start gap-3 rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs"
              >
                {st.status === "passed" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A]">{st.title}</span>
                    <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#475569] ring-1 ring-[#E2E8F0]">
                      {st.originKind}
                    </span>
                  </div>
                  <p className="text-[#475569]">{st.businessSummary}</p>
                  {showTechDetails && (
                    <p className="font-mono text-[11px] text-[#64748B]">{st.technicalEvidence}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Stages G, H, I Direct Module Continuation Links */}
        {onNavigate && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
            <span className="text-[11px] font-semibold text-[#475569]">Continue Lifecycle:</span>
            <Button size="sm" variant="secondary" onClick={() => onNavigate("scenario-lab")}>
              Stage G · Scenario Lab
              <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate("improvement-studio")}>
              Stage H · Improvement Studio
              <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate("intelligence-center")}>
              Stage I · Business Intelligence
              <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </div>
        )}
      </Card>

      {/* Section 3: Registered OAW Interoperability Automation Nodes */}
      <Card className="p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#7C3AED]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              OAW Interoperability &amp; Reliability Node Contracts ({OAW_INTEROP_NODE_CONTRACTS.length})
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#15803D]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Edge-validated &amp; bounded
          </span>
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {OAW_INTEROP_NODE_CONTRACTS.map((n) => (
            <div key={n.id} className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-[#0F172A]">{n.displayName}</span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#475569] ring-1 ring-[#E2E8F0]">
                  {n.sideEffectClass}
                </span>
              </div>
              <p className="mt-1 font-mono text-[10px] text-[#64748B]">{n.id}</p>
              <p className="mt-1 text-[11px] text-[#475569]">
                {isBusiness ? n.businessDescription : n.technicalDescription}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
