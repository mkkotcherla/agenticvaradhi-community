import { useEffect, useState } from "react";
import {
  Button,
  LifecycleStepper,
  MetricCard,
  PageHeader,
  QuickActionCard,
  StatusIndicator,
  type ExperienceMode,
  type NavSectionId,
} from "@agenticvaradhi/ui";
import {
  executeWorkflowGraph,
  proposeWorkflowFromNaturalLanguage,
  type NaturalLanguageWorkflowProposal,
  type WorkflowExecutionReport,
  type WorkflowGraphModel,
} from "@agenticvaradhi/workflow-studio";
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  LayoutGrid,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  Workflow,
  X,
} from "lucide-react";

const ONBOARDING_STORAGE_KEY = "agenticvaradhi.onboarding.v2";

const EXAMPLE_PROMPTS = [
  {
    label: "Laptop procurement (₹80k cap)",
    prompt:
      "Find ten laptops from trusted suppliers within ₹80,000. Compare quotations and recommend the best offer.",
  },
  {
    label: "IT incident triage",
    prompt:
      "Detect service latency alerts, classify severity, enforce safety policy, and fail over to standby.",
  },
  {
    label: "Customer support routing",
    prompt:
      "Classify incoming support requests, route urgent tickets to engineering, and summarize daily outcomes.",
  },
];

const ONBOARDING_GOALS = [
  {
    id: "business-automation",
    title: "Automate a business task",
    description: "Describe a goal in plain English with spending limits and approvals.",
    prompt: EXAMPLE_PROMPTS[0].prompt,
  },
  {
    id: "workflow-dev",
    title: "Design a visual workflow",
    description: "Connect assistants, tools, and safety rules on a visual canvas.",
    prompt: EXAMPLE_PROMPTS[1].prompt,
  },
  {
    id: "governance",
    title: "Enforce safety & budgets",
    description: "Prevent unauthorized actions, prompt injections, and overspending.",
    prompt: EXAMPLE_PROMPTS[0].prompt,
  },
  {
    id: "explore",
    title: "Explore ready templates",
    description: "Browse 20 industry packs and test workflows locally.",
    prompt: EXAMPLE_PROMPTS[2].prompt,
  },
];

