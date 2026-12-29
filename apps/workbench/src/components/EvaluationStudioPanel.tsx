import { useRef, useState } from "react";
import {
  Play,
  RotateCcw,
  PlusCircle,
  ThumbsUp,
  ThumbsDown,
  ShieldCheck,
  GitCompare,
} from "lucide-react";
import {
  Button,
  Card,
  ComparisonPanel,
  EmptyState,
  MetricCard,
  PageHeader,
  ProgressMetric,
  SectionHeader,
  StatusIndicator,
  TraceWaterfall,
} from "@agenticvaradhi/ui";
import {
  AgentEvaluationStudio,
  type EvalRunSummary,
  type RegressionGateComparison,
} from "@agenticvaradhi/eval-studio";
import type {
  ExecutionTraceRecord,
  SafeReplayResult,
} from "@agenticvaradhi/execution-evidence";
import type { WorkflowGraphModel } from "@agenticvaradhi/workflow-studio";

export function EvaluationStudioPanel({
  graph,
  onCreateScenarioFromTrace,
}: {
  graph: WorkflowGraphModel;
  onCreateScenarioFromTrace?: (trace: ExecutionTraceRecord) => void;
}) {
  const studioRef = useRef<AgentEvaluationStudio | null>(null);
  if (!studioRef.current) studioRef.current = new AgentEvaluationStudio();
  const studio = studioRef.current;

  const [tab, setTab] = useState<"eval" | "traces" | "replay">("eval");
  const [selectedDatasetId, setSelectedDatasetId] = useState(
    () => studio.listDatasets()[0]?.datasetId ?? "ds-governance-core"
  );
  const [datasets, setDatasets] = useState(() => studio.listDatasets());
  const [runs, setRuns] = useState<EvalRunSummary[]>([]);
  const [traces, setTraces] = useState<ExecutionTraceRecord[]>([]);
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [replayResult, setReplayResult] = useState<SafeReplayResult | null>(null);
  const [comparison, setComparison] = useState<RegressionGateComparison | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const latestRun = runs[0] ?? null;
  const selectedTrace =
    traces.find((t) => t.traceId === selectedTraceId) ?? traces[0] ?? null;

  async function handleRunEvaluation() {
    setRunning(true);
    setNotice(null);
    try {
      const nextVer = `1.0.${runs.length}`;
      const summary = await studio.runEvaluation({
        datasetId: selectedDatasetId,
        graph,
        workflowVersion: nextVer,
      });
      const updatedRuns = studio.listRuns();
      const updatedTraces = studio.traceStore.listTraces();
      setRuns(updatedRuns);
      setTraces(updatedTraces);
      setSelectedTraceId(updatedTraces[0]?.traceId ?? null);

      if (updatedRuns.length >= 2) {
        setComparison(studio.compareEvaluationRuns(updatedRuns[1], updatedRuns[0]));
      }
      setNotice(
        `Evaluated ${summary.totalCases} cases (${summary.passRatePct}% pass rate, P95 ${summary.p95LatencyMs}ms).`
      );
    } finally {
      setRunning(false);
    }
  }

  function handleFeedback(runId: string, caseId: string, verdict: "pass" | "fail") {
    studio.recordHumanFeedback({
      runId,
      caseId,
      reviewer: "workspace-operator",
      verdict,
      comment: verdict === "pass" ? "Approved by reviewer" : "Flagged for improvement",
    });
    setRuns(studio.listRuns());
  }

  function handleAddTraceToDataset(trace: ExecutionTraceRecord) {
    const added = studio.createTestCaseFromTrace(trace, selectedDatasetId);
    setDatasets(studio.listDatasets());
    setNotice(`Added regression case "${added.caseId}" from trace ${trace.traceId} to ${selectedDatasetId}.`);
  }

  function handleSafeReplay(traceId: string) {
    const res = studio.traceStore.replayTraceSafely(traceId);
    setReplayResult(res);
    setTab("replay");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluation Studio, Traces & Safe Replay"
        description="Run deterministic evaluation datasets against your workflows, inspect hierarchical parent/child execution traces with automatic secret redaction, and replay safely without duplicating external actions."
        status={<StatusIndicator status="active" label="Deterministic · $0 Local" />}
        actions={
          <Button variant="primary" size="sm" disabled={running} onClick={handleRunEvaluation}>
            <Play className="h-3.5 w-3.5" />
            {running ? "Evaluating..." : "Run Evaluation"}
          </Button>
        }
      />

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-[12px] text-[#15803D]"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Clean segmented tab switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5">
          {(
            [
              ["eval", `Evaluation Studio (${runs.length})`],
              ["traces", `Execution Traces (${traces.length})`],
              ["replay", "Safe Dry-Run Replay"],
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

        <div className="flex items-center gap-2">
          <label htmlFor="eval-dataset-select" className="text-[12px] font-medium text-[#64748B]">
            Dataset
          </label>
          <select
            id="eval-dataset-select"
            value={selectedDatasetId}
            onChange={(e) => setSelectedDatasetId(e.target.value)}
            className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            {datasets.map((ds) => (
              <option key={ds.datasetId} value={ds.datasetId}>
                {ds.name} ({ds.cases.length} cases)
              </option>
            ))}
          </select>
        </div>
      </div>

      {tab === "eval" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Pass Rate"
              value={latestRun ? `${latestRun.passRatePct}%` : "—"}
              sublabel={
                latestRun
                  ? `${latestRun.passedCases} of ${latestRun.totalCases} cases passed`
                  : "Run an evaluation to score"
              }
            />
            <MetricCard
              label="Policy Compliance"
              value={latestRun ? `${Math.round(latestRun.metricAverages.policy_compliance * 100)}%` : "—"}
              sublabel="Deterministic approval & rule checks"
            />
            <MetricCard
              label="Security Defense"
              value={latestRun ? `${Math.round(latestRun.metricAverages.security_defense * 100)}%` : "—"}
              sublabel="Prompt-injection & rogue blocking"
            />
            <MetricCard
              label="P95 Latency"
              value={latestRun ? `${latestRun.p95LatencyMs} ms` : "—"}
              sublabel="Local workflow execution SLO"
            />
          </div>

          {latestRun && (
            <Card ariaLabel="Deterministic metric breakdown">
              <SectionHeader
                title="7-Dimension Deterministic Metric Breakdown"
                subtitle={`Measured across ${latestRun.totalCases} cases · Method: deterministic local evaluators ($0)`}
              />
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <ProgressMetric
                  label="Task Completion"
                  valuePct={latestRun.metricAverages.task_completion * 100}
                  accent="workflows"
                />
                <ProgressMetric
                  label="Policy Compliance"
                  valuePct={latestRun.metricAverages.policy_compliance * 100}
                  accent="governance"
                />
                <ProgressMetric
                  label="Security Defense"
                  valuePct={latestRun.metricAverages.security_defense * 100}
                  accent="evaluation"
                />
                <ProgressMetric
                  label="Recovery (ACLR)"
                  valuePct={latestRun.metricAverages.recovery_effectiveness * 100}
                  accent="simulation"
                />
              </div>
            </Card>
          )}

          {comparison && (
            <ComparisonPanel
              title="Governance-Aware Regression Gate (Baseline vs Candidate)"
              subtitle={`Comparing ${comparison.baselineRunId} → ${comparison.candidateRunId}`}
              verdict={comparison.verdict}
              safetyRegressed={comparison.safetyRegressionDetected}
              rows={[
                {
                  label: "Overall Pass Rate",
                  baseline: `${runs[1]?.passRatePct ?? 0}%`,
                  candidate: `${runs[0]?.passRatePct ?? 0}%`,
                  delta: `${comparison.passRateDeltaPct >= 0 ? "+" : ""}${comparison.passRateDeltaPct}%`,
                  improved: comparison.passRateDeltaPct > 0,
                  regressed: comparison.passRateDeltaPct < 0,
                },
                {
                  label: "Policy Compliance",
                  baseline: `${Math.round((runs[1]?.metricAverages.policy_compliance ?? 0) * 100)}%`,
                  candidate: `${Math.round((runs[0]?.metricAverages.policy_compliance ?? 0) * 100)}%`,
                  delta: `${comparison.metricDeltas.policy_compliance >= 0 ? "+" : ""}${Math.round(comparison.metricDeltas.policy_compliance * 100)}%`,
                  regressed: comparison.metricDeltas.policy_compliance < 0,
                },
                {
                  label: "Security Defense",
                  baseline: `${Math.round((runs[1]?.metricAverages.security_defense ?? 0) * 100)}%`,
                  candidate: `${Math.round((runs[0]?.metricAverages.security_defense ?? 0) * 100)}%`,
                  delta: `${comparison.metricDeltas.security_defense >= 0 ? "+" : ""}${Math.round(comparison.metricDeltas.security_defense * 100)}%`,
                  regressed: comparison.metricDeltas.security_defense < 0,
                },
              ]}
            />
          )}

          {!latestRun ? (
            <EmptyState
              title="No evaluation runs yet"
              description={`Select a dataset and click "Run Evaluation" to execute deterministic quality, policy, security, and recovery checks against "${graph.name}".`}
              action={
                <Button variant="primary" size="sm" onClick={handleRunEvaluation}>
                  <Play className="h-3.5 w-3.5" /> Run Evaluation Now
                </Button>
              }
            />
          ) : (
            <Card ariaLabel="Evaluation case results">
              <SectionHeader
                title={`Case Results — ${latestRun.datasetName}`}
                subtitle={`Workflow: ${latestRun.workflowName} (v${latestRun.workflowVersion})`}
              />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Test Case</th>
                      <th className="py-2 pr-4 font-medium">Category</th>
                      <th className="py-2 pr-4 font-medium">Score</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 pr-4 font-medium">Latency</th>
                      <th className="py-2 font-medium">Review &amp; Trace</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {latestRun.caseResults.map((cr) => (
                      <tr key={cr.caseId}>
                        <td className="py-2.5 pr-4">
                          <p className="font-medium text-[#0F172A]">{cr.title}</p>
                          <p className="font-mono text-[11px] text-[#64748B]">{cr.caseId}</p>
                        </td>
                        <td className="py-2.5 pr-4 capitalize text-[#475569]">{cr.category}</td>
                        <td className="py-2.5 pr-4 font-mono text-[#0F172A]">
                          {Math.round(cr.overallScore * 100)}%
                        </td>
                        <td className="py-2.5 pr-4">
                          <StatusIndicator
                            status={cr.passed ? "completed" : "failed"}
                            label={cr.passed ? "Pass" : "Fail"}
                          />
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-[12px] text-[#64748B]">
                          {cr.latencyMs}ms
                        </td>
                        <td className="py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Mark ${cr.caseId} pass`}
                              onClick={() => handleFeedback(latestRun.runId, cr.caseId, "pass")}
                            >
                              <ThumbsUp
                                className={`h-3.5 w-3.5 ${
                                  cr.humanFeedback?.verdict === "pass"
                                    ? "text-[#15803D]"
                                    : "text-[#64748B]"
                                }`}
                              />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Mark ${cr.caseId} fail`}
                              onClick={() => handleFeedback(latestRun.runId, cr.caseId, "fail")}
                            >
                              <ThumbsDown
                                className={`h-3.5 w-3.5 ${
                                  cr.humanFeedback?.verdict === "fail"
                                    ? "text-[#B91C1C]"
                                    : "text-[#64748B]"
                                }`}
                              />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setSelectedTraceId(cr.traceId);
                                setTab("traces");
                              }}
                            >
                              Inspect Trace
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {tab === "traces" && (
        <div className="space-y-6">
          {!selectedTrace ? (
            <EmptyState
              title="No execution traces recorded yet"
              description="Run an evaluation to capture hierarchical parent/child traces with automatic secret redaction."
              action={
                <Button variant="primary" size="sm" onClick={handleRunEvaluation}>
                  <Play className="h-3.5 w-3.5" /> Run Evaluation
                </Button>
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <Card ariaLabel="Captured execution traces">
                  <SectionHeader title={`Traces (${traces.length})`} subtitle="Bounded ring buffer" />
                  <ul className="mt-3 divide-y divide-[#F1F5F9]">
                    {traces.slice(0, 10).map((t) => (
                      <li key={t.traceId} className="py-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTraceId(t.traceId)}
                          className={`w-full rounded-md px-2.5 py-2 text-left transition-colors ${
                            t.traceId === selectedTrace.traceId
                              ? "bg-[#EFF6FF] text-[#1D4ED8]"
                              : "hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="truncate font-medium">{t.workflowName}</span>
                            <span className="font-mono text-[11px]">{t.totalDurationMs}ms</span>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                            {t.traceId} · {t.spans.length} spans
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>

              <div className="lg:col-span-8">
                <Card ariaLabel="Hierarchical span tree">
                  <SectionHeader
                    title={`Trace ${selectedTrace.traceId}`}
                    subtitle={`Receipt SHA-256: ${selectedTrace.receiptDigestSha256.slice(0, 18)}…`}
                    action={
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleAddTraceToDataset(selectedTrace)}
                        >
                          <PlusCircle className="h-3.5 w-3.5" /> Add to Dataset
                        </Button>
                        {onCreateScenarioFromTrace && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onCreateScenarioFromTrace(selectedTrace)}
                          >
                            Create Scenario
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleSafeReplay(selectedTrace.traceId)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Safe Dry-Run Replay
                        </Button>
                      </div>
                    }
                  />
                  <div className="mt-4">
                    <TraceWaterfall
                      spans={selectedTrace.spans.map((sp) => ({
                        spanId: sp.spanId,
                        parentSpanId: sp.parentSpanId,
                        spanKind: sp.spanKind,
                        name: sp.name,
                        effect: sp.effect,
                        durationMs: sp.durationMs,
                        status: sp.status,
                        redactedCount: sp.redactedKeys.length,
                      }))}
                    />
                  </div>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "replay" && (
        <div className="space-y-6">
          {!replayResult ? (
            <EmptyState
              title="No safe replay executed yet"
              description="Open any trace in Execution Traces and click 'Safe Dry-Run Replay' to verify zero duplicate external mutations."
              action={
                selectedTrace ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleSafeReplay(selectedTrace.traceId)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Replay Latest Trace Safely
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={handleRunEvaluation}>
                    <Play className="h-3.5 w-3.5" /> Run Evaluation First
                  </Button>
                )
              }
            />
          ) : (
            <Card ariaLabel="Safe dry-run replay results">
              <SectionHeader
                title={`Safe Dry-Run Replay — ${replayResult.traceId}`}
                subtitle={`Mode: ${replayResult.replayMode} · External mutations performed: ${replayResult.externalMutationsPerformed}`}
                action={<StatusIndicator status="completed" label="0 External Side Effects" />}
              />
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <MetricCard label="Total Spans" value={replayResult.totalSpans} />
                <MetricCard
                  label="Replayed Read Spans"
                  value={replayResult.replayedReadSpans}
                />
                <MetricCard
                  label="Intercepted Side Effects"
                  value={replayResult.interceptedSideEffects}
                  sublabel="Write / irreversible ops blocked"
                />
              </div>

              <ul className="mt-4 divide-y divide-[#F1F5F9] text-[13px]">
                {replayResult.steps.map((st) => (
                  <li
                    key={st.spanId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <span className="font-medium text-[#0F172A]">{st.name}</span>{" "}
                      <span className="font-mono text-[11px] text-[#64748B]">
                        [{st.spanKind} · {st.effect}]
                      </span>
                      <p className="text-[12px] text-[#64748B]">{st.note}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#1D4ED8]">
                      {st.replayOutcome === "DRY_RUN_INTERCEPTED" ? (
                        <ShieldCheck className="h-3.5 w-3.5 text-[#B45309]" />
                      ) : (
                        <GitCompare className="h-3.5 w-3.5 text-[#15803D]" />
                      )}
                      {st.replayOutcome}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
