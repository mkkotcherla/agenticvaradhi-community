/**
 * Typed integration contract for the Open Agentic Web MVP Profile 0.3 Browser Runtime.
 * Wraps the unmodified upstream reference runtime (Cognizant AI Lab, Apache-2.0).
 */

export const OAW_SPEC_VERSION = "MVP Profile 0.3" as const;
export const OAW_SPEC_COMMIT = "a5efcf59148eebb7f37a97874532f9f6d03637df" as const;

export type RuntimeBootState = "idle" | "booting" | "ready" | "needs-key" | "error";

export interface RuntimeStatus {
  state: RuntimeBootState;
  origin: string;
  specVersion: typeof OAW_SPEC_VERSION;
  networkName: string;
  providerUrl: string | null;
  message: string;
}

export interface ProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  browserCorsSupported: boolean;
  zeroCostPath: string;
}

export const SUPPORTED_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "openrouter",
    name: "OpenRouter (Recommended Zero-Cost)",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "particle-ai/particle-1:free",
    browserCorsSupported: true,
    zeroCostPath: "Free :free models (20 RPM, 50 RPD), no credit card required, OAuth PKCE Connect supported.",
  },
  {
    id: "otari",
    name: "Mozilla Otari (US)",
    baseUrl: "https://api.otari.ai/api/v1",
    defaultModel: "alibaba/qwen3.8-flash",
    browserCorsSupported: true,
    zeroCostPath: "Hackathon voucher credits (first 100 registrants) or self-hosted with Ollama.",
  },
  {
    id: "openai",
    name: "OpenAI (BYOK)",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4.1-mini",
    browserCorsSupported: true,
    zeroCostPath: "Visitor BYOK only (paid account).",
  },
  {
    id: "ollama",
    name: "Local Ollama (Dev Only)",
    baseUrl: "http://127.0.0.1:11434/v1",
    defaultModel: "llama3.2:3b",
    browserCorsSupported: true,
    zeroCostPath: "100% local & free; loopback only (cannot satisfy Stage 1 remote router check alone).",
  },
];

export * from "./crossOriginProtocol";
export * from "./oawDiscovery";
export * from "./portableRuntime";

