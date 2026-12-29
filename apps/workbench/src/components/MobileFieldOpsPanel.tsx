import React, { useState } from "react";
import { MapPin, Play, CheckCircle2 } from "lucide-react";
import {
  Button,
  Card,
  MetricCard,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import {
  MOBILE_AGENT_TEMPLATES,
  MobilePermissionConsentManager,
  collectMobileContext,
  runMobileFieldOperationsWorkflow,
  type FieldOpsStep,
} from "@agenticvaradhi/sdk";

export const MobileFieldOpsPanel: React.FC = () => {
  const [locationGranted, setLocationGranted] = useState(false);
  const [deviceStatus, setDeviceStatus] = useState<string>("");
  const [fieldSteps, setFieldSteps] = useState<FieldOpsStep[]>([]);
  const [receipt, setReceipt] = useState<string>("");
  const [disclaimer, setDisclaimer] = useState<string>("");

  async function handleCheckRealDeviceContext(nextGrant: boolean) {
    setLocationGranted(nextGrant);
    const consent = new MobilePermissionConsentManager();
    if (nextGrant) consent.grant("location-coarse");
    else consent.withdraw("location-coarse");
    const rec = await collectMobileContext({
      consent,
      organizationId: "org-utilities-syn",
      userRole: "field-engineer",
      taskId: "SYN-INSP-42",
      dataClassification: "internal",
    });
    setDeviceStatus(
      `[${rec.telemetrySource}] network=${rec.network} · battery=${String(rec.batteryLevel)} · location=${typeof rec.permittedLocation === "string" ? rec.permittedLocation : rec.permittedLocation.regionLabel}`
    );
  }

  async function handleRunFieldOpsDemo() {
    const res = await runMobileFieldOperationsWorkflow();
    setFieldSteps(res.steps);
    setReceipt(res.receiptDigestSha256);
    setDisclaimer(res.syntheticDisclaimer);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Mobile Agent Templates"
          value={MOBILE_AGENT_TEMPLATES.length}
          sublabel="1 hybrid AI · 6 deterministic"
        />
        <MetricCard
          label="Location Consent"
          value={locationGranted ? "Granted" : "Withdrawn"}
          sublabel="Explicit opt-in, instant withdrawal"
        />
        <MetricCard
          label="Reconnect Policy"
          value="Mandatory"
          sublabel="Expired leases blocked after offline sync"
        />
      </div>

      <Card ariaLabel="Mobile consent and offline recovery controls">
        <SectionHeader
          title="Device Context & Offline Field Operations"
          subtitle="Collect real browser telemetry with explicit consent and verify 12-step offline checkpointing and reconnect authorization revalidation."
          action={<StatusIndicator status="active" label="PWA Ready" />}
        />

        <div className="mt-4 flex flex-wrap gap-3">
          <Button
            variant="secondary"
            size="md"
            onClick={() => handleCheckRealDeviceContext(!locationGranted)}
          >
            <MapPin className="h-4 w-4" />
            {locationGranted ? "Withdraw Coarse Location Consent" : "Grant Coarse Location Consent"}
          </Button>
          <Button variant="primary" size="md" onClick={handleRunFieldOpsDemo}>
            <Play className="h-4 w-4" /> Run 12-Step Offline Recovery Workflow
          </Button>
        </div>

        {deviceStatus && (
          <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-[12px] text-[#0F172A]">
            {deviceStatus}
          </div>
        )}
      </Card>

      {fieldSteps.length > 0 && (
        <Card ariaLabel="Mobile field operations execution steps">
          <SectionHeader
            title={`12-Step Field Operations Complete`}
            subtitle={`SHA-256 Receipt: ${receipt.slice(0, 20)}… · ${disclaimer}`}
            action={<StatusIndicator status="completed" label="Revalidated" />}
          />
          <ol className="mt-4 divide-y divide-[#F1F5F9]">
            {fieldSteps.map((s) => (
              <li key={s.step} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-[13px]">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] font-mono text-[11px] font-semibold text-[#475569]">
                    {s.step}
                  </span>
                  <div>
                    <p className="font-medium text-[#0F172A]">{s.title}</p>
                    <p className="text-[12px] text-[#64748B]">{s.detail}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#15803D]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {s.status}
                </span>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
};
