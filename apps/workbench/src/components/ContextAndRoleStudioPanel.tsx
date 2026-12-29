import React, { useState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  Button,
  Card,
  MetricCard,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import {
  ALL_CONTEXT_TYPES,
  INDUSTRY_CONTEXT_PACKS,
  UniversalContextEngine,
  ContextExecutionRouter,
  WebBrowserContextAdapter,
  AgenticRoleStudio,
} from "@agenticvaradhi/sdk";

export const ContextAndRoleStudioPanel: React.FC = () => {
  const [selectedPackId, setSelectedPackId] = useState("pack-procurement");
  const [snapshotSummary, setSnapshotSummary] = useState<string>("");
  const [routingSummary, setRoutingSummary] = useState<string>("");
  const [deviceSummary, setDeviceSummary] = useState<string>("");

  const activePack =
    INDUSTRY_CONTEXT_PACKS.find((p) => p.packId === selectedPackId) ?? INDUSTRY_CONTEXT_PACKS[0];

  async function handleRunContextDemo() {
    const engine = new UniversalContextEngine();
    await engine.register({
      id: "ctx-org-policy",
      type: "organization",
      key: "budget-cap",
      owner: "finance-ops",
      organizationId: "org-purchasing",
      source: "erp-policy",
      provenance: "verified-org-policy",
      factKind: "verified-fact",
      data: { maxBudgetInr: 80000 },
      sensitivity: "internal",
      allowedRoles: ["procurement-buyer", "procurement-supervisor"],
    });
    await engine.register({
      id: "ctx-private-hr",
      type: "data",
      key: "payroll-secret",
      owner: "hr-admin",
      organizationId: "org-purchasing",
      source: "hr-vault",
      provenance: "hr-system",
      factKind: "verified-fact",
      data: { note: "Restricted payroll" },
      sensitivity: "restricted",
      allowedRoles: ["hr-admin"],
    });

    const snap = await engine.buildSelectiveSnapshot({
      agentId: "urn:agenticvaradhi:buyer-1",
      organizationId: "org-purchasing",
      role: "procurement-buyer",
      capability: "attestlease:procurement:operations",
      maxSensitivity: "internal",
    });
    setSnapshotSummary(
      `Snapshot ${snap.snapshotId}: disclosed ${snap.records.length} authorized record(s), redacted ${snap.redactedCount} restricted/cross-org record(s), digest ${snap.snapshotDigestSha256.slice(0, 16)}…`
    );

    const roleStudio = new AgenticRoleStudio();
    roleStudio.defineRole({
      roleId: "procurement-buyer",
      version: "1.0.0",
      displayName: "Procurement Buyer Agent",
      actorKind: "autonomous-agent",
      responsibilities: ["Compare vendor quotes", "Draft bounded POs"],
      permittedCapabilities: ["attestlease:procurement:operations"],
      deniedCapabilities: ["erp:wire:unapproved"],
      requiredApprovalFor: ["execute_purchase"],
      maxDataSensitivity: "internal",
      organizationId: "org-purchasing",
      maxDelegationDepth: 1,
      incompatibleRoles: ["finance-approver"],
      active: true,
    });
    const eff = roleStudio.resolveEffectiveRole("procurement-buyer");

    const router = new ContextExecutionRouter();
    const confRoute = router.selectEnvironment({
      authorized: true,
      contextFresh: true,
      requiresLlm: true,
      dataSensitivity: "confidential",
      networkOnline: true,
      localOllamaAvailable: true,
      privateEndpointConfigured: false,
      zeroCostMode: true,
    });
    setRoutingSummary(
      `Effective capabilities: ${eff.permittedCapabilities.join(", ")} (max sensitivity: ${eff.maxDataSensitivity}) · Confidential routing → ${confRoute.environment} (${confRoute.code}).`
    );

    const dev = await new WebBrowserContextAdapter().readDeviceContext();
    setDeviceSummary(
      `Cross-Device Adapter (${dev.platform}): connectivity=${dev.connectivity}, battery=${String(dev.batteryLevel)}, thermal=${dev.thermalState} (unsupported sensors reported honestly as unavailable).`
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Context Layers"
          value={ALL_CONTEXT_TYPES.length}
          sublabel="Versioned with provenance & expiry"
        />
        <MetricCard
          label="Role Scope Dimensions"
          value={16}
          sublabel="Deterministic SoD & attenuation"
        />
        <MetricCard
          label="Industry Context Packs"
          value={INDUSTRY_CONTEXT_PACKS.length}
          sublabel="3 functional E2E · 17 starter templates"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card ariaLabel="Selective context and role resolver">
            <SectionHeader
              title="Resolve Selective Context & Role Scope"
              subtitle="Test how restricted data is redacted before crossing agent or organization boundaries."
              action={<StatusIndicator status="active" label="Selective Disclosure" />}
            />

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <select
                aria-label="Select Industry Context Pack"
                value={selectedPackId}
                onChange={(e) => setSelectedPackId(e.target.value)}
                className="h-9 min-w-[240px] rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              >
                {INDUSTRY_CONTEXT_PACKS.map((p) => (
                  <option key={p.packId} value={p.packId}>
                    {p.industry} ({p.implementationStatus})
                  </option>
                ))}
              </select>
              <Button variant="primary" size="md" onClick={handleRunContextDemo}>
                <ShieldCheck className="h-4 w-4" /> Resolve Context &amp; Route
              </Button>
            </div>

            {snapshotSummary && (
              <div className="mt-4 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-[12px]">
                <div className="py-2.5">
                  <p className="font-medium text-[#0F172A]">Selective Context Snapshot</p>
                  <p className="mt-0.5 font-mono text-[#15803D]">{snapshotSummary}</p>
                </div>
                <div className="py-2.5">
                  <p className="font-medium text-[#0F172A]">Role Scope &amp; Execution Routing</p>
                  <p className="mt-0.5 font-mono text-[#1D4ED8]">{routingSummary}</p>
                </div>
                <div className="py-2.5">
                  <p className="font-medium text-[#0F172A]">Cross-Device Telemetry</p>
                  <p className="mt-0.5 font-mono text-[#475569]">{deviceSummary}</p>
                </div>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card ariaLabel="Selected industry context pack details">
            <SectionHeader
              title={activePack.industry}
              subtitle={activePack.implementationStatus === "functional-e2e" ? "Functional E2E Pack" : "Configurable Starter Template"}
            />
            <dl className="mt-3 divide-y divide-[#F1F5F9] text-[13px]">
              <div className="py-2.5">
                <dt className="text-[12px] text-[#64748B]">Roles</dt>
                <dd className="mt-0.5 font-medium text-[#0F172A]">{activePack.roles.join(", ")}</dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[12px] text-[#64748B]">Required Context Layers</dt>
                <dd className="mt-0.5 text-[#475569]">{activePack.requiredContextTypes.join(", ")}</dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[12px] text-[#64748B]">Recovery Strategy</dt>
                <dd className="mt-0.5 text-[#475569]">{activePack.recoveryStrategy}</dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[12px] text-[#64748B]">Regulatory Scope</dt>
                <dd className="mt-0.5 text-[12px] text-[#64748B]">{activePack.regulatoryDisclaimer}</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
};
