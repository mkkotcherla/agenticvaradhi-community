import { useState } from "react";
import { Play, ShieldAlert, CheckCircle2, RotateCcw } from "lucide-react";
import {
  Button,
  Card,
  MetricCard,
  PageHeader,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import {
  AiSupervisorAgent,
  INDUSTRY_SCENARIOS,
  type FlagshipProcurementOutcome,
} from "@agenticvaradhi/supervisor";

export function AiTaskStudioPanel() {
  const [prompt, setPrompt] = useState(INDUSTRY_SCENARIOS[0].prompt);
  const [outcome, setOutcome] = useState<FlagshipProcurementOutcome | null>(null);
  const [busy, setBusy] = useState(false);

  async function runGuidedDemo() {
    setBusy(true);
    try {
      const sup = new AiSupervisorAgent();
      const res = await sup.runFlagshipLaptopProcurement({
        prompt,
        origin: window.location.origin,
      });
      setOutcome(res);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Task Studio"
        description="Execute governed multi-agent workflows with intent planning, cross-origin discovery, prompt-injection defense, automated recovery, and synthetic spend receipts."
        status={<StatusIndicator status="active" label="Governed Execution" />}
        actions={
          outcome ? (
            <Button variant="secondary" size="sm" onClick={() => setOutcome(null)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Run
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card ariaLabel="Task objective composer">
            <SectionHeader
              title="Task Objective"
              subtitle="Choose an industry scenario or enter a custom objective"
            />
            <div className="mt-3 flex flex-wrap gap-1.5">
              {INDUSTRY_SCENARIOS.map((sc) => {
                const selected = prompt === sc.prompt;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setPrompt(sc.prompt)}
                    className={`rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      selected
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]"
                    }`}
                  >
                    {sc.industry}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-3">
              <textarea
                aria-label="Business objective prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14px] leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] text-[#64748B]">
                  Runs deterministic governance locally with $0 API keys, or live BYOK via the runtime panel.
                </p>
                <Button variant="primary" size="md" disabled={busy} onClick={runGuidedDemo}>
                  <Play className="h-3.5 w-3.5" />
                  {busy ? "Running Workflow..." : "Run Multi-Agent Workflow"}
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card ariaLabel="Execution guardrails">
            <SectionHeader title="Active Execution Guardrails" />
            <ul className="mt-3 divide-y divide-[#F1F5F9] text-[13px] text-[#475569]">
              <li className="flex items-center justify-between py-2.5">
                <span>Deterministic Policy Authority</span>
                <StatusIndicator status="active" label="Enforced" />
              </li>
              <li className="flex items-center justify-between py-2.5">
                <span>Prompt-Injection Screening</span>
                <StatusIndicator status="active" label="Enabled" />
              </li>
              <li className="flex items-center justify-between py-2.5">
                <span>Synthetic Data Mode</span>
                <StatusIndicator status="simulated" label="Synthetic" />
              </li>
            </ul>
          </Card>
        </div>
      </div>

      {outcome && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Selected Supplier"
              value={outcome.selectedSupplier}
              sublabel="Recovered via ACLR"
            />
            <MetricCard
              label="Authorized Spend"
              value={`₹${outcome.authorizedExpenditureInr.toLocaleString("en-IN")}`}
              sublabel={`₹${outcome.remainingBudgetInr.toLocaleString("en-IN")} remaining of ₹80,000`}
            />
            <MetricCard
              label="Prevented Violations"
              value={outcome.preventedViolations}
              sublabel={`${outcome.quarantinedAgents.length} adversarial agent quarantined`}
            />
            <MetricCard
              label="Execution Receipt"
              value={`${outcome.receiptDigestSha256.slice(0, 12)}…`}
              sublabel={`Mode: ${outcome.executionMode}`}
            />
          </div>

          <Card ariaLabel="Autonomous workflow execution timeline">
            <SectionHeader
              title="Execution Timeline"
              subtitle={outcome.businessSummary}
              action={<StatusIndicator status="simulated" label="Synthetic Business Data" />}
            />
            <ol className="mt-4 divide-y divide-[#F1F5F9]">
              {outcome.steps.map((s) => {
                const isOk = s.status === "DONE" || s.status === "APPROVED";
                const isRec = s.status === "RECOVERED";
                return (
                  <li
                    key={s.step}
                    className="flex flex-wrap items-start justify-between gap-3 py-3 text-[13px]"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-[11px] font-semibold text-[#475569]">
                        {s.step}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#0F172A]">{s.title}</span>
                          <span className="font-mono text-[11px] uppercase text-[#64748B]">
                            {s.phase}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[#64748B]">{s.detail}</p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium">
                      {isOk ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" />
                      ) : isRec ? (
                        <RotateCcw className="h-3.5 w-3.5 text-[#2563EB]" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5 text-[#B91C1C]" />
                      )}
                      <span
                        className={
                          isOk
                            ? "text-[#15803D]"
                            : isRec
                              ? "text-[#2563EB]"
                              : "text-[#B91C1C]"
                        }
                      >
                        {s.status}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      )}
    </div>
  );
}
