import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");

describe("Provider Configuration & Zero-Secret Security Checks", () => {
  const manifestPaths = [
    path.join(ROOT, "apps/workbench/public/agent-manifest.json"),
    path.join(ROOT, "apps/service-agent/public/agent-manifest.json"),
  ];

  it("configures HTTPS BYOK routers with mock=false and zero embedded credentials", () => {
    for (const p of manifestPaths) {
      const raw = fs.readFileSync(p, "utf8");
      const json = JSON.parse(raw) as {
        llm_router: { base_url: string; byok_router: string; mock: boolean };
      };
      expect(json.llm_router.base_url.startsWith("https://")).toBe(true);
      expect(json.llm_router.byok_router.startsWith("https://")).toBe(true);
      expect(json.llm_router.mock).toBe(false);
      expect(raw).not.toMatch(/sk-|otk_v1_|Bearer\s+[A-Za-z0-9]/);
    }
  });
});
