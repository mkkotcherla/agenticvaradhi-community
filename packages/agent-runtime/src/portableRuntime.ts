import { isAllowedOriginUrl, type RuntimeOriginsConfig } from "./oawDiscovery";

export interface BrowserPortabilityReport {
  checkedAtIso: string;
  isBrowser: boolean;
  isSecureContextHttps: boolean;
  webCryptoAvailable: boolean;
  localStorageAvailable: boolean;
  serviceWorkerSupported: boolean;
  webGpuAvailable: boolean;
  online: boolean;
  portableZeroBackendReady: boolean;
  notes: string[];
}

export function inspectBrowserRuntimePortability(): BrowserPortabilityReport {
  const isBrowser = typeof window !== "undefined";
  const webCryptoAvailable =
    typeof globalThis !== "undefined" &&
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.subtle !== "undefined";
  let localStorageAvailable = false;
  try {
    localStorageAvailable = typeof localStorage !== "undefined";
  } catch {
    localStorageAvailable = false;
  }
  const serviceWorkerSupported =
    typeof navigator !== "undefined" && "serviceWorker" in navigator;
  const webGpuAvailable =
    typeof navigator !== "undefined" && "gpu" in navigator;
  const online =
    typeof navigator !== "undefined" && typeof navigator.onLine === "boolean"
      ? navigator.onLine
      : true;
  const isSecureContextHttps = isBrowser
    ? window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
    : true;

  const notes: string[] = [];
  if (!webCryptoAvailable) notes.push("WebCrypto SubtleCrypto unavailable (ECDSA P-256 requires HTTPS or localhost).");
  if (!isSecureContextHttps) notes.push("Non-HTTPS remote origin detected; deploy over HTTPS for full WebCrypto & OAW Stage 1 compliance.");
  if (!online) notes.push("Browser is offline; deterministic workflows and offline drafts remain available.");

  return {
    checkedAtIso: new Date().toISOString(),
    isBrowser,
    isSecureContextHttps,
    webCryptoAvailable,
    localStorageAvailable,
    serviceWorkerSupported,
    webGpuAvailable,
    online,
    portableZeroBackendReady: webCryptoAvailable && isSecureContextHttps,
    notes,
  };
}

export type PortableInferenceMode =
  | "deterministic-local"
  | "private-ollama"
  | "byok-remote"
  | "fallback-after-provider-error";

export interface PrivateProviderProbeResult {
  provider: "ollama" | "openrouter" | "otari";
  baseUrl: string;
  reachable: boolean;
  httpStatus: number | null;
  models: string[];
  latencyMs: number;
  error?: string;
}

