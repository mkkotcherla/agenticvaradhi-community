import { describe, expect, it } from "vitest";
import {
  executePortableInference,
  generatePublicDeploymentConfig,
  inspectBrowserRuntimePortability,
  probePrivateOllama,
  resolveRuntimeOrigins,
} from "@agenticvaradhi/agent-runtime";
import fs from "node:fs";
import path from "node:path";

describe("OAW-09I.6 Portable Browser Runtime, Optional Private Models, Deployment Compatibility & Audit Closure", () => {
  it("verifies portable browser runtime inspection and zero-backend readiness", () => {
    const report = inspectBrowserRuntimePortability();
    expect(report.webCryptoAvailable).toBe(true);
    expect(report.portableZeroBackendReady).toBe(true);
    expect(typeof report.checkedAtIso).toBe("string");
  });

  it("enforces confidential egress blocking, zero-cost :free guard, HTTP 429 transparent fallback, and private Ollama probing", async () => {
    const det = (prompt: string) => ({
      summary: `Deterministic result for: ${prompt}`,
      data: { deterministic: true },
    });

    // 1. Default credential-free deterministic execution
    const detRes = await executePortableInference({
      prompt: "Find 10 laptops within ₹100,000",
      sensitivity: "internal",
      preferredMode: "deterministic",
      zeroCostOnly: true,
      deterministicHandler: det,
    });
    expect(detRes.executionMode).toBe("deterministic-local");
    expect(detRes.externalDataEgressOccurred).toBe(false);
    expect(detRes.fallbackTriggered).toBe(false);

    // 2. Confidentiality guard blocks external cloud egress
    const confRes = await executePortableInference({
      prompt: "Confidential vendor contract",
      sensitivity: "confidential",
      preferredMode: "byok-openrouter",
      zeroCostOnly: true,
      remoteModel: "google/gemma-4-31b-it:free",
      byokApiKey: "visitor-key-placeholder",
      deterministicHandler: det,
    });
    expect(confRes.providerStatus).toBe("blocked_by_policy");
    expect(confRes.externalDataEgressOccurred).toBe(false);
    expect(confRes.fallbackTriggered).toBe(true);

    // 3. Zero-cost guard blocks paid non-:free OpenRouter model
    const paidRes = await executePortableInference({
      prompt: "Public query",
      sensitivity: "public",
      preferredMode: "byok-openrouter",
      zeroCostOnly: true,
      remoteModel: "openai/gpt-4o",
      byokApiKey: "visitor-key-placeholder",
      deterministicHandler: det,
    });
    expect(paidRes.providerStatus).toBe("blocked_by_policy");
    expect(paidRes.fallbackReason).toMatch(/Zero-cost policy rejected paid model/i);

    // 4. Transparent HTTP 429 fallback without false model success
    const mock429 = (async () => ({ ok: false, status: 429 })) as unknown as typeof fetch;
    const rateRes = await executePortableInference({
      prompt: "Public query",
      sensitivity: "public",
      preferredMode: "byok-openrouter",
      zeroCostOnly: true,
      remoteModel: "google/gemma-4-31b-it:free",
      byokApiKey: "visitor-key-placeholder",
      deterministicHandler: det,
      fetchFn: mock429,
    });
    expect(rateRes.providerStatus).toBe("rate_limited_429");
    expect(rateRes.executionMode).toBe("fallback-after-provider-error");
    expect(rateRes.fallbackTriggered).toBe(true);

    // 5. Private Ollama probe & mock execution
    const mockOllamaTags = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ models: [{ name: "llama3.2:3b" }] }),
    })) as unknown as typeof fetch;
    const probe = await probePrivateOllama("http://127.0.0.1:11434", { fetchFn: mockOllamaTags });
    expect(probe.reachable).toBe(true);
    expect(probe.models).toContain("llama3.2:3b");

    const mockOllamaChat = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: "Private local Ollama response" } }] }),
    })) as unknown as typeof fetch;
    const ollamaRes = await executePortableInference({
      prompt: "Confidential local summary",
      sensitivity: "confidential",
      preferredMode: "private-ollama",
      zeroCostOnly: true,
      deterministicHandler: det,
      fetchFn: mockOllamaChat,
    });
    expect(ollamaRes.executionMode).toBe("private-ollama");
    expect(ollamaRes.externalDataEgressOccurred).toBe(false);
    expect(ollamaRes.summary).toBe("Private local Ollama response");
  });

  it("validates public HTTPS deployment configuration and static CORS header templates (AUD-01 closure)", () => {
    const httpsOrigins = resolveRuntimeOrigins({
      workbenchOrigin: "https://workbench.agenticvaradhi.example",
      serviceAgentOrigin: "https://service.agenticvaradhi.example",
      partnerDemoOrigin: "https://partner.agenticvaradhi.example",
    });
    const bundle = generatePublicDeploymentConfig(httpsOrigins);
    expect(bundle.validHttpsOrigins).toBe(true);
    expect(bundle.workbenchCorsHeadersFile).toContain("Access-Control-Allow-Origin: *");
    expect(bundle.workbenchLinksJson.attestlease_service).toBe(
      "https://service.agenticvaradhi.example/attestlease_service.network.json"
    );

    // Verify local HTTP origins fail public HTTPS deployment validation
    const localBundle = generatePublicDeploymentConfig(resolveRuntimeOrigins());
    expect(localBundle.validHttpsOrigins).toBe(false);

    // Verify _headers files exist in Workbench and Service Agent public/
    const wbHeaders = path.resolve(process.cwd(), "apps/workbench/public/_headers");
    const svcHeaders = path.resolve(process.cwd(), "apps/service-agent/public/_headers");
    expect(fs.existsSync(wbHeaders)).toBe(true);
    expect(fs.existsSync(svcHeaders)).toBe(true);
  });
});
