import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const pkg = (name: string) => path.resolve(__dirname, `../../packages/${name}/src/index.ts`);

/**
 * Independent 3rd-party agentic website (Origin C: http://127.0.0.1:4175).
 * Integrates strictly through the public @agenticvaradhi/sdk boundary with zero private Workbench imports.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@agenticvaradhi/agent-runtime": pkg("agent-runtime"),
      "@agenticvaradhi/analytics": pkg("analytics"),
      "@agenticvaradhi/context-engine": pkg("context-engine"),
      "@agenticvaradhi/ecosystem": pkg("ecosystem"),
      "@agenticvaradhi/industry-packs": pkg("industry-packs"),
      "@agenticvaradhi/mcp-bridge": pkg("mcp-bridge"),
      "@agenticvaradhi/mobile-context": pkg("mobile-context"),
      "@agenticvaradhi/role-scope-studio": pkg("role-scope-studio"),
      "@agenticvaradhi/studio-builder": pkg("studio-builder"),
      "@agenticvaradhi/ai-validation": pkg("ai-validation"),
      "@agenticvaradhi/budget-engine": pkg("budget-engine"),
      "@agenticvaradhi/business-policy": pkg("business-policy"),
      "@agenticvaradhi/capability-contracts": pkg("capability-contracts"),
      "@agenticvaradhi/crypto": pkg("crypto"),
      "@agenticvaradhi/delegation": pkg("delegation"),
      "@agenticvaradhi/execution-evidence": pkg("execution-evidence"),
      "@agenticvaradhi/eval-studio": pkg("eval-studio"),
      "@agenticvaradhi/improvement": pkg("improvement"),
      "@agenticvaradhi/simulation": pkg("simulation"),
      "@agenticvaradhi/workflow-studio": pkg("workflow-studio"),
      "@agenticvaradhi/lease-authority": pkg("lease-authority"),
      "@agenticvaradhi/notifications": pkg("notifications"),
      "@agenticvaradhi/operations": pkg("operations"),
      "@agenticvaradhi/policy-engine": pkg("policy-engine"),
      "@agenticvaradhi/recovery": pkg("recovery"),
      "@agenticvaradhi/replay-protection": pkg("replay-protection"),
      "@agenticvaradhi/revocation": pkg("revocation"),
      "@agenticvaradhi/sdk": pkg("sdk"),
      "@agenticvaradhi/supervisor": pkg("supervisor"),
    },
  },
  server: { host: "127.0.0.1", port: 4175, headers: { "Access-Control-Allow-Origin": "*" } },
  preview: { host: "127.0.0.1", port: 4175, headers: { "Access-Control-Allow-Origin": "*" } },
});
