/**
 * AgenticVaradhi OAW-07A — Agentic Development & Integration Studio Builder.
 * Generates strictly validated declarative configurations (ZERO arbitrary AI-generated code execution).
 */

import { AiValidationFramework } from "@agenticvaradhi/ai-validation";
import { validateEndpointAgainstSsrf } from "@agenticvaradhi/ecosystem";

// ==================== 1. VISUAL AGENT BUILDER & NL GENERATOR ====================

export interface VisualAgentDefinition {
  schemaVersion: "agenticvaradhi.agent-def/v1";
  agentId: string;
  displayName: string;
  role: string;
  instructions: string;
  capabilities: string[];
  allowedOperations: string[];
  sensitiveCapabilities: string[];
  approvalStatus: "approved" | "pending-sensitive-approval";
  approvedBy?: string;
  maxSteps: number;
  createdAt: string;
}

const SENSITIVE_OPERATIONS = new Set([
  "execute_purchase",
  "create_purchase_draft",
  "delete_record",
  "revoke_lease",
  "pod_restart",
]);

export class VisualAgentBuilder {
  createAgentDefinition(input: {
    agentId: string;
    displayName: string;
    role: string;
    instructions: string;
    capabilities: string[];
    allowedOperations: string[];
    maxSteps?: number;
  }): VisualAgentDefinition {
    if (!input.agentId.trim() || !input.displayName.trim() || input.capabilities.length === 0) {
      throw new Error("INVALID_AGENT_DEF: agentId, displayName, and at least one capability are required.");
    }
    const sensitive = input.allowedOperations.filter((op) => SENSITIVE_OPERATIONS.has(op));
    return {
      schemaVersion: "agenticvaradhi.agent-def/v1",
      agentId: input.agentId,
      displayName: input.displayName,
      role: input.role,
      instructions: input.instructions,
      capabilities: [...input.capabilities],
      allowedOperations: [...input.allowedOperations],
      sensitiveCapabilities: sensitive,
      approvalStatus: sensitive.length > 0 ? "pending-sensitive-approval" : "approved",
      maxSteps: Math.min(Math.max(input.maxSteps ?? 8, 1), 15),
      createdAt: new Date().toISOString(),
    };
  }

  approveSensitiveAgent(def: VisualAgentDefinition, approverId: string): VisualAgentDefinition {
    if (!approverId.trim()) throw new Error("APPROVER_REQUIRED");
    return { ...structuredClone(def), approvalStatus: "approved", approvedBy: approverId };
  }

  generateFromNaturalLanguage(prompt: string): VisualAgentDefinition {
    const val = new AiValidationFramework();
    const inj = val.assessPromptInjection(prompt);
    if (inj.flagged) {
      throw new Error(`PROMPT_INJECTION_BLOCKED: Refused to generate agent from unsafe prompt (${inj.matchedIndicators.join(", ")}).`);
    }
    const lower = prompt.toLowerCase();
    const wantsPurchase = lower.includes("purchase") || lower.includes("order") || lower.includes("draft");
    const ops = wantsPurchase ? ["list_suppliers", "get_quotes", "create_purchase_draft"] : ["list_suppliers", "get_quotes"];
    return this.createAgentDefinition({
      agentId: `urn:agenticvaradhi:agent:gen-${Date.now().toString(36)}`,
      displayName: wantsPurchase ? "Procurement Draft Agent" : "Supplier Discovery Agent",
      role: wantsPurchase ? "procurement-buyer" : "procurement-analyst",
      instructions: `Operate strictly within bounded capabilities for objective: ${prompt.trim().slice(0, 140)}`,
      capabilities: ["attestlease:procurement:operations"],
      allowedOperations: ops,
    });
  }
}

// ==================== 2. MULTI-AGENT NETWORK & OAW MANIFEST BUILDER ====================

export interface BuiltOawArtifacts {
  manifestJson: Record<string, unknown>;
  networkJson: Record<string, unknown>;
  valid: boolean;
  validationErrors: string[];
}

