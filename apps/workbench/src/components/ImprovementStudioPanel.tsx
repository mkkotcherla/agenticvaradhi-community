import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FlaskConical,
  GitBranch,
  GitCompare,
  History,
  Layers,
  Lock,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Button,
  Card,
  CategoryBadge,
  CodeBlock,
  ErrorBanner,
  FeatureIcon,
  LifecycleStepper,
  PageHeader,
  StatusIndicator,
  type ExperienceMode,
  type NavSectionId,
} from "@agenticvaradhi/ui";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  type SimulationRunResult,
} from "@agenticvaradhi/simulation";
import type { WorkflowGraphModel } from "@agenticvaradhi/workflow-studio";
import {
  DEFAULT_APPROVAL_POLICY,
  DEFAULT_LOCAL_ACTOR,
  ENTERPRISE_APPROVAL_POLICY,
  IRREVERSIBLE_SIDE_EFFECT_NOTICE,
  LocalStorageVersionPersistence,
  analyzeExecutionEvidenceForImprovements,
  buildVersionLineageGraph,
  compareVersions,
  createSeededImprovementRegistry,
  evaluateVersionCandidate,
  generateStarterEvidenceRuns,
  runShadowEvaluation,
  type AgentWorkflowVersion,
  type ImprovementRecommendation,
  type InFlightExecutionRecord,
  type RollbackResult,
  type ShadowEvaluationResult,
  type VersionLifecycleState,
} from "@agenticvaradhi/improvement";

type StudioTab = "overview" | "versions" | "compare" | "governance";

const STATE_STYLE: Record<
  VersionLifecycleState,
  { bg: string; border: string; fg: string; label: string }
> = {
  active: { bg: "#EFF6FF", border: "#BFDBFE", fg: "#1D4ED8", label: "Active" },
  draft: { bg: "#F5F3FF", border: "#DDD6FE", fg: "#6D28D9", label: "Draft" },
  candidate: { bg: "#F5F3FF", border: "#C4B5FD", fg: "#7C3AED", label: "Candidate" },
  evaluated: { bg: "#F0FDFA", border: "#99F6E4", fg: "#0F766E", label: "Evaluated" },
  approved: { bg: "#F0FDF4", border: "#BBF7D0", fg: "#15803D", label: "Approved" },
  rejected: { bg: "#FEF2F2", border: "#FECACA", fg: "#B91C1C", label: "Rejected" },
  rolled_back: { bg: "#FEF2F2", border: "#FECACA", fg: "#B91C1C", label: "Rolled Back" },
  archived: { bg: "#F8FAFC", border: "#CBD5E1", fg: "#475569", label: "Archived" },
};

function VersionStatePill({ state }: { state: VersionLifecycleState }) {
  const s = STATE_STYLE[state];
  return (
    <span
      className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold"
      style={{ backgroundColor: s.bg, borderColor: s.border, color: s.fg }}
    >
      {s.label}
    </span>
  );
}

