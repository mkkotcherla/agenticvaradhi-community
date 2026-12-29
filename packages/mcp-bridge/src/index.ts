/**
 * AgenticVaradhi OAW-07A — OpenAPI-to-MCP Converter, Governed MCP Server Creator & MCP Testing Lab.
 * Implements JSON-RPC 2.0 MCP primitives (tools/list, tools/call, resources/list, prompts/list)
 * with mandatory ECDSA P-256 Capability Lease verification and SSRF guards before invoking any upstream API.
 */

import type { CapabilityLease } from "@agenticvaradhi/capability-contracts";
import type { LeaseVerificationEngine } from "@agenticvaradhi/policy-engine";
import { validateEndpointAgainstSsrf } from "@agenticvaradhi/ecosystem";
import type { VisualApiSpec, ApiEndpointDefinition } from "@agenticvaradhi/studio-builder";

export interface GovernedMcpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  upstreamMethod: ApiEndpointDefinition["method"];
  upstreamUrl: string;
  requiredCapability: string;
  requiredOperation: string;
  riskClass: "low" | "medium" | "high";
  requiresApproval: boolean;
}

export interface McpResourceDescriptor {
  uri: string;
  name: string;
  mimeType: string;
  description: string;
}

export interface McpPromptDescriptor {
  name: string;
  description: string;
  arguments: Array<{ name: string; required: boolean }>;
}

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: "initialize" | "tools/list" | "tools/call" | "resources/list" | "prompts/list";
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export class OpenApiToMcpConverter {
  convert(spec: VisualApiSpec, options?: { capabilityId?: string; allowLocalLoopback?: boolean }): {
    serverName: string;
    protocolVersion: "2025-03-26";
    tools: GovernedMcpTool[];
    resources: McpResourceDescriptor[];
    prompts: McpPromptDescriptor[];
  } {
    const ssrf = validateEndpointAgainstSsrf(spec.baseUrl, Boolean(options?.allowLocalLoopback));
    if (!ssrf.safe) throw new Error(ssrf.reason);

    const capId = options?.capabilityId ?? "attestlease:procurement:operations";
    const base = spec.baseUrl.replace(/\/$/, "");
    const tools: GovernedMcpTool[] = spec.endpoints.map((ep) => ({
      name: ep.operationId,
      description: `${ep.summary} [${ep.method} ${ep.path}]`,
      inputSchema: ep.requestSchema,
      upstreamMethod: ep.method,
      upstreamUrl: `${base}${ep.path}`,
      requiredCapability: capId,
      requiredOperation: ep.operationId,
      riskClass: ep.riskClass,
      requiresApproval: ep.method !== "GET",
    }));

    const resources: McpResourceDescriptor[] = [
      {
        uri: `agenticvaradhi://openapi/${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        name: `${spec.title} OpenAPI 3.1 Spec`,
        mimeType: "application/json",
        description: `Governed OpenAPI specification imported into AgenticVaradhi MCP Bridge.`,
      },
    ];

    const prompts: McpPromptDescriptor[] = [
      {
        name: "governed_procurement_query",
        description: "Template prompt instructing agents to call only lease-authorized MCP tools.",
        arguments: [{ name: "objective", required: true }],
      },
    ];

    return { serverName: `mcp-${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, protocolVersion: "2025-03-26", tools, resources, prompts };
  }
}

export class GovernedMcpServer {
  private readonly tools = new Map<string, GovernedMcpTool>();
  private readonly resources: McpResourceDescriptor[];
  private readonly prompts: McpPromptDescriptor[];
  private readonly allowLocalLoopback: boolean;
  private readonly expectedAudience: string;

  constructor(
    private readonly verifier: LeaseVerificationEngine,
    config: {
      tools: GovernedMcpTool[];
      resources: McpResourceDescriptor[];
      prompts: McpPromptDescriptor[];
      expectedAudience: string;
      allowLocalLoopback?: boolean;
    }
  ) {
    for (const t of config.tools) this.tools.set(t.name, structuredClone(t));
    this.resources = structuredClone(config.resources);
    this.prompts = structuredClone(config.prompts);
    this.expectedAudience = config.expectedAudience;
    this.allowLocalLoopback = Boolean(config.allowLocalLoopback);
  }

  async handleJsonRpc(req: JsonRpcRequest): Promise<JsonRpcResponse> {
    if (req.jsonrpc !== "2.0") {
      return { jsonrpc: "2.0", id: req.id, error: { code: -32600, message: "Invalid JSON-RPC version." } };
    }

    if (req.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id: req.id,
        result: {
          protocolVersion: "2025-03-26",
          serverInfo: { name: "AgenticVaradhi Governed MCP Server", version: "0.1.0" },
          capabilities: { tools: {}, resources: {}, prompts: {} },
        },
      };
    }

    if (req.method === "tools/list") {
      return { jsonrpc: "2.0", id: req.id, result: { tools: Array.from(this.tools.values()) } };
    }
    if (req.method === "resources/list") {
      return { jsonrpc: "2.0", id: req.id, result: { resources: this.resources } };
    }
    if (req.method === "prompts/list") {
      return { jsonrpc: "2.0", id: req.id, result: { prompts: this.prompts } };
    }

    if (req.method === "tools/call") {
      const toolName = String(req.params?.name ?? "");
      const tool = this.tools.get(toolName);
      if (!tool) {
        return { jsonrpc: "2.0", id: req.id, error: { code: -32601, message: `Unknown MCP tool "${toolName}".` } };
      }

      // Mandatory deterministic ECDSA P-256 Capability Lease enforcement
      const lease = req.params?.lease as CapabilityLease | undefined;
      if (!lease) {
        return { jsonrpc: "2.0", id: req.id, error: { code: -32001, message: "LEASE_REQUIRED: Missing capability lease for governed MCP tool call." } };
      }

      const verifyReport = await this.verifier.verify(lease, {
        expectedAudience: this.expectedAudience,
        expectedOrigin: this.expectedAudience,
        requestedCapability: tool.requiredCapability,
        requestedOperation: String(req.params?.mappedOperation ?? tool.requiredOperation),
        requestedResource: String(req.params?.resource ?? `mcp/tools/${tool.name}`),
      });

      if (verifyReport.decision !== "ALLOW") {
        return {
          jsonrpc: "2.0",
          id: req.id,
          error: {
            code: -32003,
            message: `AUTHORIZATION_DENIED: ${verifyReport.summary}`,
            data: { failedChecks: verifyReport.checks.filter((c) => !c.passed) },
          },
        };
      }

      const ssrf = validateEndpointAgainstSsrf(tool.upstreamUrl, this.allowLocalLoopback);
      if (!ssrf.safe) {
        return { jsonrpc: "2.0", id: req.id, error: { code: -32004, message: ssrf.reason } };
      }

      // Execute real HTTP request to the upstream synthetic business API
      const args = (req.params?.arguments ?? {}) as Record<string, unknown>;
      const res = await fetch(tool.upstreamUrl, {
        method: tool.upstreamMethod,
        headers: { "Content-Type": "application/json", "X-AgenticVaradhi-Lease": lease.leaseId },
        body: tool.upstreamMethod === "GET" ? undefined : JSON.stringify(args),
      });
      const body = await res.json().catch(() => ({}));
      return {
        jsonrpc: "2.0",
        id: req.id,
        result: {
          isError: !res.ok,
          httpStatus: res.status,
          content: [{ type: "json", data: body }],
          verifiedLeaseId: lease.leaseId,
        },
      };
    }

    return { jsonrpc: "2.0", id: req.id, error: { code: -32601, message: `Unsupported method "${String(req.method)}".` } };
  }
}

export class McpTestingLabClient {
  constructor(private readonly server: GovernedMcpServer) {}

  async listTools(): Promise<GovernedMcpTool[]> {
    const res = await this.server.handleJsonRpc({ jsonrpc: "2.0", id: "list-1", method: "tools/list" });
    return ((res.result as { tools?: GovernedMcpTool[] })?.tools ?? []);
  }

  async invokeTool(input: {
    name: string;
    arguments?: Record<string, unknown>;
    lease?: CapabilityLease;
    mappedOperation?: string;
    resource?: string;
  }): Promise<{ ok: boolean; latencyMs: number; response: JsonRpcResponse }> {
    const t0 = performance.now();
    const response = await this.server.handleJsonRpc({
      jsonrpc: "2.0",
      id: `call-${Date.now()}`,
      method: "tools/call",
      params: input,
    });
    const latencyMs = Number((performance.now() - t0).toFixed(2));
    return { ok: !response.error && !(response.result as { isError?: boolean })?.isError, latencyMs, response };
  }
}
