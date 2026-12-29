import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");

describe("Dual-Origin Manifest & Cross-Origin Bridge Interoperability", () => {
  it("aligns Origin A allowed_peers with Origin B bridge callerOrigins", () => {
    const wbManifest = JSON.parse(
      fs.readFileSync(path.join(ROOT, "apps/workbench/public/agent-manifest.json"), "utf8")
    ) as { allowed_peers: string[]; peer_policy: { mode: string } };
    const svcManifest = JSON.parse(
      fs.readFileSync(path.join(ROOT, "apps/service-agent/public/agent-manifest.json"), "utf8")
    ) as { actions: { bridge: string; agentTools: string[] } };
    const bridgeJs = fs.readFileSync(
      path.join(ROOT, "apps/service-agent/public/bridge/bridge-actions.js"),
      "utf8"
    );

    expect(wbManifest.peer_policy.mode).toBe("closed");
    expect(wbManifest.allowed_peers).toContain("https://agenticvaradhi-service.vercel.app");
    expect(svcManifest.actions.bridge).toBe("./bridge/action-bridge.html");
    expect(svcManifest.actions.agentTools).toContain("verify_lease_envelope");
    expect(bridgeJs).toContain("https://agenticvaradhi.vercel.app");
  });
});