export function ImprovementStudioPanel({
  experienceMode,
  activeWorkflowGraph,
  onNavigate,
}: {
  experienceMode: ExperienceMode;
  activeWorkflowGraph: WorkflowGraphModel;
  onNavigate?: (section: NavSectionId) => void;
}) {
  const isBusiness = experienceMode === "business";

  const [registry] = useState(() =>
    createSeededImprovementRegistry(new LocalStorageVersionPersistence())
  );

  const [revision, setRevision] = useState(0);
  const [selectedAgentId, setSelectedAgentId] = useState<string>(() => {
    const ids = registry.listAgentIds(DEFAULT_LOCAL_ACTOR);
    return ids.includes("agent-procurement-coord")
      ? "agent-procurement-coord"
      : (ids[0] ?? "agent-procurement-coord");
  });
  const [activeTab, setActiveTab] = useState<StudioTab>("overview");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>("");
  const [evidenceRuns, setEvidenceRuns] = useState<SimulationRunResult[]>([]);

  useEffect(() => {
    let active = true;
    generateStarterEvidenceRuns()
      .then((runs) => {
        if (active) setEvidenceRuns(runs);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, []);
  const [shadowResults, setShadowResults] = useState<ShadowEvaluationResult[]>([]);
  const [inFlightRecords, setInFlightRecords] = useState<InFlightExecutionRecord[]>([]);
  const [lastRollback, setLastRollback] = useState<RollbackResult | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);
  const [reviewComment, setReviewComment] = useState(
    "Verified paired evaluation assertions and governance compliance."
  );
  const [rollbackReason, setRollbackReason] = useState(
    "Reverting to previously approved stable baseline after operational review."
  );
  const [canaryPct, setCanaryPct] = useState<number>(10);

  const refresh = () => setRevision((r) => r + 1);

  const agentIds = useMemo(
    () => registry.listAgentIds(DEFAULT_LOCAL_ACTOR),
    [registry, revision]
  );

  const versions = useMemo(
    () => registry.listVersions(DEFAULT_LOCAL_ACTOR, selectedAgentId),
    [registry, selectedAgentId, revision]
  );

  const activeVersion = useMemo(
    () => registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, selectedAgentId),
    [registry, selectedAgentId, revision]
  );

  const selectedCandidate = useMemo(() => {
    if (selectedCandidateId) {
      const found = versions.find((v) => v.versionId === selectedCandidateId);
      if (found) return found;
    }
    const nonActive = versions.filter((v) => v.versionId !== activeVersion?.versionId);
    return nonActive[nonActive.length - 1] ?? activeVersion ?? null;
  }, [versions, selectedCandidateId, activeVersion]);

  const approvalPolicy = useMemo(
    () => registry.getApprovalPolicy(),
    [registry, revision]
  );

  const recommendations = useMemo<ImprovementRecommendation[]>(() => {
    if (!activeVersion) return [];
    const domainRuns = evidenceRuns.filter(
      (r) =>
        r.workflowId === activeVersion.config.workflowGraph.id ||
        r.scenarioId.includes("budget") && activeVersion.config.agentDefinition.domain === "procurement"
    );
    return analyzeExecutionEvidenceForImprovements({
      version: activeVersion,
      simulationRuns: domainRuns,
    });
  }, [activeVersion, evidenceRuns]);

  const comparisonDiff = useMemo(() => {
    if (!activeVersion || !selectedCandidate) return null;
    return compareVersions(activeVersion, selectedCandidate);
  }, [activeVersion, selectedCandidate]);

  const lineageGraph = useMemo(() => buildVersionLineageGraph(versions), [versions]);

  const promotionGate = useMemo(() => {
    if (!selectedCandidate || selectedCandidate.versionId === activeVersion?.versionId) {
      return null;
    }
    return registry.evaluatePromotionGate(
      DEFAULT_LOCAL_ACTOR,
      selectedCandidate.versionId
    );
  }, [registry, selectedCandidate, activeVersion, revision]);

  const pendingApprovalsCount = useMemo(
    () =>
      versions.filter((v) =>
        v.approvalHistory.some((a) => a.decision === "pending")
      ).length,
    [versions]
  );

  const candidateCount = useMemo(
    () =>
      versions.filter((v) =>
        ["draft", "candidate", "evaluated", "approved"].includes(v.state)
      ).length,
    [versions]
  );

  const latestEval =
    selectedCandidate?.evaluationEvidence[
      selectedCandidate.evaluationEvidence.length - 1
    ] ?? null;

  const rollbackTargets = useMemo(
    () =>
      versions.filter(
        (v) =>
          v.versionId !== activeVersion?.versionId &&
          (v.state === "archived" || v.state === "approved" || v.state === "rolled_back")
      ),
    [versions, activeVersion]
  );

  // ─── Actions ───────────────────────────────────────────────────────────────

  function handleCloneActive() {
    if (!activeVersion) return;
    try {
      const draft = registry.cloneVersionAsDraft({
        actor: DEFAULT_LOCAL_ACTOR,
        sourceVersionId: activeVersion.versionId,
        changeSummary: `Candidate cloned from ${activeVersion.versionLabel}`,
      });
      setSelectedCandidateId(draft.versionId);
      setActiveTab("versions");
      setFeedbackBanner({
        tone: "success",
        message: `Created draft ${draft.versionLabel} from active ${activeVersion.versionLabel}. Active version remains untouched.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handleApplyRecommendation(rec: ImprovementRecommendation) {
    if (!activeVersion) return;
    try {
      const draft = registry.cloneVersionAsDraft({
        actor: DEFAULT_LOCAL_ACTOR,
        sourceVersionId: activeVersion.versionId,
        changeSummary: `Draft for: ${rec.title}`,
        businessObjective: rec.expectedBenefit,
      });
      const updated = registry.applyRecommendationToDraft({
        actor: DEFAULT_LOCAL_ACTOR,
        draftVersionId: draft.versionId,
        recommendation: rec,
      });
      setSelectedCandidateId(updated.versionId);
      setActiveTab("compare");
      setFeedbackBanner({
        tone: "success",
        message: `Applied "${rec.title}" to new draft ${updated.versionLabel}. Active ${activeVersion.versionLabel} was NOT modified.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handleImportCustomWorkflowAsAgent() {
    const customAgentId = `agent-custom-${activeWorkflowGraph.id.slice(0, 14)}`;
    try {
      const existing = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, customAgentId);
      if (existing) {
        setSelectedAgentId(customAgentId);
        setSelectedCandidateId(existing.versionId);
        setFeedbackBanner({
          tone: "info",
          message: `Switched to existing versioned custom workflow agent "${customAgentId}".`,
        });
        return;
      }
      const created = registry.createInitialActiveVersion({
        actor: DEFAULT_LOCAL_ACTOR,
        versionLabel: "v1.0.0",
        changeSummary: `Registered custom workflow "${activeWorkflowGraph.name}"`,
        businessObjective: "Evaluate and govern custom developer workflow changes.",
        config: {
          agentDefinition: {
            agentId: customAgentId,
            displayName: activeWorkflowGraph.name,
            description: activeWorkflowGraph.description || "Custom user-authored workflow agent.",
            domain: "procurement",
            role: "custom-workflow-agent",
            systemInstructions:
              "Execute custom workflow nodes safely with mandatory governance checks.",
            promptTemplate: "Run custom workflow {{workflowName}}.",
            temperature: 0.1,
            maxTokens: 1024,
          },
          workflowGraph: activeWorkflowGraph,
          modelConfig: {
            providerId: "openrouter-free",
            modelId: "google/gemma-4-31b-it:free",
            fallbackModelId: "deterministic-local",
            maxLatencyMs: 4000,
            maxRetries: 2,
            deterministicFallback: true,
          },
          toolPermissions: {
            allowedCapabilities: ["workflow:execute"],
            maxDelegationDepth: 1,
            requireApprovalForWrite: true,
            requireApprovalAboveInr: 50_000,
          },
          contextBindings: {
            knowledgeSources: ["workspace-context"],
            maxContextAgeMs: 1_800_000,
            sensitivityFloor: "internal",
          },
          memoryConfig: {
            enabled: true,
            retentionPolicy: "session",
            maxEntries: 50,
            redactionEnabled: true,
          },
          governancePolicies: {
            policyPackId: "policy-custom-default",
            requireHumanApproval: true,
            allowExternalNetwork: false,
            blockPromptInjection: true,
            enforceBudgetCap: true,
          },
          executionBudgets: {
            spendingLimitInr: 80_000,
            maxSteps: 20,
            maxDurationMs: 12_000,
            maxToolCalls: 10,
          },
          evaluationCriteria: {
            datasetId: "ds-custom",
            minPassRatePct: 80,
            minAssertionPassRatePct: 85,
            maxSimulatedLatencyMs: 5000,
            requireZeroSafetyRegressions: true,
            requiredScenarioIds: ["sim-norm-01"],
          },
        },
      });
      setSelectedAgentId(created.agentId);
      setSelectedCandidateId(created.versionId);
      setFeedbackBanner({
        tone: "success",
        message: `Registered custom workflow "${activeWorkflowGraph.name}" as ${created.versionLabel}.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handleUpdateDraftField(
    updater: (cfg: AgentWorkflowVersion["config"]) => AgentWorkflowVersion["config"],
    summary: string
  ) {
    if (!selectedCandidate) return;
    try {
      registry.updateDraftConfiguration({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: selectedCandidate.versionId,
        updater,
        changeSummary: summary,
      });
      setFeedbackBanner({ tone: "success", message: `Draft updated: ${summary}` });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handleSubmitCandidate() {
    if (!selectedCandidate) return;
    try {
      const frozen = registry.submitDraftAsCandidate({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: selectedCandidate.versionId,
      });
      setFeedbackBanner({
        tone: "success",
        message: `Frozen immutable candidate ${frozen.versionLabel} (${frozen.canonicalHash.slice(0, 18)}).`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  async function handleRunPairedEvaluation() {
    if (!activeVersion || !selectedCandidate) return;
    try {
      let target = selectedCandidate;
      if (target.state === "draft") {
        target = registry.submitDraftAsCandidate({
          actor: DEFAULT_LOCAL_ACTOR,
          versionId: target.versionId,
        });
      }
      const domainScenarios = BUILTIN_SCENARIO_CATALOGUE.filter(
        (s) => s.domain === target.config.agentDefinition.domain
      ).slice(0, 3);
      const result = await evaluateVersionCandidate({
        baseline: activeVersion,
        candidate: target,
        scenarios: domainScenarios,
        seed: 42,
        suiteType: "paired-comparison",
        evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
      });
      registry.attachEvaluationEvidence({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: target.versionId,
        evidence: result.evidence,
      });
      setFeedbackBanner({
        tone: result.evidence.verdict === "PASS" ? "success" : "info",
        message: `Paired evaluation finished: ${result.evidence.verdict} (${result.evidence.comparisonClassification}) — Candidate ${result.candidatePassRatePct}% vs Baseline ${result.baselinePassRatePct}%.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  async function handleRunShadowEvaluation() {
    if (!activeVersion || !selectedCandidate) return;
    const sc =
      BUILTIN_SCENARIO_CATALOGUE.find(
        (s) => s.domain === activeVersion.config.agentDefinition.domain
      ) ?? BUILTIN_SCENARIO_CATALOGUE[0];
    const shadow = await runShadowEvaluation({
      baseline: activeVersion,
      candidate: selectedCandidate,
      scenario: sc,
      seed: 101,
      canarySharePctSimulated: canaryPct,
    });
    setShadowResults((prev) => [shadow, ...prev].slice(0, 6));
    setFeedbackBanner({
      tone: "info",
      message: `Isolated shadow run ${shadow.shadowRunId} completed (0 external side effects, ${canaryPct}% local-only canary simulation).`,
    });
  }

  function handleRequestApproval() {
    if (!selectedCandidate) return;
    try {
      registry.requestApproval({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: selectedCandidate.versionId,
        comment: reviewComment,
      });
      setFeedbackBanner({
        tone: "info",
        message: `Approval requested for ${selectedCandidate.versionLabel}.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handleApprovalDecision(decision: "approved" | "rejected") {
    if (!selectedCandidate) return;
    try {
      registry.submitApprovalDecision({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: selectedCandidate.versionId,
        decision,
        comment: reviewComment,
      });
      setFeedbackBanner({
        tone: decision === "approved" ? "success" : "info",
        message: `Candidate ${selectedCandidate.versionLabel} marked ${decision.toUpperCase()}.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handlePromote() {
    if (!activeVersion || !selectedCandidate) return;
    try {
      const res = registry.promoteCandidate({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: selectedCandidate.versionId,
        expectedActiveVersionId: activeVersion.versionId,
      });
      setFeedbackBanner({
        tone: "success",
        message: `Atomically promoted ${res.activeVersion.versionLabel} to Active. Existing in-flight runs remain pinned to ${activeVersion.versionLabel}.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handleStartInFlightDemo() {
    if (!activeVersion) return;
    const rec = registry.startInFlightExecution(DEFAULT_LOCAL_ACTOR, selectedAgentId);
    setInFlightRecords((prev) => [rec, ...prev].slice(0, 5));
    setFeedbackBanner({
      tone: "info",
      message: `Started in-flight execution ${rec.executionId} pinned to ${rec.versionLabel}.`,
    });
  }

  function handleRollback(targetVersionId: string) {
    if (!activeVersion) return;
    try {
      const res = registry.rollbackActiveVersion({
        actor: DEFAULT_LOCAL_ACTOR,
        agentId: selectedAgentId,
        targetVersionId,
        reason: rollbackReason,
        expectedActiveVersionId: activeVersion.versionId,
      });
      setLastRollback(res);
      setFeedbackBanner({
        tone: "success",
        message: `Governed rollback complete: restored ${res.activeVersion.versionLabel} as Active. Prior version preserved as rolled_back.`,
      });
      refresh();
    } catch (err) {
      setFeedbackBanner({ tone: "error", message: (err as Error).message });
    }
  }

  function handleExportJson() {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        agentId: selectedAgentId,
        activeVersion,
        selectedCandidate,
        comparisonDiff,
        shadowResults,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `agenticvaradhi-improvement-${selectedAgentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={isBusiness ? "Improve & Approve Agents" : "Governed Agent Improvement Studio"}
        description={
          isBusiness
            ? "Review evidence-backed improvement opportunities, compare proposed updates safely, approve changes, or roll back with full audit history."
            : "Immutable version registry, deterministic improvement rules, paired evaluation & shadow runs, policy-gated atomic promotion, and non-destructive rollback."
        }
        status={
          <div className="flex flex-wrap items-center gap-2">
            <CategoryBadge accent="approvals" label="Governed Lifecycle" />
            {activeVersion && (
              <StatusIndicator status="active" label={`Active ${activeVersion.versionLabel}`} />
            )}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={handleImportCustomWorkflowAsAgent}>
              <Layers className="mr-1.5 h-3.5 w-3.5" />
              Import Studio Workflow
            </Button>
            <Button size="sm" onClick={handleCloneActive} disabled={!activeVersion}>
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              {isBusiness ? "Create Draft Copy" : "Clone Active as Draft"}
            </Button>
          </div>
        }
      />

      <LifecycleStepper
        activeStageId="improve"
        businessMode={isBusiness}
        onSelectStage={onNavigate}
      />

      {feedbackBanner && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
            feedbackBanner.tone === "error"
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
              : feedbackBanner.tone === "success"
              ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
              : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
          }`}
        >
          <span>{feedbackBanner.message}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-[11px] font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Agent Selector + Compact 2-col Mobile / 4-col Desktop KPI Grid */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="improvement-agent-select"
            className="text-xs font-semibold text-[#334155]"
          >
            {isBusiness ? "Managed Agent:" : "Versioned Agent:"}
          </label>
          <select
            id="improvement-agent-select"
            value={selectedAgentId}
            onChange={(e) => {
              setSelectedAgentId(e.target.value);
              setSelectedCandidateId("");
            }}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A]"
          >
            {agentIds.map((id) => {
              const v = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, id);
              return (
                <option key={id} value={id}>
                  {v ? `${v.config.agentDefinition.displayName} (${v.versionLabel})` : id}
                </option>
              );
            })}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
          <Lock className="h-3.5 w-3.5 text-[#4338CA]" />
          <span>
            Published versions are immutable. Configuration changes never auto-retrain models or mutate active runs.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">Active Version</span>
            <FeatureIcon accent="workflows" icon={GitBranch} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#0F172A]">
            {activeVersion?.versionLabel ?? "None"}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
            {activeVersion ? activeVersion.canonicalHash.slice(0, 18) : "No active baseline"}
          </p>
        </Card>

        <Card className="p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">
              {isBusiness ? "Improvement Ideas" : "Opportunities"}
            </span>
            <FeatureIcon accent="aiAssistants" icon={Sparkles} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#7C3AED]">{recommendations.length}</p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Rule-derived from recorded traces
          </p>
        </Card>

        <Card className="p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">
              {isBusiness ? "Drafts & Reviews" : "Candidates / Pending"}
            </span>
            <FeatureIcon accent="approvals" icon={Clock} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#A16207]">
            {candidateCount} / {pendingApprovalsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {versions.length} total immutable versions
          </p>
        </Card>

        <Card className="p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#64748B]">Latest Eval Score</span>
            <FeatureIcon accent="evaluation" icon={FlaskConical} size="sm" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-[#0F766E]">
            {latestEval ? `${latestEval.taskCompletionRatePct}%` : "Not Run"}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {latestEval
              ? `${latestEval.verdict} · ${latestEval.comparisonClassification}`
              : "Run paired evaluation to verify"}
          </p>
        </Card>
      </div>

      {/* Sub-Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Improvement Studio sections"
        className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0] pb-2"
      >
        {(
          [
            {
              id: "overview",
              label: isBusiness ? "1. Opportunities & Health" : "Opportunities & Health",
              icon: Sparkles,
            },
            {
              id: "versions",
              label: isBusiness ? "2. Versions & Drafts" : "Versions & Lineage",
              icon: GitBranch,
            },
            {
              id: "compare",
              label: isBusiness ? "3. Compare & Test" : "Compare, Eval & Shadow",
              icon: GitCompare,
            },
            {
              id: "governance",
              label: isBusiness ? "4. Approve & Rollback" : "Approve, Promote & Rollback",
              icon: ShieldCheck,
            },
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

      {/* TAB 1: Overview & Deterministic Improvement Opportunities */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Evidence-Backed Improvement Opportunities
              </h3>
              <p className="text-xs text-[#64748B]">
                Generated by deterministic rules from real recorded traces and configuration bounds. Model-assisted suggestions remain disabled without an active provider.
              </p>
            </div>
            <CategoryBadge accent="aiAssistants" label="Deterministic Rules" />
          </div>

          {recommendations.length === 0 ? (
            <Card className="p-5 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#15803D]" />
              <p className="mt-2 text-sm font-semibold text-[#0F172A]">
                No immediate rule-based issues detected for {activeVersion?.versionLabel}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                You can still clone the active version to test prompt, model, or policy improvements safely.
              </p>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {recommendations.map((rec) => (
                <Card key={rec.recommendationId} className="flex flex-col justify-between p-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          rec.severity === "high" || rec.severity === "critical"
                            ? "bg-[#FEF2F2] text-[#B91C1C]"
                            : rec.severity === "medium"
                            ? "bg-[#FEFCE8] text-[#A16207]"
                            : "bg-[#F8FAFC] text-[#475569]"
                        }`}
                      >
                        {rec.severity.toUpperCase()} · {rec.origin}
                      </span>
                      <span className="text-[11px] text-[#64748B]">{rec.category}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-[#0F172A]">{rec.title}</h4>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      <strong className="text-[#0F172A]">Observed:</strong> {rec.observedProblem}
                    </p>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      <strong className="text-[#0F172A]">Expected Benefit:</strong> {rec.expectedBenefit}
                    </p>
                    <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#334155]">
                      <p className="font-semibold text-[#0F172A]">Proposed Config Changes:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4">
                        {rec.proposedPatches.map((p) => (
                          <li key={p.fieldPath}>
                            <code>{p.fieldPath}</code>: {p.description}
                          </li>
                        ))}
                      </ul>
                    </div>
                    {rec.supportingTraceIds.length > 0 && (
                      <p className="text-[11px] text-[#64748B]">
                        Evidence traces: <code>{rec.supportingTraceIds.join(", ")}</code>
                      </p>
                    )}
                    <p className="text-[11px] text-[#B45309]">
                      Risk: {rec.potentialRisks.join(" ")}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                    <span className="text-[11px] text-[#64748B]">
                      {rec.approvalRequirement}
                    </span>
                    <Button size="sm" onClick={() => handleApplyRecommendation(rec)}>
                      Apply to New Draft
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Immutable Versions, Lineage Graph & Draft Editor */}
      {activeTab === "versions" && (
        <div className="space-y-4">
          {/* Interactive SVG Lineage Graph */}
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Version Lineage Graph
                </h3>
                <p className="text-xs text-[#64748B]">
                  Click any version node to inspect or select it as the active comparison candidate.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 text-[#1D4ED8]">
                  <span className="h-2 w-2 rounded-full bg-[#2563EB]" /> Active
                </span>
                <span className="inline-flex items-center gap-1 text-[#7C3AED]">
                  <span className="h-2 w-2 rounded-full bg-[#7C3AED]" /> Candidate/Draft
                </span>
                <span className="inline-flex items-center gap-1 text-[#0F766E]">
                  <span className="h-2 w-2 rounded-full bg-[#0F766E]" /> Evaluated
                </span>
                <span className="inline-flex items-center gap-1 text-[#15803D]">
                  <span className="h-2 w-2 rounded-full bg-[#15803D]" /> Approved
                </span>
                <span className="inline-flex items-center gap-1 text-[#B91C1C]">
                  <span className="h-2 w-2 rounded-full bg-[#B91C1C]" /> Rejected/Rolled Back
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <svg
                width={Math.max(460, lineageGraph.nodes.length * 175)}
                height={110}
                className="block"
                role="img"
                aria-label="Agent version lineage graph"
              >
                {lineageGraph.edges.map((edge) => {
                  const fromIdx = lineageGraph.nodes.findIndex((n) => n.versionId === edge.from);
                  const toIdx = lineageGraph.nodes.findIndex((n) => n.versionId === edge.to);
                  if (fromIdx < 0 || toIdx < 0) return null;
                  const x1 = fromIdx * 170 + 148;
                  const x2 = toIdx * 170 + 16;
                  return (
                    <line
                      key={`${edge.from}-${edge.to}`}
                      x1={x1}
                      y1={52}
                      x2={x2}
                      y2={52}
                      stroke="#94A3B8"
                      strokeWidth={2}
                    />
                  );
                })}
                {lineageGraph.nodes.map((node, idx) => {
                  const st = STATE_STYLE[node.state];
                  const isSelected = selectedCandidate?.versionId === node.versionId;
                  const x = idx * 170 + 16;
                  return (
                    <g
                      key={node.versionId}
                      transform={`translate(${x}, 18)`}
                      onClick={() => setSelectedCandidateId(node.versionId)}
                      className="cursor-pointer"
                    >
                      <rect
                        width={132}
                        height={68}
                        rx={8}
                        fill={st.bg}
                        stroke={isSelected ? "#0F172A" : st.border}
                        strokeWidth={isSelected ? 2 : 1.25}
                      />
                      <text x={10} y={24} fontSize={12} fontWeight={700} fill="#0F172A">
                        {node.versionLabel}
                      </text>
                      <text x={10} y={42} fontSize={10} fontWeight={600} fill={st.fg}>
                        {st.label}
                      </text>
                      <text x={10} y={58} fontSize={9} fill="#64748B">
                        {node.canonicalHash.slice(0, 14)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Version List */}
            <Card className="p-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Registered Versions ({versions.length})
              </h3>
              <div className="mt-3 space-y-2">
                {versions.map((v) => (
                  <div
                    key={v.versionId}
                    className={`flex items-start justify-between gap-2 rounded-lg border p-3 ${
                      selectedCandidate?.versionId === v.versionId
                        ? "border-[#2563EB] bg-[#F8FAFC]"
                        : "border-[#E2E8F0] bg-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCandidateId(v.versionId)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {v.versionLabel}
                        </span>
                        <VersionStatePill state={v.state} />
                      </div>
                      <p className="mt-1 text-xs text-[#475569]">{v.changeSummary}</p>
                      {!isBusiness && (
                        <p className="mt-1 font-mono text-[10px] text-[#64748B]">
                          {v.versionId} · {v.canonicalHash.slice(0, 22)}
                        </p>
                      )}
                    </button>
                    {v.state === "draft" && (
                      <button
                        type="button"
                        onClick={() => {
                          registry.discardDraft(DEFAULT_LOCAL_ACTOR, v.versionId);
                          setSelectedCandidateId("");
                          refresh();
                        }}
                        aria-label={`Discard draft ${v.versionLabel}`}
                        className="rounded p-1 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            {/* Draft Configuration Editor */}
            <Card className="p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {selectedCandidate?.state === "draft"
                    ? `Edit Draft: ${selectedCandidate.versionLabel}`
                    : `Inspect Immutable Version: ${selectedCandidate?.versionLabel ?? "None"}`}
                </h3>
                {selectedCandidate && <VersionStatePill state={selectedCandidate.state} />}
              </div>

              {selectedCandidate && (
                <div className="mt-3 space-y-3 text-xs">
                  {selectedCandidate.state !== "draft" && (
                    <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#475569]">
                      <Lock className="mr-1 inline h-3.5 w-3.5 text-[#4338CA]" />
                      This version is immutable. Clone it to create a new editable draft.
                    </div>
                  )}

                  <div>
                    <label className="block font-medium text-[#334155]">
                      System Instructions
                    </label>
                    <textarea
                      rows={3}
                      disabled={selectedCandidate.state !== "draft"}
                      value={selectedCandidate.config.agentDefinition.systemInstructions}
                      onChange={(e) =>
                        handleUpdateDraftField(
                          (cfg) => ({
                            ...cfg,
                            agentDefinition: {
                              ...cfg.agentDefinition,
                              systemInstructions: e.target.value,
                            },
                          }),
                          "Updated system instructions"
                        )
                      }
                      className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white p-2 text-xs text-[#0F172A] disabled:bg-[#F8FAFC]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-[#334155]">
                        Spending Limit (INR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={selectedCandidate.state !== "draft"}
                        value={selectedCandidate.config.executionBudgets.spendingLimitInr}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isFinite(val) || val < 0) return;
                          handleUpdateDraftField(
                            (cfg) => ({
                              ...cfg,
                              executionBudgets: {
                                ...cfg.executionBudgets,
                                spendingLimitInr: val,
                              },
                            }),
                            `Set spending limit to ₹${val.toLocaleString()}`
                          );
                        }}
                        className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs disabled:bg-[#F8FAFC]"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[#334155]">
                        Max Retries
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        disabled={selectedCandidate.state !== "draft"}
                        value={selectedCandidate.config.modelConfig.maxRetries}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isFinite(val) || val < 0) return;
                          handleUpdateDraftField(
                            (cfg) => ({
                              ...cfg,
                              modelConfig: { ...cfg.modelConfig, maxRetries: val },
                            }),
                            `Set max retries to ${val}`
                          );
                        }}
                        className="mt-1 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs disabled:bg-[#F8FAFC]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-[#334155]">
                      <input
                        type="checkbox"
                        disabled={selectedCandidate.state !== "draft"}
                        checked={selectedCandidate.config.modelConfig.deterministicFallback}
                        onChange={(e) =>
                          handleUpdateDraftField(
                            (cfg) => ({
                              ...cfg,
                              modelConfig: {
                                ...cfg.modelConfig,
                                deterministicFallback: e.target.checked,
                              },
                            }),
                            `${e.target.checked ? "Enabled" : "Disabled"} deterministic fallback`
                          )
                        }
                      />
                      Deterministic fallback
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs text-[#334155]">
                      <input
                        type="checkbox"
                        disabled={selectedCandidate.state !== "draft"}
                        checked={selectedCandidate.config.governancePolicies.requireHumanApproval}
                        onChange={(e) =>
                          handleUpdateDraftField(
                            (cfg) => ({
                              ...cfg,
                              governancePolicies: {
                                ...cfg.governancePolicies,
                                requireHumanApproval: e.target.checked,
                              },
                            }),
                            `${e.target.checked ? "Enabled" : "Disabled"} human approval gate`
                          )
                        }
                      />
                      Require human approval
                    </label>
                  </div>

                  {selectedCandidate.state === "draft" && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
                      <Button size="sm" onClick={handleSubmitCandidate}>
                        Freeze as Immutable Candidate
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          registry.restoreDraftSectionFromParent({
                            actor: DEFAULT_LOCAL_ACTOR,
                            draftVersionId: selectedCandidate.versionId,
                            section: "governancePolicies",
                          });
                          refresh();
                        }}
                      >
                        Restore Governance Section
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: Side-by-Side Comparison, Independent Paired Evaluation & Isolated Shadow Run */}
      {activeTab === "compare" && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Baseline vs. Candidate Comparison
                </h3>
                <p className="text-xs text-[#64748B]">
                  Baseline: <strong>{activeVersion?.versionLabel}</strong> vs. Candidate:{" "}
                  <strong>{selectedCandidate?.versionLabel}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={handleRunPairedEvaluation}>
                  <Play className="mr-1.5 h-3.5 w-3.5" />
                  Run Paired Evaluation
                </Button>
                <Button size="sm" variant="secondary" onClick={handleRunShadowEvaluation}>
                  <FlaskConical className="mr-1.5 h-3.5 w-3.5" />
                  Run Isolated Shadow ({canaryPct}% local sim)
                </Button>
              </div>
            </div>

            {comparisonDiff && comparisonDiff.permissionExpansions.length > 0 && (
              <div className="mt-3">
                <ErrorBanner
                  title="Permission or Governance Expansion Detected"
                  message={comparisonDiff.permissionExpansions
                    .map((p) => p.detail)
                    .join(" ")}
                />
              </div>
            )}

            {/* Field-Level Configuration Diff */}
            <div className="mt-4">
              <h4 className="text-xs font-semibold text-[#334155]">
                Configuration &amp; Workflow Differences ({comparisonDiff?.fieldDiffs.length ?? 0})
              </h4>
              {!comparisonDiff || comparisonDiff.identical ? (
                <p className="mt-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
                  Baseline and candidate share an identical canonical configuration hash. Identical configurations will report <strong>UNCHANGED / INCONCLUSIVE</strong> with zero fabricated improvement.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto rounded-md border border-[#E2E8F0]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[11px] text-[#475569]">
                      <tr>
                        <th className="px-3 py-2">Field</th>
                        <th className="px-3 py-2">Change</th>
                        <th className="px-3 py-2">Baseline</th>
                        <th className="px-3 py-2">Candidate</th>
                        <th className="px-3 py-2">Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {comparisonDiff.fieldDiffs.map((d) => (
                        <tr key={d.path}>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#0F172A]">
                            {d.path}
                          </td>
                          <td className="px-3 py-2 uppercase text-[10px] font-semibold text-[#7C3AED]">
                            {d.changeType}
                          </td>
                          <td className="max-w-[200px] truncate px-3 py-2 text-[#64748B]">
                            {JSON.stringify(d.baselineValue)}
                          </td>
                          <td className="max-w-[200px] truncate px-3 py-2 font-medium text-[#0F172A]">
                            {JSON.stringify(d.candidateValue)}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                d.riskImpact === "high"
                                  ? "bg-[#FEF2F2] text-[#B91C1C]"
                                  : d.riskImpact === "medium"
                                  ? "bg-[#FEFCE8] text-[#A16207]"
                                  : "bg-[#F8FAFC] text-[#475569]"
                              }`}
                            >
                              {d.riskImpact}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>

          {/* Latest Paired Evaluation Evidence with Explicit Metric Origin Labels */}
          {latestEval && (
            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    Independent Evaluation Evidence ({latestEval.evidenceId})
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Verdict: <strong>{latestEval.verdict}</strong> · Classification:{" "}
                    <strong>{latestEval.comparisonClassification}</strong> · Seed:{" "}
                    <code>{latestEval.seed}</code>
                  </p>
                </div>
                <span
                  className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                    latestEval.verdict === "PASS"
                      ? "bg-[#F0FDF4] text-[#15803D]"
                      : latestEval.verdict === "FAIL"
                      ? "bg-[#FEF2F2] text-[#B91C1C]"
                      : "bg-[#FEFCE8] text-[#A16207]"
                  }`}
                >
                  {latestEval.verdict}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-4">
                {latestEval.metrics.map((m) => (
                  <div
                    key={m.metricId}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-[#64748B]">{m.label}</span>
                      <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#475569] ring-1 ring-[#E2E8F0]">
                        {m.origin}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-[#0F172A]">
                      {m.value === null ? "Unavailable" : `${m.value} ${m.unit}`}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-1.5">
                <h4 className="text-xs font-semibold text-[#334155]">
                  Mandatory &amp; Quality Assertions
                </h4>
                {latestEval.assertions.map((a) => (
                  <div
                    key={a.assertionId}
                    className="flex items-start gap-2 rounded-md border border-[#E2E8F0] px-3 py-2 text-xs"
                  >
                    {a.passed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B91C1C]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-[#0F172A]">{a.label}</span>{" "}
                      {a.mandatory && (
                        <span className="text-[10px] font-semibold text-[#B91C1C]">
                          (MANDATORY)
                        </span>
                      )}
                      <p className="text-[11px] text-[#64748B]">{a.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Isolated Shadow Evaluation History */}
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Isolated Shadow Evaluation &amp; Local Canary Simulation
                </h3>
                <p className="text-xs text-[#64748B]">
                  Runs baseline and candidate on sanitized equivalent inputs with 0 production side effects (local simulation only; no live production traffic splitting).
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#334155]">
                Simulated Canary %:
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={canaryPct}
                  onChange={(e) => setCanaryPct(Math.max(1, Math.min(50, Number(e.target.value) || 10)))}
                  className="w-16 rounded border border-[#CBD5E1] px-2 py-1 text-xs"
                />
              </label>
            </div>
            {shadowResults.length === 0 ? (
              <p className="mt-3 text-xs text-[#64748B]">
                No shadow runs executed yet. Click &ldquo;Run Isolated Shadow&rdquo; above.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {shadowResults.map((sh) => (
                  <div
                    key={sh.shadowRunId}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A]">
                        {sh.shadowRunId} · {sh.divergenceSummary}
                      </span>
                      <span className="text-[11px] text-[#15803D]">
                        Side Effects: {sh.externalSideEffectsCount} · Local Sim Only
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      Baseline: {sh.baselineVerdict} ({sh.baselineMeasuredMs} ms measured / {sh.baselineSimulatedMs} ms simulated) · Candidate: {sh.candidateVerdict} ({sh.candidateMeasuredMs} ms measured / {sh.candidateSimulatedMs} ms simulated)
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: Governed Approval, Atomic Promotion, In-Flight Pinning & Safe Rollback */}
      {activeTab === "governance" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Approval & Promotion Card */}
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Approval Inbox &amp; Promotion Gate
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    registry.setApprovalPolicy(
                      approvalPolicy.singleDeveloperLocalMode
                        ? ENTERPRISE_APPROVAL_POLICY
                        : DEFAULT_APPROVAL_POLICY
                    );
                    refresh();
                  }}
                  className="rounded-md border border-[#CBD5E1] px-2 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                >
                  Policy:{" "}
                  {approvalPolicy.singleDeveloperLocalMode
                    ? "Local Single-Developer"
                    : "Enterprise SoD"}
                </button>
              </div>

              <p className="text-[11px] text-[#64748B]">
                {approvalPolicy.singleDeveloperLocalMode
                  ? "Running in Single-Developer Local Mode (explicitly disclosed; does not simulate independent enterprise reviewers)."
                  : "Enterprise Separation-of-Duties Policy active: candidate authors cannot approve their own versions."}
              </p>

              {promotionGate && (
                <div
                  className={`rounded-md border p-3 text-xs ${
                    promotionGate.allowed
                      ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                      : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                  }`}
                >
                  <p className="font-semibold">
                    Promotion Gate: {promotionGate.allowed ? "READY TO PROMOTE" : "BLOCKED"}
                  </p>
                  {promotionGate.blockingReasons.length > 0 && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px]">
                      {promotionGate.blockingReasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#334155]">
                  Reviewer Comment
                </label>
                <input
                  type="text"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={handleRequestApproval}>
                  Request Approval
                </Button>
                <Button size="sm" onClick={() => handleApprovalDecision("approved")}>
                  <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleApprovalDecision("rejected")}
                >
                  <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
                  Reject
                </Button>
                <Button
                  size="sm"
                  onClick={handlePromote}
                  disabled={!promotionGate?.allowed}
                >
                  Promote Atomically
                </Button>
              </div>
            </Card>

            {/* Governed Non-Destructive Rollback & In-Flight Pinning */}
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Safe Rollback &amp; In-Flight Pinning
                </h3>
                <Button size="sm" variant="secondary" onClick={handleStartInFlightDemo}>
                  Start Pinned Run
                </Button>
              </div>

              <div className="rounded-md border border-[#FDE68A] bg-[#FEFCE8] p-2.5 text-[11px] text-[#92400E]">
                <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                {IRREVERSIBLE_SIDE_EFFECT_NOTICE}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155]">
                  Rollback Reason
                </label>
                <input
                  type="text"
                  value={rollbackReason}
                  onChange={(e) => setRollbackReason(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-2.5 py-1.5 text-xs"
                />
              </div>

              {rollbackTargets.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  No prior approved/archived versions available to roll back to yet. Promote a candidate first to enable governed rollback.
                </p>
              ) : (
                <div className="space-y-2">
                  {rollbackTargets.map((t) => (
                    <div
                      key={t.versionId}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] p-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#0F172A]">{t.versionLabel}</span>{" "}
                        <VersionStatePill state={t.state} />
                        <p className="text-[11px] text-[#64748B]">{t.changeSummary}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleRollback(t.versionId)}
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        Roll Back
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {lastRollback && (
                <div className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] p-2.5 text-[11px] text-[#166534]">
                  <p className="font-semibold">
                    Restored {lastRollback.activeVersion.versionLabel}. Compensation Guidance:
                  </p>
                  <ul className="mt-1 list-disc pl-4">
                    {lastRollback.compensationGuidance.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                </div>
              )}

              {inFlightRecords.length > 0 && (
                <div className="space-y-1 border-t border-[#E2E8F0] pt-2">
                  <p className="text-[11px] font-semibold text-[#334155]">
                    In-Flight Executions (Pinned to Starting Version)
                  </p>
                  {inFlightRecords.map((rec) => (
                    <div
                      key={rec.executionId}
                      className="flex items-center justify-between text-[11px] text-[#475569]"
                    >
                      <code>{rec.executionId}</code>
                      <span>Pinned to {rec.versionLabel}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Audit History & JSON Evidence Export */}
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#4338CA]" />
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Promotion &amp; Governance Audit Timeline
                </h3>
              </div>
              <Button size="sm" variant="secondary" onClick={handleExportJson}>
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Export JSON Evidence
              </Button>
            </div>
            <div className="mt-3 space-y-1.5 text-xs">
              {(selectedCandidate?.promotionHistory ?? []).map((evt) => (
                <div
                  key={evt.eventId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                >
                  <div>
                    <span className="font-semibold uppercase text-[#1D4ED8]">{evt.action}</span>{" "}
                    <span className="text-[#334155]">{evt.detail}</span>
                  </div>
                  <span className="text-[11px] text-[#64748B]">
                    {evt.actorId} · {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
            {!isBusiness && selectedCandidate && (
              <div className="mt-4">
                <CodeBlock
                  label={`Version Snapshot JSON (${selectedCandidate.versionLabel})`}
                  code={JSON.stringify(
                    {
                      versionId: selectedCandidate.versionId,
                      versionLabel: selectedCandidate.versionLabel,
                      state: selectedCandidate.state,
                      canonicalHash: selectedCandidate.canonicalHash,
                      parentVersionId: selectedCandidate.parentVersionId,
                      evaluationCount: selectedCandidate.evaluationEvidence.length,
                      approvalsCount: selectedCandidate.approvalHistory.length,
                    },
                    null,
                    2
                  )}
                />
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
