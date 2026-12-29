import { useState } from "react";
import { Play, ShieldCheck } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import type { CapabilityLease } from "@agenticvaradhi/capability-contracts";
import {
  BUILTIN_POLICY_TEMPLATES,
  type PolicyEvaluationResult,
  type PolicySet,
} from "@agenticvaradhi/business-policy";
import type { ApprovalRequest } from "@agenticvaradhi/consent";
import type { ManagedAgentRecord } from "@agenticvaradhi/agent-control";
import type { AutomationExecutionRecord, AutomationRule } from "@agenticvaradhi/automation";
import type { RiskNotification, NotificationSeverity } from "@agenticvaradhi/notifications";
import { SPECIALIZED_AGENT_CATALOG, type EvidenceLedgerEntry } from "@agenticvaradhi/execution-evidence";
import type { ProcurementDemoResult } from "../enterpriseCoordinator";

export function DelegationAndProcurementPanel({
  graph,
  demoResult,
  onRunProcurementDemo,
}: {
  graph: { nodes: CapabilityLease[]; edges: Array<{ from: string; to: string }> };
  demoResult: ProcurementDemoResult | null;
  onRunProcurementDemo: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      <Card ariaLabel="Delegation explorer and enterprise procurement workflow">
        <SectionHeader
          title="Delegation Explorer & Enterprise Procurement Workflow"
          subtitle="Runs the 12-step synthetic procurement chain (₹80,000 supervisor → ₹40,000 prep → approval-gated purchase) with ECDSA P-256 delegation."
          action={
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onRunProcurementDemo();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Play className="h-3.5 w-3.5" />
              {busy ? "Running 12-Step Demo..." : "Run Procurement Demo"}
            </Button>
          }
        />

        {graph.nodes.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <p className="mb-2 text-[12px] font-medium text-[#475569]">
              Cryptographic Delegation Graph ({graph.nodes.length} leases, {graph.edges.length} attenuated links)
            </p>
            <svg
              width="700"
              height={Math.max(140, graph.nodes.length * 46)}
              className="w-full max-w-[700px]"
              role="img"
              aria-label="Cryptographic parent-child delegation hierarchy"
            >
              {graph.nodes.map((node, idx) => {
                const x = 16 + node.delegationDepth * 140;
                const y = 12 + idx * 44;
                return (
                  <g key={node.leaseId}>
                    {node.delegationDepth > 0 && (
                      <line
                        x1={x - 24}
                        y1={y + 17}
                        x2={x}
                        y2={y + 17}
                        stroke="#2563EB"
                        strokeWidth="1.5"
                      />
                    )}
                    <rect
                      x={x}
                      y={y}
                      width="280"
                      height="34"
                      rx="6"
                      fill="#FFFFFF"
                      stroke={node.delegationDepth === 0 ? "#2563EB" : "#CBD5E1"}
                      strokeWidth="1.25"
                    />
                    <text x={x + 10} y={y + 21} fill="#0F172A" fontSize="11" fontFamily="monospace">
                      d{node.delegationDepth}: {node.allowedOperations.join(", ").slice(0, 30)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </Card>

      {demoResult && (
        <Card ariaLabel="Procurement scenario execution results">
          <SectionHeader
            title="Procurement Scenario Results (12/12 Steps)"
            subtitle={demoResult.syntheticDisclaimer}
            action={
              <StatusIndicator
                status={demoResult.evidenceValid ? "completed" : "failed"}
                label={demoResult.evidenceValid ? "Ledger Verified" : "Ledger Broken"}
              />
            }
          />
          <ol className="mt-4 divide-y divide-[#F1F5F9]">
            {demoResult.steps.map((s) => (
              <li key={s.step} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                <div className="min-w-0">
                  <span className="font-medium text-[#0F172A]">
                    {s.step}. {s.title}
                  </span>
                  <p className="text-[12px] text-[#64748B]">{s.detail}</p>
                </div>
                <StatusIndicator
                  status={
                    s.outcome === "PASS"
                      ? "completed"
                      : s.outcome === "APPROVAL_REQUIRED"
                        ? "pending_approval"
                        : "configured"
                  }
                  label={s.outcome}
                />
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}

export function EnterpriseGovernancePanel({
  activePolicy,
  onSelectTemplate,
  onSimulatePolicy,
  approvals,
  onApprove,
  onDeny,
  onWithdraw,
  agents,
  onSetAgentState,
  automationRules,
  automationHistory,
  onToggleRule,
  notifications,
  onAcknowledgeNotification,
  ledgerEntries,
}: {
  activePolicy: PolicySet;
  onSelectTemplate: (template: PolicySet) => void;
  onSimulatePolicy: (op: string, amount: number, approved: boolean) => PolicyEvaluationResult;
  approvals: ApprovalRequest[];
  onApprove: (id: string) => void;
  onDeny: (id: string) => void;
  onWithdraw: (id: string) => void;
  agents: ManagedAgentRecord[];
  onSetAgentState: (agentId: string, state: "active" | "paused" | "quarantined") => void;
  automationRules: AutomationRule[];
  automationHistory: AutomationExecutionRecord[];
  onToggleRule: (ruleId: string, enabled: boolean) => void;
  notifications: RiskNotification[];
  onAcknowledgeNotification: (id: string) => void;
  ledgerEntries: EvidenceLedgerEntry[];
}) {
  const [simOp, setSimOp] = useState("prepare_purchase_request");
  const [simAmount, setSimAmount] = useState(55000);
  const [simApproved, setSimApproved] = useState(false);
  const [simResult, setSimResult] = useState<PolicyEvaluationResult | null>(null);
  const [sevFilter, setSevFilter] = useState<NotificationSeverity | "all">("all");

  const filteredNotes = notifications.filter((n) => sevFilter === "all" || n.severity === sevFilter);

  return (
    <div className="space-y-6">
      {/* Policy Studio */}
      <Card ariaLabel="Deterministic policy studio">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader
            title={`Policy Studio — ${activePolicy.name}`}
            subtitle={`Deterministic deny-by-default engine (v${activePolicy.version}, ${activePolicy.rules.length} rules). Zero eval().`}
          />
          <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5">
            {BUILTIN_POLICY_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectTemplate(tpl)}
                className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  activePolicy.id === tpl.id
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {tpl.template}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid max-w-4xl gap-3 sm:grid-cols-4">
          <input
            value={simOp}
            onChange={(e) => setSimOp(e.target.value)}
            aria-label="Simulate operation"
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          />
          <input
            type="number"
            value={simAmount}
            onChange={(e) => setSimAmount(Number(e.target.value))}
            aria-label="Simulate amount"
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          />
          <label className="flex h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12px] font-medium text-[#475569]">
            <input
              type="checkbox"
              checked={simApproved}
              onChange={(e) => setSimApproved(e.target.checked)}
              className="accent-[#2563EB]"
            />
            Valid Approval
          </label>
          <Button
            variant="primary"
            size="md"
            onClick={() => setSimResult(onSimulatePolicy(simOp, simAmount, simApproved))}
          >
            <ShieldCheck className="h-4 w-4" /> Simulate Policy
          </Button>
        </div>

        {simResult && (
          <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[13px]">
            <StatusIndicator
              status={
                simResult.decision === "ALLOW"
                  ? "completed"
                  : simResult.decision === "DENY"
                    ? "blocked"
                    : "pending_approval"
              }
              label={simResult.decision}
            />
            <p className="mt-1.5 text-[#475569]">{simResult.explanation}</p>
          </div>
        )}
      </Card>

      {/* Consent & Approval Center */}
      <Card ariaLabel="Consent and multi-party approval center">
        <SectionHeader
          title={`Consent & Multi-Party Approvals (${approvals.length})`}
          subtitle="Parameter-bound human approval requests"
        />
        <div className="mt-3">
          {approvals.length === 0 ? (
            <EmptyState
              title="No approval requests yet"
              description="Run the Enterprise Procurement Demo in Delegation Explorer to trigger parameter-bound approvals."
            />
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {approvals.map((a) => (
                <li
                  key={a.approvalId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]"
                >
                  <div>
                    <span className="font-mono text-[#1D4ED8]">{a.approvalId}</span> ·{" "}
                    <span className="font-medium text-[#0F172A]">{a.parameters.operation}</span>{" "}
                    <span className="text-[#64748B]">(₹{a.parameters.transactionAmount ?? 0})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusIndicator
                      status={
                        a.status === "approved"
                          ? "completed"
                          : a.status === "pending"
                            ? "pending_approval"
                            : "blocked"
                      }
                      label={a.status}
                    />
                    {a.status === "pending" && (
                      <>
                        <Button size="sm" variant="primary" onClick={() => onApprove(a.approvalId)}>
                          Approve
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => onDeny(a.approvalId)}>
                          Deny
                        </Button>
                      </>
                    )}
                    {a.status === "approved" && (
                      <Button size="sm" variant="secondary" onClick={() => onWithdraw(a.approvalId)}>
                        Withdraw
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {/* Agent Control Center */}
      <Card ariaLabel="Agent control center">
        <SectionHeader
          title={`Agent Control Center (${agents.length} managed)`}
          subtitle="Pause, resume, or quarantine managed agents"
        />
        <div className="mt-3">
          {agents.length === 0 ? (
            <EmptyState
              title="No managed agents registered"
              description="Run the Procurement Demo to populate supervised procurement agents."
            />
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {agents.map((ag) => (
                <li
                  key={ag.agentId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#0F172A]">{ag.displayName}</span>
                      <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#64748B]">
                        {ag.autonomyLevel}
                      </span>
                      <StatusIndicator
                        status={ag.lifecycleState === "active" ? "active" : "blocked"}
                        label={ag.lifecycleState}
                      />
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">{ag.agentId}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => onSetAgentState(ag.agentId, "active")}>
                      Resume
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => onSetAgentState(ag.agentId, "paused")}>
                      Pause
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => onSetAgentState(ag.agentId, "quarantined")}>
                      Quarantine
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      {/* Automation Studio & Notification Center */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card ariaLabel="Automation rules">
          <SectionHeader
            title={`Automation Rules (${automationRules.length})`}
            subtitle={`${automationHistory.length} historical executions`}
          />
          <ul className="mt-3 divide-y divide-[#F1F5F9] text-[13px]">
            {automationRules.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                <span className="truncate text-[#0F172A]">{r.name}</span>
                <Button size="sm" variant="secondary" onClick={() => onToggleRule(r.id, !r.enabled)}>
                  {r.enabled ? "Enabled" : "Disabled"}
                </Button>
              </li>
            ))}
          </ul>
        </Card>

        <Card ariaLabel="Risk notification center">
          <div className="flex items-center justify-between gap-2">
            <SectionHeader title={`Risk Notifications (${filteredNotes.length})`} />
            <select
              aria-label="Filter notifications by severity"
              value={sevFilter}
              onChange={(e) => setSevFilter(e.target.value as NotificationSeverity | "all")}
              className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-[12px] text-[#0F172A]"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="mt-3">
            {filteredNotes.length === 0 ? (
              <EmptyState
                title="No alerts emitted yet"
                description="Alerts are generated strictly from real policy violations, risk spikes, and lifecycle events."
              />
            ) : (
              <ul className="divide-y divide-[#F1F5F9] text-[13px]">
                {filteredNotes.map((n) => (
                  <li key={n.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-medium text-[#0F172A]">{n.title}</span>
                      <p className="text-[12px] text-[#64748B]">{n.message}</p>
                    </div>
                    {!n.acknowledged ? (
                      <Button size="sm" variant="secondary" onClick={() => onAcknowledgeNotification(n.id)}>
                        Acknowledge
                      </Button>
                    ) : (
                      <StatusIndicator status="completed" label="Acked" />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {/* Specialized Agents Directory */}
      <Card ariaLabel="Specialized agents catalog">
        <SectionHeader
          title={`Specialized Agents (${SPECIALIZED_AGENT_CATALOG.filter((a) => a.implementationStatus === "implemented").length}/12 Implemented)`}
          subtitle={`Execution Evidence Ledger: ${ledgerEntries.length} recorded entries`}
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
              <tr>
                <th className="py-2 pr-4 font-medium">Agent Role</th>
                <th className="py-2 pr-4 font-medium">Responsibility</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {SPECIALIZED_AGENT_CATALOG.map((ag) => (
                <tr key={ag.id}>
                  <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{ag.role}</td>
                  <td className="py-2.5 pr-4 text-[#475569]">{ag.description}</td>
                  <td className="py-2.5">
                    <StatusIndicator
                      status={ag.implementationStatus === "implemented" ? "active" : "draft"}
                      label={ag.implementationStatus === "implemented" ? "Active" : "Planned"}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