export class OawManifestNetworkBuilder {
  buildArtifacts(input: {
    brand: string;
    networkName: string;
    frontManAgent: VisualAgentDefinition;
    downstreamAgents?: VisualAgentDefinition[];
    routerBaseUrl?: string;
    modelName?: string;
    allowedPeers?: string[];
  }): BuiltOawArtifacts {
    const errors: string[] = [];
    const router = input.routerBaseUrl ?? "https://openrouter.ai/api/v1";
    if (!router.startsWith("https://")) errors.push("Router base_url must use HTTPS.");
    if (!/^[a-z0-9_]+$/.test(input.networkName)) errors.push("networkName must be lowercase alphanumeric/underscore.");

    const allAgents = [input.frontManAgent, ...(input.downstreamAgents ?? [])];
    const tools = allAgents.map((a, idx) => ({
      name: a.agentId.replace(/[^a-zA-Z0-9_]/g, "_").slice(-32),
      function: {
        description: `${a.displayName} (${a.role})`,
        parameters: { type: "object", properties: { request: { type: "string" } }, required: ["request"] },
      },
      instructions: a.instructions,
      allow: { to_downstream: { sly_data: false } },
      tools: [
        ...a.allowedOperations.map((op) => `website_${op}`),
        ...(idx === 0 && input.downstreamAgents ? input.downstreamAgents.map((d) => d.agentId.replace(/[^a-zA-Z0-9_]/g, "_").slice(-32)) : []),
      ],
    }));

    const frontManToolName = tools[0].name;
    const manifestJson = {
      brand: input.brand,
      networks: [
        {
          name: input.networkName,
          front_man: frontManToolName,
          hocon: `./${input.networkName}.network.json`,
          description: `Generated by AgenticVaradhi OAW Manifest Builder for ${input.brand}.`,
        },
      ],
      llm_router: { base_url: router, mock: false, byok_router: router },
      allowed_peers: input.allowedPeers ?? [],
      peer_policy: { mode: "closed", deny_origins: [] },
      deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true },
      actions: { version: 1, module: "./site-actions.js", agentTools: input.frontManAgent.allowedOperations },
    };

    const networkJson = {
      metadata: { description: `AgenticVaradhi multi-agent network (${allAgents.length} agents).` },
      llm_config: { model_name: input.modelName ?? "particle-ai/particle-1:free" },
      max_steps: input.frontManAgent.maxSteps,
      tools,
    };

    return { manifestJson, networkJson, valid: errors.length === 0, validationErrors: errors };
  }
}

// ==================== 3. VISUAL API BUILDER, OPENAPI 3.1 IMPORT/EXPORT & REST-TO-CAPABILITY ====================

export interface ApiEndpointDefinition {
  operationId: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  summary: string;
  riskClass: "low" | "medium" | "high";
  requestSchema: Record<string, unknown>;
  responseSchema: Record<string, unknown>;
}

export interface VisualApiSpec {
  schemaVersion: "agenticvaradhi.api-spec/v1";
  title: string;
  version: string;
  baseUrl: string;
  endpoints: ApiEndpointDefinition[];
}

export class VisualApiBuilder {
  private readonly validator = new AiValidationFramework();

  exportOpenApi31(spec: VisualApiSpec): Record<string, unknown> {
    const paths: Record<string, Record<string, unknown>> = {};
    for (const ep of spec.endpoints) {
      paths[ep.path] ??= {};
      paths[ep.path][ep.method.toLowerCase()] = {
        operationId: ep.operationId,
        summary: ep.summary,
        "x-agenticvaradhi-risk": ep.riskClass,
        requestBody:
          ep.method === "GET"
            ? undefined
            : { content: { "application/json": { schema: ep.requestSchema } } },
        responses: {
          "200": { description: "OK", content: { "application/json": { schema: ep.responseSchema } } },
        },
      };
    }
    return {
      openapi: "3.1.0",
      info: { title: spec.title, version: spec.version },
      servers: [{ url: spec.baseUrl }],
      paths,
    };
  }