export interface PortableInferenceRequest {
  prompt: string;
  sensitivity: "public" | "internal" | "confidential" | "restricted";
  preferredMode: "deterministic" | "private-ollama" | "byok-openrouter";
  zeroCostOnly: boolean;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  remoteBaseUrl?: string;
  remoteModel?: string;
  byokApiKey?: string;
  deterministicHandler: (prompt: string) => { summary: string; data: Record<string, unknown> };
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

export interface PortableInferenceResult {
  ok: boolean;
  executionMode: PortableInferenceMode;
  providerStatus: "not_called" | "ok" | "rate_limited_429" | "unreachable" | "blocked_by_policy";
  summary: string;
  data: Record<string, unknown>;
  measuredLatencyMs: number;
  fallbackTriggered: boolean;
  fallbackReason?: string;
  externalDataEgressOccurred: boolean;
}

export async function probePrivateOllama(
  baseUrl = "http://127.0.0.1:11434",
  options?: { fetchFn?: typeof fetch; timeoutMs?: number }
): Promise<PrivateProviderProbeResult> {
  const fetcher = options?.fetchFn ?? (typeof fetch !== "undefined" ? fetch : undefined);
  const t0 = performance.now();
  if (!fetcher) {
    return {
      provider: "ollama",
      baseUrl,
      reachable: false,
      httpStatus: null,
      models: [],
      latencyMs: 0,
      error: "Fetch API unavailable.",
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 2000);
  try {
    const cleanBase = baseUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "");
    const res = await fetcher(`${cleanBase}/api/tags`, { signal: controller.signal });
    const latencyMs = Number((performance.now() - t0).toFixed(2));
    if (!res.ok) {
      return {
        provider: "ollama",
        baseUrl: cleanBase,
        reachable: false,
        httpStatus: res.status,
        models: [],
        latencyMs,
        error: `HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = (json.models ?? [])
      .map((m) => m.name)
      .filter((n): n is string => typeof n === "string");
    return {
      provider: "ollama",
      baseUrl: cleanBase,
      reachable: true,
      httpStatus: 200,
      models,
      latencyMs,
    };
  } catch (err) {
    return {
      provider: "ollama",
      baseUrl,
      reachable: false,
      httpStatus: null,
      models: [],
      latencyMs: Number((performance.now() - t0).toFixed(2)),
      error: (err as Error).message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function executePortableInference(
  req: PortableInferenceRequest
): Promise<PortableInferenceResult> {
  const t0 = performance.now();

  // 1. Default credential-free deterministic execution
  if (req.preferredMode === "deterministic") {
    const det = req.deterministicHandler(req.prompt);
    return {
      ok: true,
      executionMode: "deterministic-local",
      providerStatus: "not_called",
      summary: det.summary,
      data: det.data,
      measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: false,
      externalDataEgressOccurred: false,
    };
  }

  // 2. Confidentiality guard: never send confidential/restricted data to external remote cloud
  if (
    req.preferredMode === "byok-openrouter" &&
    (req.sensitivity === "confidential" || req.sensitivity === "restricted")
  ) {
    const det = req.deterministicHandler(req.prompt);
    return {
      ok: true,
      executionMode: "fallback-after-provider-error",
      providerStatus: "blocked_by_policy",
      summary: det.summary,
      data: det.data,
      measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: true,
      fallbackReason: `Blocked external cloud egress for "${req.sensitivity}" data; executed deterministically locally.`,
      externalDataEgressOccurred: false,
    };
  }

  // 3. Zero-cost guard: reject non-:free OpenRouter models when zeroCostOnly is enabled
  if (
    req.preferredMode === "byok-openrouter" &&
    req.zeroCostOnly &&
    req.remoteModel &&
    !req.remoteModel.endsWith(":free")
  ) {
    const det = req.deterministicHandler(req.prompt);
    return {
      ok: true,
      executionMode: "fallback-after-provider-error",
      providerStatus: "blocked_by_policy",
      summary: det.summary,
      data: det.data,
      measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: true,
      fallbackReason: `Zero-cost policy rejected paid model "${req.remoteModel}" (requires :free suffix); fell back to deterministic execution.`,
      externalDataEgressOccurred: false,
    };
  }

  const fetcher = req.fetchFn ?? (typeof fetch !== "undefined" ? fetch : undefined);
  if (!fetcher) {
    const det = req.deterministicHandler(req.prompt);
    return {
      ok: true,
      executionMode: "fallback-after-provider-error",
      providerStatus: "unreachable",
      summary: det.summary,
      data: det.data,
      measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: true,
      fallbackReason: "Fetch API unavailable; executed deterministic fallback.",
      externalDataEgressOccurred: false,
    };
  }

  const isOllama = req.preferredMode === "private-ollama";
  const endpoint = isOllama
    ? `${(req.ollamaBaseUrl ?? "http://127.0.0.1:11434/v1").replace(/\/$/, "")}/chat/completions`
    : `${(req.remoteBaseUrl ?? "https://openrouter.ai/api/v1").replace(/\/$/, "")}/chat/completions`;
  const model = isOllama
    ? req.ollamaModel ?? "llama3.2:3b"
    : req.remoteModel ?? "google/gemma-4-31b-it:free";

  if (!isOllama && !req.byokApiKey) {
    const det = req.deterministicHandler(req.prompt);
    return {
      ok: true,
      executionMode: "fallback-after-provider-error",
      providerStatus: "unreachable",
      summary: det.summary,
      data: det.data,
      measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: true,
      fallbackReason: "No visitor BYOK key supplied; executed credential-free deterministic fallback.",
      externalDataEgressOccurred: false,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 4000);
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (!isOllama && req.byokApiKey) {
      headers.Authorization = `Bearer ${req.byokApiKey}`;
    }
    const res = await fetcher(endpoint, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: req.prompt }],
        temperature: 0.1,
      }),
    });

    if (res.status === 429) {
      const det = req.deterministicHandler(req.prompt);
      return {
        ok: true,
        executionMode: "fallback-after-provider-error",
        providerStatus: "rate_limited_429",
        summary: det.summary,
        data: det.data,
        measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
        fallbackTriggered: true,
        fallbackReason: `Provider ${endpoint} returned HTTP 429 rate limit; transparently fell back to deterministic execution without false model-success claims.`,
        externalDataEgressOccurred: !isOllama,
      };
    }

    if (!res.ok) {
      const det = req.deterministicHandler(req.prompt);
      return {
        ok: true,
        executionMode: "fallback-after-provider-error",
        providerStatus: "unreachable",
        summary: det.summary,
        data: det.data,
        measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
        fallbackTriggered: true,
        fallbackReason: `Provider returned HTTP ${res.status}; fell back to deterministic execution.`,
        externalDataEgressOccurred: !isOllama,
      };
    }

    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content?.trim();
    const det = req.deterministicHandler(req.prompt);
    return {
      ok: true,
      executionMode: isOllama ? "private-ollama" : "byok-remote",
      providerStatus: "ok",
      summary: content || det.summary,
      data: det.data,
      measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: false,
      externalDataEgressOccurred: !isOllama,
    };
  } catch (err) {
    const det = req.deterministicHandler(req.prompt);
    return {
      ok: true,
      executionMode: "fallback-after-provider-error",
      providerStatus: "unreachable",
      summary: det.summary,
      data: det.data,
      measuredLatencyMs: Number((performance.now() - t0).toFixed(2)),
      fallbackTriggered: true,
      fallbackReason: `${isOllama ? "Private Ollama" : "Remote provider"} unreachable (${(err as Error).message}); executed deterministic fallback.`,
      externalDataEgressOccurred: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface StaticDeploymentBundle {
  validHttpsOrigins: boolean;
  errors: string[];
  workbenchCorsHeadersFile: string;
  serviceAgentCorsHeadersFile: string;
  workbenchLinksJson: Record<string, unknown>;
}

export function generatePublicDeploymentConfig(
  origins: RuntimeOriginsConfig
): StaticDeploymentBundle {
  const errors: string[] = [];
  for (const [label, url] of [
    ["workbenchOrigin", origins.workbenchOrigin],
    ["serviceAgentOrigin", origins.serviceAgentOrigin],
    ["partnerDemoOrigin", origins.partnerDemoOrigin],
  ]) {
    const check = isAllowedOriginUrl(url);
    if (!check.valid) errors.push(`${label}: ${check.reason}`);
    if (!url.startsWith("https://")) {
      errors.push(`${label} must use HTTPS for public competition deployment (got "${url}").`);
    }
  }

  const corsBlock = [
    "/agent-manifest.json",
    "  Access-Control-Allow-Origin: *",
    "  Cache-Control: public, max-age=300",
    "",
    "/*.network.json",
    "  Access-Control-Allow-Origin: *",
    "  Cache-Control: public, max-age=300",
    "",
    "/links.json",
    "  Access-Control-Allow-Origin: *",
    "  Cache-Control: public, max-age=300",
  ].join("\n");

  return {
    validHttpsOrigins: errors.length === 0,
    errors,
    workbenchCorsHeadersFile: corsBlock,
    serviceAgentCorsHeadersFile: corsBlock,
    workbenchLinksJson: {
      attestlease_service: `${origins.serviceAgentOrigin}/attestlease_service.network.json`,
      partner_demo: `${origins.partnerDemoOrigin}/`,
    },
  };
}
