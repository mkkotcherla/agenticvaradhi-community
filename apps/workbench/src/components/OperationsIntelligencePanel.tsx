import React, { useState } from "react";
import { Activity, ShieldAlert, Play, Sparkles } from "lucide-react";
import {
  Button,
  Card,
  MetricCard,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import {
  AiSupervisorAgent,
  AnalyticsStore,
  DEFAULT_ANALYTICS_ACTOR,
  LocalStorageAnalyticsPersistence,
  ProactiveRiskIntelligenceEngine,
  ResourceGovernanceEngine,
  type StatisticalRiskAssessment,
} from "@agenticvaradhi/sdk";
import {
  IntelligentAutomationBuilder,
  type VersionedAutomationDefinition,
} from "@agenticvaradhi/automation";

export const OperationsIntelligencePanel: React.FC = () => {
  const [autoPrompt, setAutoPrompt] = useState(
    "When workflow deadline risk rises, prioritize or reassign task with fresh lease"
  );
  const [proposedAuto, setProposedAuto] = useState<VersionedAutomationDefinition | null>(null);
  const [riskEval, setRiskEval] = useState<StatisticalRiskAssessment | null>(null);
  const [industryOutput, setIndustryOutput] = useState<{
    industry: string;
    summary: string;
    stepsCount: number;
    receipt: string;
    disclaimer: string;
  } | null>(null);
  const [zeroCostCheck, setZeroCostCheck] = useState<string>("");

  function handleProposeAutomation() {
    const builder = new IntelligentAutomationBuilder();
    setProposedAuto(builder.proposeFromNaturalLanguage(autoPrompt));
  }

  function handleRunProactiveRisk() {
    const engine = new ProactiveRiskIntelligenceEngine();
    setRiskEval(
      engine.evaluateSignal("supplier_quote_latency_ms", [210, 230, 195, 225, 215, 240], 4180)
    );
    const gov = new ResourceGovernanceEngine({
      maxModelRequests: 20,
      maxTotalTokens: 50000,
      maxConcurrentTasks: 3,
      maxRetriesPerTask: 2,
      zeroCostMode: true,
    });
    const paidAttempt = gov.validateModelRequest("openai/gpt-4o", 500);
    setZeroCostCheck(`${paidAttempt.code}: ${paidAttempt.reason}`);
  }

  async function handleRunIndustry(kind: "itops" | "healthcare") {
    const sup = new AiSupervisorAgent();
    if (kind === "itops") {
      const r = await sup.runItOperationsIncidentWorkflow();
      setIndustryOutput({
        industry: r.industry,
        summary: r.summary,
        stepsCount: r.steps.length,
        receipt: r.receiptDigestSha256,
        disclaimer: r.syntheticDisclaimer,
      });
    } else {
      const r = await sup.runHealthcareAdminWorkflow();
      setIndustryOutput({
        industry: r.industry,
        summary: r.summary,
        stepsCount: r.steps.length,
        receipt: r.receiptDigestSha256,
        disclaimer: r.syntheticDisclaimer,
      });
    }
  }

  const liveReport = new AnalyticsStore({
    persistence: new LocalStorageAnalyticsPersistence(),
  }).computeAnalyticsReport({ actor: DEFAULT_ANALYTICS_ACTOR });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Useful Completion"
          value={
            liveReport.usefulTaskCompletion.pct === null
              ? "N/A"
              : `${liveReport.usefulTaskCompletion.pct}%`
          }
          sublabel={`${liveReport.usefulTaskCompletion.numerator}/${liveReport.usefulTaskCompletion.denominator} recorded runs`}
        />
        <MetricCard
          label="Prevented Violations"
          value={liveReport.outcomes.blocked + liveReport.budgetAnalytics.outOfBudgetRejections}
          sublabel="Blocked or out-of-budget"
        />
        <MetricCard
          label="Governance Compliance"
          value={
            liveReport.governanceComplianceRate.pct === null
              ? "N/A"
              : `${liveReport.governanceComplianceRate.pct}%`
          }
          sublabel={`${liveReport.totalRecords} total records`}
        />
        <MetricCard
          label="Budget Utilization"
          value={
            liveReport.budgetAnalytics.utilizationPct === null
              ? "N/A"
              : `${liveReport.budgetAnalytics.utilizationPct}%`
          }
          sublabel={`₹${liveReport.budgetAnalytics.totalSpendInr.toLocaleString()} / ₹${liveReport.budgetAnalytics.totalBudgetLimitInr.toLocaleString()}`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card ariaLabel="Intelligent automation builder">
            <SectionHeader
              title="Intelligent Automation Builder"
              subtitle="Propose versioned automation rules from natural language; human review required before activation."
              action={<StatusIndicator status="active" label="Zero-Cost Guard" />}
            />

            <div className="mt-4 space-y-3">
              <label htmlFor="nl-auto-input" className="block text-[12px] font-medium text-[#475569]">
                Automation Rule Description
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="nl-auto-input"
                  type="text"
                  value={autoPrompt}
                  onChange={(e) => setAutoPrompt(e.target.value)}
                  className="h-9 flex-1 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
                <Button variant="primary" size="md" onClick={handleProposeAutomation}>
                  <Sparkles className="h-3.5 w-3.5" /> Propose Schema
                </Button>
              </div>
              {proposedAuto && (
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-[12px] text-[#1D4ED8]">
                  [{proposedAuto.schemaVersion}] trigger={proposedAuto.trigger} → action={proposedAuto.action} (status={proposedAuto.approvalStatus}, requiresApproval={String(proposedAuto.requiresApproval)})
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card ariaLabel="Proactive risk and industry simulations">
            <SectionHeader
              title="Risk & Industry Checks"
              subtitle="Run statistical EWMA/MAD anomaly checks or industry workflows"
            />
            <div className="mt-4 flex flex-col gap-2">
              <Button variant="primary" size="md" onClick={handleRunProactiveRisk}>
                <Activity className="h-4 w-4" /> Run EWMA/MAD Risk &amp; Zero-Cost Guard
              </Button>
              <Button variant="secondary" size="md" onClick={() => handleRunIndustry("itops")}>
                <Play className="h-4 w-4" /> Run IT Operations Incident Workflow
              </Button>
              <Button variant="secondary" size="md" onClick={() => handleRunIndustry("healthcare")}>
                <Play className="h-4 w-4" /> Run Healthcare Admin Workflow (Synthetic)
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {riskEval && (
        <Card ariaLabel="Statistical risk assessment result">
          <SectionHeader
            title={`Anomaly Assessment (${riskEval.method})`}
            subtitle={riskEval.explanation}
            action={<StatusIndicator status="degraded" label={`Severity: ${riskEval.severity}`} />}
          />
          <div className="mt-3 flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-[12px] text-[#B45309]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{zeroCostCheck}</span>
          </div>
        </Card>
      )}

      {industryOutput && (
        <Card ariaLabel="Industry workflow output">
          <SectionHeader
            title={`${industryOutput.industry} (${industryOutput.stepsCount} steps)`}
            subtitle={`Receipt: ${industryOutput.receipt.slice(0, 16)}…`}
            action={<StatusIndicator status="completed" label="Synthetic Run" />}
          />
          <p className="mt-3 text-[13px] leading-relaxed text-[#0F172A]">{industryOutput.summary}</p>
          <p className="mt-1 text-[12px] text-[#64748B]">{industryOutput.disclaimer}</p>
        </Card>
      )}
    </div>
  );
};
