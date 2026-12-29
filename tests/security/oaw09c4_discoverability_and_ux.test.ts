import { describe, expect, it } from "vitest";
import {
  WORKSPACE_VIEW_METADATA,
  getOperationalStatus,
} from "@agenticvaradhi/ui";
import { UI_CONTENT_REGISTRY } from "@agenticvaradhi/workflow-studio";

describe("OAW-09C.4 Product Discoverability, Workspace View Metadata & 23-Term UI Content Registry", () => {
  it("defines descriptive metadata for all 3 Workspace Views (Business, Builder, Developer)", () => {
    const views = ["business", "builder", "developer"] as const;
    for (const v of views) {
      const meta = WORKSPACE_VIEW_METADATA[v];
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.tierLabel.length).toBeGreaterThan(0);
      expect(meta.audience.length).toBeGreaterThan(5);
      expect(meta.shortDescription.length).toBeGreaterThan(20);
      expect(meta.capabilities.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("provides all 23 core UI concepts with business/technical explanations, examples, and contextual help", () => {
    expect(UI_CONTENT_REGISTRY.length).toBeGreaterThanOrEqual(23);
    const requiredKeys = [
      "agent",
      "workflow",
      "node",
      "connector",
      "api",
      "mcp",
      "context",
      "knowledge-source",
      "policy",
      "scope",
      "authorization",
      "capability",
      "execution",
      "runtime",
      "byok",
      "provider",
      "attestation",
      "lease",
      "recovery",
      "synchronization",
      "workspace",
      "project",
      "template",
    ];
    const keys = new Set(UI_CONTENT_REGISTRY.map((c) => c.key));
    for (const rk of requiredKeys) {
      expect(keys.has(rk)).toBe(true);
    }
    for (const entry of UI_CONTENT_REGISTRY) {
      expect(entry.displayName.length).toBeGreaterThan(0);
      expect(entry.businessExplanation.length).toBeGreaterThan(10);
      expect(entry.technicalExplanation.length).toBeGreaterThan(10);
      expect(entry.example.length).toBeGreaterThan(2);
      expect(entry.contextualHelp.length).toBeGreaterThan(10);
    }
  });

  it("maps human-readable operational status labels for rate limits and setup requirements", () => {
    expect(getOperationalStatus("rate_limited").label).toBe("Provider Rate Limited");
    expect(getOperationalStatus("not_configured").label).toBe("Setup Required");
    expect(getOperationalStatus("rate_limited").tone).toBe("warning");
  });
});
