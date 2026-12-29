import React, { useState } from "react";
import { ShieldCheck, Sparkles } from "lucide-react";
import {
  Button,
  Card,
  MetricCard,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import {
  SUPPORTED_PROTOCOL_ADAPTERS,
  ENTERPRISE_INTEGRATION_TEMPLATES,
  INDUSTRY_SOLUTION_TEMPLATES,
  UNIVERSAL_PROVIDER_CATALOG,
  AiIntegrationAssistant,
  AgentCompatibilityLab,
  CrossOrganizationCoordinator,
  validateEndpointAgainstSsrf,
  type ProposedIntegrationConfig,
  type CompatibilityLabReport,
} from "@agenticvaradhi/sdk";

export const EcosystemHubPanel: React.FC = () => {
  const [specInput, setSpecInput] = useState(
    "OpenAPI 3.1 supplier quotation API: GET /quotes, POST /purchase-draft within synthetic budget."
  );
  const [proposal, setProposal] = useState<ProposedIntegrationConfig | null>(null);
  const [compatReport, setCompatReport] = useState<CompatibilityLabReport | null>(null);
  const [ssrfTestResult, setSsrfTestResult] = useState<string>("");

  const crossOrg = new CrossOrganizationCoordinator();
  const orgs = crossOrg.listOrganizations();

  function handleAnalyzeSpec() {
    const assistant = new AiIntegrationAssistant();
    setProposal(assistant.proposeFromUntrustedSpec(specInput, "External Supplier API"));
  }

  function handleRunCompatLab() {
    const lab = new AgentCompatibilityLab();
    setCompatReport(
      lab.runLocalQualification({
        agentId: "urn:agenticvaradhi:origin-c:partner",
        hasValidManifest: true,
        hasValidNetworkJson: true,
        endpointSafe: true,
        passportVerified: true,
        rejectsExpiredLease: true,
        rejectsInvalidSignature: true,
        rejectsReplay: true,
        enforcesRevocation: true,
      })
    );
    const blocked = validateEndpointAgainstSsrf("http://169.254.169.254/latest/meta-data/");
    setSsrfTestResult(`SSRF Guard on cloud metadata IP: safe=${blocked.safe} (${blocked.reason})`);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Protocol Adapters"
          value={SUPPORTED_PROTOCOL_ADAPTERS.length}
          sublabel="OAW, REST, OpenAPI, MCP, A2A"
        />
        <MetricCard
          label="Organizations"
          value={orgs.length}
          sublabel="Synthetic cross-org policies"
        />
        <MetricCard
          label="Integration Templates"
          value={ENTERPRISE_INTEGRATION_TEMPLATES.length + INDUSTRY_SOLUTION_TEMPLATES.length}
          sublabel="Enterprise + industry starters"
        />
        <MetricCard
          label="Provider Catalog"
          value={UNIVERSAL_PROVIDER_CATALOG.length}
          sublabel="BYOK & local OpenAI-compatible"
        />
      </div>

      <Card ariaLabel="AI integration assistant and compatibility lab">
        <SectionHeader
          title="AI Integration Assistant & Compatibility Lab"
          subtitle="Screen untrusted OpenAPI descriptions for prompt injection and validate partner agent security compliance."
          action={<StatusIndicator status="active" label="SSRF Guard Active" />}
        />

        <div className="mt-4 space-y-3">
          <label htmlFor="spec-assist" className="block text-[12px] font-medium text-[#475569]">
            Untrusted API / Spec Description
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="spec-assist"
              type="text"
              value={specInput}
              onChange={(e) => setSpecInput(e.target.value)}
              className="h-9 flex-1 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
            />
            <Button variant="primary" size="md" onClick={handleAnalyzeSpec}>
              <Sparkles className="h-3.5 w-3.5" /> Generate Proposal
            </Button>
            <Button variant="secondary" size="md" onClick={handleRunCompatLab}>
              <ShieldCheck className="h-3.5 w-3.5" /> Compatibility Lab
            </Button>
          </div>

          {proposal && (
            <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 font-mono text-[12px]">
              <span className={proposal.safe ? "text-[#15803D]" : "text-[#B91C1C]"}>
                [{proposal.schemaVersion}] safe={String(proposal.safe)} status={proposal.approvalStatus} caps={proposal.proposedCapabilities.join(", ")} — {proposal.reason}
              </span>
            </div>
          )}

          {compatReport && (
            <div className="space-y-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-[12px]">
              <p className="font-semibold text-[#15803D]">
                Compatibility Lab: {compatReport.verdict} ({compatReport.checksPassed}/{compatReport.checksTotal}) — {compatReport.disclaimer}
              </p>
              <p className="font-mono text-[#B45309]">{ssrfTestResult}</p>
            </div>
          )}
        </div>
      </Card>

      <Card ariaLabel="Protocol adapter maturity directory">
        <SectionHeader
          title="Protocol Adapter Maturity Matrix"
          subtitle="Verified protocol versions and implementation maturity"
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Protocol</th>
                <th className="py-2.5 pr-4 font-medium">Version</th>
                <th className="py-2.5 font-medium">Maturity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {SUPPORTED_PROTOCOL_ADAPTERS.slice(0, 6).map((a) => (
                <tr key={a.protocol}>
                  <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{a.protocol}</td>
                  <td className="py-2.5 pr-4 font-mono text-[12px] text-[#475569]">{a.version}</td>
                  <td className="py-2.5">
                    <StatusIndicator
                      status={a.maturity === "fully-implemented" ? "active" : "configured"}
                      label={a.maturity}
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
};
