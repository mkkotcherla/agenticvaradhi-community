import { useState } from "react";
import { FileSignature, ShieldCheck, Upload } from "lucide-react";
import {
  Button,
  Card,
  CodeBlock,
  EmptyState,
  ErrorBanner,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import type { CapabilityDefinition, CapabilityLease } from "@agenticvaradhi/capability-contracts";
import type { AgentIdentityRecord } from "@agenticvaradhi/crypto";
import { inspectLease, serializeLease, type LeaseIssueRequest } from "@agenticvaradhi/lease-authority";
import { resolveRuntimeOrigins } from "@agenticvaradhi/agent-runtime";

export function LeaseWorkbenchPanel({
  identities,
  capabilities,
  issuedLeases,
  onIssueLease,
  onImportLease,
  onSelectForVerification,
}: {
  identities: AgentIdentityRecord[];
  capabilities: CapabilityDefinition[];
  issuedLeases: CapabilityLease[];
  onIssueLease: (req: LeaseIssueRequest) => Promise<CapabilityLease>;
  onImportLease: (rawJson: string) => CapabilityLease;
  onSelectForVerification: (lease: CapabilityLease) => void;
}) {
  const firstCap = capabilities[0];
  const [issuerId, setIssuerId] = useState(identities[0]?.agentId ?? "");
  const [capId, setCapId] = useState(firstCap?.id ?? "");
  const [subjectId, setSubjectId] = useState("urn:attestlease:agent:workbench-session");
  const [audience, setAudience] = useState(
    firstCap?.ownerOrigin ?? resolveRuntimeOrigins().serviceAgentOrigin
  );
  const [selectedOps, setSelectedOps] = useState<string[]>(
    firstCap ? [firstCap.operations[0].name] : []
  );
  const [resourcePattern, setResourcePattern] = useState(
    firstCap ? `${firstCap.allowedResourcePrefixes[0]}*` : "records/public/*"
  );
  const [ttlSeconds, setTtlSeconds] = useState(120);
  const [maxInvocations, setMaxInvocations] = useState(2);
  const [importText, setImportText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeCap = capabilities.find((c) => c.id === capId) ?? firstCap;

  function handleCapChange(newCapId: string) {
    setCapId(newCapId);
    const cap = capabilities.find((c) => c.id === newCapId);
    if (cap) {
      setAudience(cap.ownerOrigin);
      setSelectedOps([cap.operations[0].name]);
      setResourcePattern(`${cap.allowedResourcePrefixes[0]}*`);
      setTtlSeconds(Math.min(120, cap.maxTtlSeconds));
      setMaxInvocations(Math.min(2, cap.maxInvocationsCap));
    }
  }

  function toggleOp(opName: string) {
    setSelectedOps((prev) =>
      prev.includes(opName) ? prev.filter((o) => o !== opName) : [...prev, opName]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const effectiveIssuer = issuerId || identities[0]?.agentId || "";
      const lease = await onIssueLease({
        issuerId: effectiveIssuer,
        subjectId: subjectId.trim(),
        subjectOrigin: window.location.origin,
        audience: audience.trim(),
        capability: activeCap.id,
        allowedOperations: selectedOps,
        resources: [resourcePattern.trim()],
        maxInvocations: Number(maxInvocations),
        ttlSeconds: Number(ttlSeconds),
      });
      setSuccessMsg(`Signed lease ${lease.leaseId} issued (key ${lease.signature.keyId}).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function handleImport() {
    setError(null);
    setSuccessMsg(null);
    try {
      const imported = onImportLease(importText);
      setSuccessMsg(`Imported lease ${imported.leaseId}.`);
      setImportText("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="space-y-6">
      <Card ariaLabel="Issue signed capability lease">
        <SectionHeader
          title="Issue Signed Capability Lease"
          subtitle="Mint time-bound, canonically serialized, ECDSA P-256 signed capability leases bounded by capability policy."
          action={<StatusIndicator status="active" label="v1 Contract" />}
        />

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid max-w-4xl gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-[12px] font-medium text-[#475569]">
              <span>Issuer Identity</span>
              <select
                value={issuerId || identities[0]?.agentId || ""}
                onChange={(e) => setIssuerId(e.target.value)}
                className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                {identities.map((id) => (
                  <option key={id.agentId} value={id.agentId}>
                    {id.displayName} ({id.activeKeyId})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-[12px] font-medium text-[#475569]">
              <span>Target Capability</span>
              <select
                value={activeCap?.id ?? ""}
                onChange={(e) => handleCapChange(e.target.value)}
                className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                {capabilities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.id})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-[12px] font-medium text-[#475569]">
              <span>Subject Agent ID</span>
              <input
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-[12px] font-medium text-[#475569]">
              <span>Intended Audience (Exact Origin)</span>
              <input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-[12px] font-medium text-[#475569]">
              <span>Resource Constraint Pattern</span>
              <input
                value={resourcePattern}
                onChange={(e) => setResourcePattern(e.target.value)}
                className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                <span>TTL (seconds)</span>
                <input
                  type="number"
                  min={5}
                  max={activeCap?.maxTtlSeconds ?? 600}
                  value={ttlSeconds}
                  onChange={(e) => setTtlSeconds(Number(e.target.value))}
                  className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
              </label>
              <label className="space-y-1 text-[12px] font-medium text-[#475569]">
                <span>Max Invocations</span>
                <input
                  type="number"
                  min={1}
                  max={activeCap?.maxInvocationsCap ?? 10}
                  value={maxInvocations}
                  onChange={(e) => setMaxInvocations(Number(e.target.value))}
                  className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
                />
              </label>
            </div>
          </div>

          {activeCap && (
            <div className="space-y-1.5">
              <p className="text-[12px] font-medium text-[#475569]">
                Permitted Operations (Explicit — No Wildcards)
              </p>
              <div className="flex flex-wrap gap-2">
                {activeCap.operations.map((op) => {
                  const checked = selectedOps.includes(op.name);
                  return (
                    <label
                      key={op.name}
                      className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-[12px] transition-colors ${
                        checked
                          ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOp(op.name)}
                        className="accent-[#2563EB]"
                      />
                      <span className="font-mono">{op.name}</span>
                      <span className="text-[11px] opacity-75">({op.effect})</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" size="md" disabled={busy || selectedOps.length === 0}>
              <FileSignature className="h-4 w-4" />
              {busy ? "Signing Lease..." : "Issue Signed Lease"}
            </Button>
            {successMsg && <span className="text-[12px] font-medium text-[#15803D]">{successMsg}</span>}
          </div>
          {error && <ErrorBanner title="Lease issuance rejected" message={error} />}
        </form>
      </Card>

      <Card ariaLabel="Issued and imported leases">
        <SectionHeader
          title={`Issued & Imported Leases (${issuedLeases.length})`}
          subtitle="Select any lease to verify locally or execute across Origin B"
        />
        <div className="mt-4">
          {issuedLeases.length === 0 ? (
            <EmptyState
              title="No leases issued yet"
              description="Issue a signed capability lease above or import a JSON lease below."
            />
          ) : (
            <ul className="divide-y divide-[#F1F5F9]">
              {issuedLeases.map((lease) => {
                const info = inspectLease(lease);
                return (
                  <li key={lease.leaseId} className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[13px] font-semibold text-[#1D4ED8]">
                          {lease.leaseId}
                        </span>
                        <span className="ml-2 text-[12px] text-[#64748B]">{lease.capability}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusIndicator
                          status={info.lifecycleState === "active" ? "active" : "expired"}
                          label={`${info.lifecycleState} (${info.remainingSeconds}s)`}
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onSelectForVerification(lease)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Verify &amp; Execute
                        </Button>
                      </div>
                    </div>
                    <p className="mt-1 text-[12px] text-[#64748B]">
                      Ops: <span className="font-mono text-[#0F172A]">{lease.allowedOperations.join(", ")}</span> ·
                      Audience: <span className="font-mono text-[#0F172A]">{lease.audience}</span> ·
                      Key: <span className="font-mono text-[#0F172A]">{lease.signature.keyId}</span>
                    </p>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[12px] font-medium text-[#475569] hover:text-[#0F172A]">
                        Inspect Canonical Signed JSON
                      </summary>
                      <div className="mt-2">
                        <CodeBlock label="Signed Lease Envelope" code={serializeLease(lease)} />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>

      <Card ariaLabel="Import lease JSON">
        <SectionHeader
          title="Import Lease JSON"
          subtitle='Paste an exported "attestlease.capability-lease/v1" JSON envelope to inspect or verify.'
        />
        <div className="mt-3 space-y-3">
          <textarea
            aria-label="Paste serialized lease JSON"
            rows={3}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"schemaVersion": "attestlease.capability-lease/v1", ...}'
            className="w-full rounded-lg border border-[#CBD5E1] bg-white p-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          />
          <Button variant="secondary" size="sm" onClick={handleImport} disabled={!importText.trim()}>
            <Upload className="h-3.5 w-3.5" /> Import Lease
          </Button>
        </div>
      </Card>
    </div>
  );
}
