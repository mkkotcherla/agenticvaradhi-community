import { useState } from "react";
import { ShieldCheck, Send } from "lucide-react";
import {
  Button,
  Card,
  CodeBlock,
  EmptyState,
  ErrorBanner,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import type { CapabilityLease } from "@agenticvaradhi/capability-contracts";
import type { LeaseVerificationReport } from "@agenticvaradhi/policy-engine";
import type { CrossOriginResponse } from "@agenticvaradhi/agent-runtime";

export function VerificationWorkbenchPanel({
  selectedLease,
  onVerifyLocal,
  onExecuteCrossOrigin,
}: {
  selectedLease: CapabilityLease | null;
  onVerifyLocal: (
    lease: CapabilityLease | null,
    op: string,
    resource: string,
    tamperMode: "none" | "tamper-op" | "wrong-audience" | "expired" | "missing"
  ) => Promise<LeaseVerificationReport>;
  onExecuteCrossOrigin: (
    lease: CapabilityLease | null,
    op: string,
    resource: string,
    tamperMode: "none" | "tamper-op" | "wrong-audience" | "expired" | "missing"
  ) => Promise<CrossOriginResponse>;
}) {
  const [operation, setOperation] = useState(selectedLease?.allowedOperations[0] ?? "list_records");
  const [resource, setResource] = useState("records/public/oaw-spec-summary");
  const [tamperMode, setTamperMode] = useState<
    "none" | "tamper-op" | "wrong-audience" | "expired" | "missing"
  >("none");
  const [localReport, setLocalReport] = useState<LeaseVerificationReport | null>(null);
  const [xoriginResponse, setXoriginResponse] = useState<CrossOriginResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function runLocalVerify() {
    setError(null);
    setBusy(true);
    try {
      const rep = await onVerifyLocal(selectedLease, operation.trim(), resource.trim(), tamperMode);
      setLocalReport(rep);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function runCrossOriginExec() {
    setError(null);
    setBusy(true);
    try {
      const res = await onExecuteCrossOrigin(
        selectedLease,
        operation.trim(),
        resource.trim(),
        tamperMode
      );
      setXoriginResponse(res);
      if (res.verification) {
        setLocalReport(res.verification);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card ariaLabel="Independent verification and tamper controls">
        <SectionHeader
          title="Verification & Tamper Controls"
          subtitle="Test valid leases or adversarial tamper, expiry, and missing-lease attacks against Origin B's independent verifier."
          action={<StatusIndicator status="active" label="Deny-by-Default" />}
        />

        <div className="mt-4">
          {!selectedLease && tamperMode !== "missing" ? (
            <EmptyState
              title="No lease selected"
              description="Issue a lease in Capability Leases and click 'Verify & Execute', or select 'Missing Lease' below to test deny-by-default rejection."
            />
          ) : (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-[12px] text-[#475569]">
              Selected Lease:{" "}
              <span className="font-mono font-medium text-[#1D4ED8]">
                {selectedLease?.leaseId ?? "(none — testing missing lease)"}
              </span>
              {selectedLease && (
                <span className="ml-2 text-[#64748B]">({selectedLease.capability})</span>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 grid max-w-4xl gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-[12px] font-medium text-[#475569]">
            <span>Requested Operation</span>
            <input
              value={operation}
              onChange={(e) => setOperation(e.target.value)}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-[12px] font-medium text-[#475569]">
            <span>Target Resource Path</span>
            <input
              value={resource}
              onChange={(e) => setResource(e.target.value)}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-[12px] font-medium text-[#475569]">
            <span>Adversarial Test Mode</span>
            <select
              value={tamperMode}
              onChange={(e) => setTamperMode(e.target.value as typeof tamperMode)}
              className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="none">Valid Signed Lease (No Tampering)</option>
              <option value="tamper-op">Forge: Mutate Operations (1-Byte Tamper)</option>
              <option value="wrong-audience">Spoof: Mutate Audience Origin</option>
              <option value="expired">Expired Timestamp Attack</option>
              <option value="missing">Missing Lease (Unauthorized Call)</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" size="md" disabled={busy} onClick={runLocalVerify}>
            <ShieldCheck className="h-4 w-4" /> Run Local Verifier
          </Button>
          <Button variant="primary" size="md" disabled={busy} onClick={runCrossOriginExec}>
            <Send className="h-4 w-4" /> Execute Across Origin B
          </Button>
        </div>

        {error && (
          <div className="mt-4">
            <ErrorBanner title="Verification / cross-origin error" message={error} />
          </div>
        )}
      </Card>

      {localReport && (
        <Card ariaLabel="Independent verification check results">
          <SectionHeader
            title="Independent Verification Checks"
            subtitle={localReport.summary}
            action={
              <StatusIndicator
                status={localReport.decision === "ALLOW" ? "completed" : "blocked"}
                label={`${localReport.decision}${localReport.errorCode ? ` · ${localReport.errorCode}` : ""}`}
              />
            }
          />
          <ul className="mt-4 divide-y divide-[#F1F5F9]">
            {localReport.checks.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                <div>
                  <span className="font-medium text-[#0F172A]">{c.label}</span>
                  <p className="text-[12px] text-[#64748B]">{c.detail}</p>
                </div>
                <StatusIndicator status={c.passed ? "completed" : "failed"} label={c.code} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-[#B45309]">{localReport.securityNotice}</p>
        </Card>
      )}

      {xoriginResponse && (
        <Card ariaLabel="Origin B cross-origin response">
          <SectionHeader
            title={`Origin B Cross-Origin Response (${xoriginResponse.correlationId})`}
            subtitle={`State v${xoriginResponse.stateVersion ?? "?"}`}
            action={
              <StatusIndicator
                status={xoriginResponse.ok ? "completed" : "blocked"}
                label={xoriginResponse.decision}
              />
            }
          />
          <div className="mt-3">
            <CodeBlock
              label="Cross-Origin Receipt (JSON)"
              code={JSON.stringify(
                {
                  ok: xoriginResponse.ok,
                  decision: xoriginResponse.decision,
                  errorCode: xoriginResponse.errorCode,
                  result: xoriginResponse.result,
                  trace: xoriginResponse.trace,
                },
                null,
                2
              )}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