export function BusinessHomePanel({
  onOpenWorkflowInStudio,
  onNavigate,
  onChangeMode,
  lastReport,
  onExecutionComplete,
}: {
  onOpenWorkflowInStudio: (graph: WorkflowGraphModel) => void;
  onNavigate: (section: NavSectionId) => void;
  onChangeMode: (mode: ExperienceMode) => void;
  lastReport: WorkflowExecutionReport | null;
  onExecutionComplete: (report: WorkflowExecutionReport) => void;
}) {
  const [taskPrompt, setTaskPrompt] = useState(EXAMPLE_PROMPTS[0].prompt);
  const [proposal, setProposal] = useState<NaturalLanguageWorkflowProposal | null>(null);
  const [editableBudget, setEditableBudget] = useState(80000);
  const [showSafetyReview, setShowSafetyReview] = useState(false);
  const [running, setRunning] = useState(false);
  const [showTechnicalAppendix, setShowTechnicalAppendix] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [selectedGoal, setSelectedGoal] = useState(ONBOARDING_GOALS[0].id);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.selectedGoal) setSelectedGoal(parsed.selectedGoal);
      }
    } catch {
      // ignore
    }
  }, []);

  function saveOnboardingPref(goalId: string) {
    setSelectedGoal(goalId);
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify({ selectedGoal: goalId }));
    } catch {
      // ignore
    }
  }

  function handleCreatePlan(customPrompt?: string) {
    const text = (customPrompt ?? taskPrompt).trim();
    if (!text) return;
    const p = proposeWorkflowFromNaturalLanguage(text);
    setProposal(p);
    setEditableBudget(p.spendingLimitInr);
  }

  async function handleRunConfirmed() {
    if (!proposal) return;
    setShowSafetyReview(false);
    setRunning(true);
    try {
      const graphToRun: WorkflowGraphModel = {
        ...proposal.proposedGraph,
        spendingLimitInr: editableBudget,
        nodes: proposal.proposedGraph.nodes.map((n) =>
          n.typeId === "gov.budget"
            ? { ...n, config: { ...n.config, maxBudgetInr: editableBudget } }
            : n
        ),
      };
      const report = await executeWorkflowGraph(graphToRun, {
        simulateRogueSupplier: true,
        approveHumanGate: true,
      });
      onExecutionComplete(report);
    } finally {
      setRunning(false);
    }
  }

  const outcome = lastReport?.businessOutcome;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Automate a task"
        description="Describe what you want done in plain language. Review the proposed steps, spending limit, and safety checks before running."
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setOnboardingOpen(true)}>
              <Compass className="h-3.5 w-3.5" /> Guided setup
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate("templates")}>
              Templates
            </Button>
          </>
        }
      />

      {/* PHASE 1: Calm Multiline Task Composer (shown when no plan is open yet) */}
      {!proposal && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <section
              aria-label="Task composer"
              className="rounded-lg border border-[#E2E8F0] bg-white p-6"
            >
              <label
                htmlFor="nl-task-input"
                className="block text-[14px] font-medium text-[#0F172A]"
              >
                What would you like to automate?
              </label>
              <textarea
                id="nl-task-input"
                rows={3}
                value={taskPrompt}
                onChange={(e) => setTaskPrompt(e.target.value)}
                placeholder="Describe your goal, quantity, budget limit, or approval requirement..."
                className="mt-2.5 w-full resize-y rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14px] leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
              />

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-[#64748B]">Examples:</span>
                {EXAMPLE_PROMPTS.map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => setTaskPrompt(ex.prompt)}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[12px] text-[#475569] transition-colors hover:border-[#CBD5E1] hover:text-[#0F172A]"
                  >
                    {ex.label}
                  </button>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-4">
                <p className="text-[12px] text-[#64748B]">
                  Runs locally with rule-based planning — zero paid API keys required.
                </p>
                <Button variant="primary" onClick={() => handleCreatePlan()}>
                  <Sparkles className="h-4 w-4" /> Create plan
                </Button>
              </div>
            </section>

            {/* Colorful Quick-Action Grid */}
            <section aria-label="What would you like to build today" className="space-y-3">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">
                What would you like to build today?
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <QuickActionCard
                  accent="knowledge"
                  icon={LayoutGrid}
                  title="Explore industry templates"
                  description="20 packs covering procurement, IT ops, healthcare, and support."
                  actionLabel="Browse templates"
                  onClick={() => onNavigate("templates")}
                />
                <QuickActionCard
                  accent="simulation"
                  icon={Sliders}
                  title="Test a workflow safely"
                  description="Preview delays, spending limits, and offline recovery at $0 risk."
                  actionLabel="Open Scenario Lab"
                  onClick={() => onNavigate("scenario-lab")}
                />
                <QuickActionCard
                  accent="workflows"
                  icon={Workflow}
                  title="Design visually in Builder"
                  description="Connect 36 executable nodes and test individual steps."
                  actionLabel="Open Studio"
                  onClick={() => {
                    onChangeMode("builder");
                    onNavigate("workflow-studio");
                  }}
                />
                <QuickActionCard
                  accent="approvals"
                  icon={ShieldCheck}
                  title="Review safety & approvals"
                  description="Inspect spending caps, blocked threats, and pending sign-offs."
                  actionLabel="Review rules"
                  onClick={() => onNavigate("consent")}
                />
                <QuickActionCard
                  accent="integrations"
                  icon={Sparkles}
                  title="Run cross-origin walkthrough"
                  description="Discover a partner agent website and test ₹100,000 vs ₹1,000 budget governance."
                  actionLabel="Open walkthrough"
                  onClick={() => onNavigate("interop-hub")}
                />
                <QuickActionCard
                  accent="analytics"
                  icon={CheckCircle2}
                  title="Inspect business impact"
                  description="View useful task completion, cross-origin collaboration, and exportable reports."
                  actionLabel="Open analytics"
                  onClick={() => onNavigate("intelligence-center")}
                />
              </div>
            </section>

            {/* Plain-Language Agent Lifecycle */}
            <LifecycleStepper
              activeStageId="design"
              businessMode
              onSelectStage={onNavigate}
            />
          </div>

          {/* Right 4-Column Quiet Context Rail */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
              <h2 className="text-[14px] font-semibold text-[#0F172A]">Workspace summary</h2>
              <dl className="mt-4 space-y-3 text-[13px]">
                <div className="flex items-center justify-between">
                  <dt className="text-[#64748B]">Current workspace</dt>
                  <dd className="font-medium text-[#0F172A]">Business (No-Code)</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#64748B]">Safety enforcement</dt>
                  <dd className="font-medium text-[#15803D]">Active</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#64748B]">Completed runs</dt>
                  <dd className="font-medium tabular-nums text-[#0F172A]">{lastReport ? 1 : 0}</dd>
                </div>
              </dl>
              <p className="mt-4 border-t border-[#F1F5F9] pt-3 text-[12px] leading-relaxed text-[#64748B]">
                Need visual canvas editing or raw protocol tools? Use <strong>Switch Workspace</strong> in the top bar anytime — your work and permissions stay intact.
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* PHASE 2: Structured Plan Review (shown cleanly ONLY after clicking Create plan) */}
      {proposal && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setProposal(null)}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#475569] hover:text-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Edit request
            </button>
            <StatusIndicator status="simulated" label="Rule-based plan · Ready to test" />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left 8 Columns: Visual Stage Flow & Structured Constraints */}
            <div className="space-y-6 lg:col-span-8">
              <section className="rounded-lg border border-[#E2E8F0] bg-white p-6">
                <h2 className="text-[16px] font-semibold text-[#0F172A]">
                  {proposal.proposedGraph.name}
                </h2>
                <p className="mt-1 text-[13px] text-[#64748B]">{proposal.understoodObjective}</p>

                {/* Clean 6-Stage Horizontal Stepper */}
                <div className="mt-5 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    "Understand",
                    "Find partners",
                    "Collect quotes",
                    "Compare offers",
                    "Check safety",
                    "Complete",
                  ].map((stage, idx) => (
                    <div
                      key={stage}
                      className="flex flex-col items-start rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5"
                    >
                      <span className="text-[11px] font-semibold text-[#2563EB]">0{idx + 1}</span>
                      <span className="mt-0.5 text-[12px] font-medium text-[#0F172A]">{stage}</span>
                    </div>
                  ))}
                </div>

                {/* Structured Key-Value Review Rows (Zero text-heavy 3-col cards) */}
                <dl className="mt-6 divide-y divide-[#F1F5F9] text-[13px]">
                  <div className="grid gap-2 py-3 sm:grid-cols-3 sm:items-center">
                    <dt className="font-medium text-[#475569]">Spending limit (INR)</dt>
                    <dd className="sm:col-span-2">
                      <input
                        id="spending-limit-input"
                        type="number"
                        min={5000}
                        max={500000}
                        step={1000}
                        value={editableBudget}
                        onChange={(e) => setEditableBudget(Number(e.target.value) || 80000)}
                        className="w-44 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-[13px] font-semibold tabular-nums text-[#0F172A]"
                      />
                    </dd>
                  </div>
                  <div className="grid gap-2 py-3 sm:grid-cols-3">
                    <dt className="font-medium text-[#475569]">Approval rule</dt>
                    <dd className="text-[#0F172A] sm:col-span-2">{proposal.approvalRequirements}</dd>
                  </div>
                  <div className="grid gap-2 py-3 sm:grid-cols-3">
                    <dt className="font-medium text-[#475569]">Assigned assistants</dt>
                    <dd className="text-[#0F172A] sm:col-span-2">
                      {proposal.proposedAssistants.join(" · ")}
                    </dd>
                  </div>
                  <div className="grid gap-2 py-3 sm:grid-cols-3">
                    <dt className="font-medium text-[#475569]">Connected services</dt>
                    <dd className="text-[#0F172A] sm:col-span-2">
                      {proposal.requiredConnections.join(" · ")}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {/* Right 4 Columns: Focused Execution Actions */}
            <aside className="lg:col-span-4">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                <h3 className="text-[14px] font-semibold text-[#0F172A]">Ready to test</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-[#64748B]">
                  Runs safely against synthetic data with zero financial impact. Suspicious or over-budget offers are blocked automatically.
                </p>
                <div className="mt-4 space-y-2.5">
                  <Button
                    variant="primary"
                    className="w-full"
                    disabled={running}
                    onClick={() => setShowSafetyReview(true)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {running ? "Running safe test..." : "Review safety & run"}
                  </Button>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => {
                      onOpenWorkflowInStudio({
                        ...proposal.proposedGraph,
                        spendingLimitInr: editableBudget,
                      });
                      onChangeMode("builder");
                    }}
                  >
                    <Workflow className="h-3.5 w-3.5" /> Customize in Studio
                  </Button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* PHASE 3: Clean Business Outcome Dashboard */}
      {outcome && lastReport && (
        <section aria-label="Business outcome summary" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-[#15803D]" />
              <h2 className="text-[18px] font-semibold text-[#0F172A]">
                Outcome — {lastReport.workflowName}
              </h2>
              <StatusIndicator status="simulated" label="Synthetic test · No real payment" />
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowTechnicalAppendix((v) => !v)}
            >
              {showTechnicalAppendix ? "Hide technical trace" : "View technical trace"}
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Selected supplier"
              value={outcome.selectedSupplier.replace(" (Synthetic)", "")}
              sublabel={`${outcome.requestedQuantity} units · ${outcome.quotationsReceived} quotes compared`}
            />
            <MetricCard
              label="Purchase value"
              value={`₹${outcome.purchaseValueInr.toLocaleString("en-IN")}`}
              sublabel={`Within ₹${outcome.budgetInr.toLocaleString("en-IN")} limit`}
            />
            <MetricCard
              label="Estimated savings"
              value={`₹${outcome.savingsInr.toLocaleString("en-IN")}`}
              sublabel={`Approval: ${outcome.approvalStatus}`}
            />
            <MetricCard
              label="Threats prevented"
              value={outcome.securityInterventions}
              sublabel="Unsafe requests blocked automatically"
            />
          </div>

          {outcome.explanations.map((exp, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-5 py-4 text-[13px] text-[#0F172A]"
            >
              <p className="font-semibold text-[#15803D]">{exp.whatHappened}</p>
              <p className="mt-1 text-[#334155]">
                {exp.whatWasPrevented} {exp.nextActionTaken}
              </p>
            </div>
          ))}

          {showTechnicalAppendix && (
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 font-mono text-[11px] text-[#475569]">
              <p className="font-semibold text-[#0F172A]">
                SHA-256 Receipt: {outcome.receiptHashSha256}
              </p>
              <ul className="mt-2 space-y-1">
                {lastReport.nodeRecords.map((nr) => (
                  <li key={nr.nodeId}>
                    [{nr.status.toUpperCase()}] {nr.label} ({nr.durationMs} ms) — {nr.technicalExplanation}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Focused Guided Setup Dialog (No longer clutters main screen) */}
      {onboardingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Guided workspace setup"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
          onClick={() => setOnboardingOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                  Step {onboardingStep + 1} of 2
                </p>
                <h2 className="mt-1 text-[18px] font-semibold text-[#0F172A]">
                  {onboardingStep === 0 ? "What are you here to build?" : "Confirm your starting workflow"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close guided setup"
                onClick={() => setOnboardingOpen(false)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {onboardingStep === 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {ONBOARDING_GOALS.map((g) => {
                  const active = selectedGoal === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => saveOnboardingPref(g.id)}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        active
                          ? "border-[#2563EB] bg-[#EFF6FF]/60"
                          : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]"
                      }`}
                    >
                      <p className="text-[13px] font-semibold text-[#0F172A]">{g.title}</p>
                      <p className="mt-1 text-[12px] text-[#64748B]">{g.description}</p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-[13px] text-[#334155]">
                <p className="font-medium text-[#0F172A]">Ready to generate your first safe plan</p>
                <p className="mt-1 text-[#64748B]">
                  We will prefill the task composer with a matching example. You can edit the spending limit and inspect every step before running.
                </p>
              </div>
            )}

            <div className="mt-6 flex items-center justify-between border-t border-[#F1F5F9] pt-4">
              <Button size="sm" variant="ghost" onClick={() => setOnboardingOpen(false)}>
                Skip
              </Button>
              <div className="flex items-center gap-2">
                {onboardingStep > 0 && (
                  <Button size="sm" variant="secondary" onClick={() => setOnboardingStep(0)}>
                    Back
                  </Button>
                )}
                {onboardingStep === 0 ? (
                  <Button size="sm" variant="primary" onClick={() => setOnboardingStep(1)}>
                    Continue
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      const chosen = ONBOARDING_GOALS.find((g) => g.id === selectedGoal) ?? ONBOARDING_GOALS[0];
                      setTaskPrompt(chosen.prompt);
                      setOnboardingOpen(false);
                      setOnboardingStep(0);
                      handleCreatePlan(chosen.prompt);
                    }}
                  >
                    Generate plan
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Execution Safety Confirmation Modal */}
      {showSafetyReview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pre-execution safety review"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#15803D]" />
              <h3 className="text-[16px] font-semibold text-[#0F172A]">Confirm safety rules</h3>
            </div>
            <dl className="mt-4 divide-y divide-[#F1F5F9] text-[13px]">
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B]">Spending limit</dt>
                <dd className="font-semibold text-[#0F172A]">₹{editableBudget.toLocaleString("en-IN")}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B]">Human approval</dt>
                <dd className="font-medium text-[#0F172A]">Required before order</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B]">Financial impact</dt>
                <dd className="font-medium text-[#15803D]">Zero (Synthetic test)</dd>
              </div>
            </dl>
            <div className="mt-5 flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setShowSafetyReview(false)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" onClick={handleRunConfirmed}>
                Confirm &amp; run
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
