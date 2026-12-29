import React, { useState } from "react";
import { Sparkles, CheckCircle2 } from "lucide-react";
import {
  Button,
  Card,
  CodeBlock,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import {
  VisualAgentBuilder,
  VisualApiBuilder,
  OawManifestNetworkBuilder,
  OpenApiToMcpConverter,
  SdkCodeExporter,
  type VisualAgentDefinition,
} from "@agenticvaradhi/sdk";

export const DevStudioPanel: React.FC = () => {
  const [agentPrompt, setAgentPrompt] = useState(
    "Create a procurement analyst agent that lists suppliers and drafts bounded laptop purchases"
  );
  const [generatedAgent, setGeneratedAgent] = useState<VisualAgentDefinition | null>(null);
  const [mcpSummary, setMcpSummary] = useState<string>("");
  const [oawSummary, setOawSummary] = useState<string>("");
  const [exportedCode, setExportedCode] = useState<string>("");

  function handleBuildFullStudioPipeline() {
    const agentBuilder = new VisualAgentBuilder();
    const agent = agentBuilder.generateFromNaturalLanguage(agentPrompt);
    setGeneratedAgent(agent);

    const apiBuilder = new VisualApiBuilder();
    const sampleSpec = {
      schemaVersion: "agenticvaradhi.api-spec/v1" as const,
      title: "Synthetic Procurement API",
      version: "1.0.0",
      baseUrl: "https://api.supplier.example.com",
      endpoints: [
        {
          operationId: "discover_suppliers",
          method: "GET" as const,
          path: "/api/v1/suppliers",
          summary: "List verified synthetic suppliers",
          riskClass: "low" as const,
          requestSchema: { type: "object" },
          responseSchema: { type: "object" },
        },
        {
          operationId: "prepare_purchase_request",
          method: "POST" as const,
          path: "/api/v1/purchase-drafts",
          summary: "Create synthetic purchase draft",
          riskClass: "medium" as const,
          requestSchema: {
            type: "object",
            properties: { supplier: { type: "string" }, amountInr: { type: "number" } },
          },
          responseSchema: { type: "object" },
        },
      ],
    };

    const openApiDoc = apiBuilder.exportOpenApi31(sampleSpec);
    const mcp = new OpenApiToMcpConverter().convert(apiBuilder.importOpenApi31(openApiDoc));
    setMcpSummary(
      `MCP Server "${mcp.serverName}" (${mcp.protocolVersion}): ${mcp.tools.length} governed tools (${mcp.tools.map((t) => t.name).join(", ")}), ${mcp.resources.length} resource, ${mcp.prompts.length} prompt.`
    );

    const oaw = new OawManifestNetworkBuilder().buildArtifacts({
      brand: "AgenticVaradhi Generated Studio Agent",
      networkName: "studio_procurement_net",
      frontManAgent: agent,
    });
    setOawSummary(
      `OAW MVP Profile 0.3 manifest & network JSON (valid=${String(oaw.valid)}, front_man=${String((oaw.manifestJson.networks as Array<{ front_man: string }>)[0]?.front_man)}).`
    );

    setExportedCode(new SdkCodeExporter().exportTypeScriptClient(sampleSpec, agent));
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card ariaLabel="Declarative agent and MCP pipeline generator">
            <SectionHeader
              title="Declarative Agent & MCP Generator"
              subtitle="Generate structured agent definitions, OpenAPI 3.1 → MCP servers, OAW manifests, and TypeScript SDK clients without executing arbitrary code."
              action={<StatusIndicator status="active" label="Declarative Only" />}
            />

            <div className="mt-4 space-y-3">
              <label
                htmlFor="studio-agent-prompt"
                className="block text-[12px] font-medium text-[#475569]"
              >
                Agent Specification
              </label>
              <textarea
                id="studio-agent-prompt"
                aria-label="Natural language agent specification"
                rows={3}
                value={agentPrompt}
                onChange={(e) => setAgentPrompt(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-[14px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] text-[#64748B]">
                  Sensitive capabilities require explicit approval before activation.
                </p>
                <Button variant="primary" size="md" onClick={handleBuildFullStudioPipeline}>
                  <Sparkles className="h-3.5 w-3.5" /> Generate Agent, MCP &amp; SDK
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card ariaLabel="Pipeline stages">
            <SectionHeader title="Generated Artifacts" subtitle="Deterministic pipeline outputs" />
            <ul className="mt-3 divide-y divide-[#F1F5F9] text-[13px] text-[#475569]">
              <li className="flex items-center justify-between py-2.5">
                <span>1. Declarative Agent Definition</span>
                <span className="font-mono text-[11px] text-[#64748B]">JSON Schema</span>
              </li>
              <li className="flex items-center justify-between py-2.5">
                <span>2. OpenAPI 3.1 → MCP Tools</span>
                <span className="font-mono text-[11px] text-[#64748B]">JSON-RPC 2.0</span>
              </li>
              <li className="flex items-center justify-between py-2.5">
                <span>3. OAW Manifest &amp; Network</span>
                <span className="font-mono text-[11px] text-[#64748B]">Profile 0.3</span>
              </li>
              <li className="flex items-center justify-between py-2.5">
                <span>4. TypeScript Client SDK</span>
                <span className="font-mono text-[11px] text-[#64748B]">Typed Export</span>
              </li>
            </ul>
          </Card>
        </div>
      </div>

      {generatedAgent && (
        <Card ariaLabel="Generated studio artifacts">
          <SectionHeader
            title={`${generatedAgent.displayName} (${generatedAgent.role})`}
            subtitle={`Approval status: ${generatedAgent.approvalStatus}`}
            action={<StatusIndicator status="completed" label="Artifacts Generated" />}
          />
          <ul className="mt-3 divide-y divide-[#F1F5F9] text-[13px]">
            <li className="flex items-start gap-2 py-2.5 text-[#15803D]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{mcpSummary}</span>
            </li>
            <li className="flex items-start gap-2 py-2.5 text-[#1D4ED8]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{oawSummary}</span>
            </li>
          </ul>
          <div className="mt-4">
            <CodeBlock label="Exported TypeScript SDK Client" code={exportedCode} />
          </div>
        </Card>
      )}
    </div>
  );
};
