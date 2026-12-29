import { defineConfig } from "vitest/config";
import path from "node:path";

const pkg = (name: string) => path.resolve(__dirname, `packages/${name}/src/index.ts`);

export default defineConfig({
  resolve: {
    alias: {
      "@agenticvaradhi/analytics": pkg("analytics"),
      "@agenticvaradhi/context-engine": pkg("context-engine"),
      "@agenticvaradhi/ecosystem": pkg("ecosystem"),
      "@agenticvaradhi/eval-studio": pkg("eval-studio"),
      "@agenticvaradhi/improvement": pkg("improvement"),
      "@agenticvaradhi/simulation": pkg("simulation"),
      "@agenticvaradhi/industry-packs": pkg("industry-packs"),
      "@agenticvaradhi/mcp-bridge": pkg("mcp-bridge"),
      "@agenticvaradhi/mobile-context": pkg("mobile-context"),
      "@agenticvaradhi/role-scope-studio": pkg("role-scope-studio"),
      "@agenticvaradhi/studio-builder": pkg("studio-builder"),
      "@agenticvaradhi/workflow-studio": pkg("workflow-studio"),
      "@agenticvaradhi/agent-control": pkg("agent-control"),
      "@agenticvaradhi/agent-runtime": pkg("agent-runtime"),
      "@agenticvaradhi/ai-validation": pkg("ai-validation"),
      "@agenticvaradhi/authority-service": path.resolve(__dirname, "services/authority/src/index.ts"),
      "@agenticvaradhi/automation": pkg("automation"),
      "@agenticvaradhi/budget-engine": pkg("budget-engine"),
      "@agenticvaradhi/business-policy": pkg("business-policy"),
      "@agenticvaradhi/capability-contracts": pkg("capability-contracts"),
      "@agenticvaradhi/consent": pkg("consent"),
      "@agenticvaradhi/crypto": pkg("crypto"),
      "@agenticvaradhi/delegation": pkg("delegation"),
      "@agenticvaradhi/execution-evidence": pkg("execution-evidence"),
      "@agenticvaradhi/lease-authority": pkg("lease-authority"),
      "@agenticvaradhi/notifications": pkg("notifications"),
      "@agenticvaradhi/operations": pkg("operations"),
      "@agenticvaradhi/policy-engine": pkg("policy-engine"),
      "@agenticvaradhi/recovery": pkg("recovery"),
      "@agenticvaradhi/replay-protection": pkg("replay-protection"),
      "@agenticvaradhi/revocation": pkg("revocation"),
      "@agenticvaradhi/risk-intelligence": pkg("risk-intelligence"),
      "@agenticvaradhi/sdk": pkg("sdk"),
      "@agenticvaradhi/supervisor": pkg("supervisor"),
      "@agenticvaradhi/test-utils": pkg("test-utils"),
      "@agenticvaradhi/ui": pkg("ui"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "packages/**/*.test.ts"],
  },
});