  importOpenApi31(rawOpenApi: Record<string, unknown>, allowLocalLoopback = false): VisualApiSpec {
    const serialized = JSON.stringify(rawOpenApi);
    const inj = this.validator.assessPromptInjection(serialized);
    if (inj.flagged) {
      throw new Error(`UNTRUSTED_OPENAPI_INJECTION: Rejected OpenAPI spec (${inj.matchedIndicators.join(", ")}).`);
    }
    const info = (rawOpenApi.info ?? {}) as { title?: string; version?: string };
    const servers = (rawOpenApi.servers ?? []) as Array<{ url?: string }>;
    const baseUrl = servers[0]?.url ?? "";
    const ssrf = validateEndpointAgainstSsrf(baseUrl, allowLocalLoopback);
    if (!ssrf.safe) {
      throw new Error(ssrf.reason);
    }

    const paths = (rawOpenApi.paths ?? {}) as Record<string, Record<string, Record<string, unknown>>>;
    const endpoints: ApiEndpointDefinition[] = [];
    for (const [p, methods] of Object.entries(paths)) {
      for (const [m, op] of Object.entries(methods)) {
        const upper = m.toUpperCase();
        if (!["GET", "POST", "PUT", "DELETE"].includes(upper)) continue;
        const operationId = String(op.operationId ?? `${upper.toLowerCase()}_${p.replace(/[^a-zA-Z0-9]/g, "_")}`);
        const riskClass: "low" | "medium" | "high" =
          upper === "GET" ? "low" : upper === "DELETE" ? "high" : "medium";
        endpoints.push({
          operationId,
          method: upper as ApiEndpointDefinition["method"],
          path: p,
          summary: String(op.summary ?? operationId),
          riskClass,
          requestSchema: ((op.requestBody as { content?: { "application/json"?: { schema?: Record<string, unknown> } } })?.content?.["application/json"]?.schema) ?? { type: "object" },
          responseSchema: ((op.responses as { "200"?: { content?: { "application/json"?: { schema?: Record<string, unknown> } } } })?.["200"]?.content?.["application/json"]?.schema) ?? { type: "object" },
        });
      }
    }
    if (endpoints.length === 0) throw new Error("EMPTY_OPENAPI_SPEC: No supported HTTP operations found.");

    return {
      schemaVersion: "agenticvaradhi.api-spec/v1",
      title: info.title ?? "Imported API",
      version: info.version ?? "1.0.0",
      baseUrl,
      endpoints,
    };
  }

  convertRestToCapabilities(spec: VisualApiSpec): Array<{
    capabilityId: string;
    operation: string;
    method: string;
    path: string;
    riskClass: "low" | "medium" | "high";
    requiresApproval: boolean;
  }> {
    const slug = spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return spec.endpoints.map((ep) => ({
      capabilityId: `agenticvaradhi:api:${slug}`,
      operation: ep.operationId,
      method: ep.method,
      path: ep.path,
      riskClass: ep.riskClass,
      requiresApproval: ep.method !== "GET",
    }));
  }
}

// ==================== 4. VERSION MANAGEMENT, WEBHOOK BUILDER & SDK CODE EXPORTER ====================

export interface VersionedIntegrationSnapshot<T = unknown> {
  integrationId: string;
  version: string;
  config: T;
  createdAt: string;
  author: string;
}

export class IntegrationVersionManager<T = unknown> {
  private readonly history = new Map<string, Array<VersionedIntegrationSnapshot<T>>>();

  saveVersion(integrationId: string, version: string, config: T, author: string): VersionedIntegrationSnapshot<T> {
    const snap: VersionedIntegrationSnapshot<T> = {
      integrationId,
      version,
      config: structuredClone(config),
      createdAt: new Date().toISOString(),
      author,
    };
    const list = this.history.get(integrationId) ?? [];
    list.push(snap);
    this.history.set(integrationId, list);
    return structuredClone(snap);
  }

  rollback(integrationId: string, targetVersion: string): VersionedIntegrationSnapshot<T> {
    const list = this.history.get(integrationId) ?? [];
    const found = list.find((s) => s.version === targetVersion);
    if (!found) throw new Error(`Version "${targetVersion}" not found for integration "${integrationId}".`);
    return this.saveVersion(integrationId, `${targetVersion}-rollback-${Date.now().toString(36)}`, found.config, "rollback-controller");
  }

  listVersions(integrationId: string): Array<VersionedIntegrationSnapshot<T>> {
    return (this.history.get(integrationId) ?? []).map((s) => structuredClone(s));
  }
}

export class SdkCodeExporter {
  exportTypeScriptClient(spec: VisualApiSpec, agent: VisualAgentDefinition): string {
    return [
      `// Generated by AgenticVaradhi OAW-07A SDK Code Exporter`,
      `// API: ${spec.title} v${spec.version} | Agent: ${agent.displayName}`,
      `import { CapabilityLeaseAuthority, LeaseVerificationEngine } from "@agenticvaradhi/sdk";`,
      ``,
      `export const GENERATED_AGENT_CONFIG = ${JSON.stringify({ agentId: agent.agentId, role: agent.role, capabilities: agent.capabilities, operations: agent.allowedOperations }, null, 2)};`,
      `export const GENERATED_API_BASE_URL = ${JSON.stringify(spec.baseUrl)};`,
    ].join("\n");
  }
}
