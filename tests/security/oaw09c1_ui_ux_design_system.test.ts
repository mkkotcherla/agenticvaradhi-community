import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  AGENTICVARADHI_NAV_ITEMS,
  DESIGN_TOKENS,
  LEGACY_ROUTE_REDIRECTS,
  OPERATIONAL_STATUS_REGISTRY,
  PRODUCT_BRAND,
  SERVICE_DISPLAY_REGISTRY,
  getOperationalStatus,
  getServiceDisplayName,
  type OperationalStatus,
} from "@agenticvaradhi/ui";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("OAW-09C.1 Enterprise White-Theme Design System, Brand & Status Registry", () => {
  it("enforces canonical AgenticVaradhi branding and clean service display names", () => {
    expect(PRODUCT_BRAND.displayName).toBe("AgenticVaradhi");
    expect(PRODUCT_BRAND.brandingStatus).toBe("approved");
    expect(getServiceDisplayName("attestlease_service")).toBe("Trust Verification Service");
    expect(getServiceDisplayName("attestlease_workbench")).toBe("AgenticVaradhi Workbench");
    expect(getServiceDisplayName("orchesvyn_partner_demo")).toBe("Partner Fulfillment Network");
    expect(Object.keys(SERVICE_DISPLAY_REGISTRY).length).toBeGreaterThanOrEqual(3);
  });

  it("validates WCAG 2.2 AA contrast ratios across all white-theme color tokens", () => {
    const c = DESIGN_TOKENS.colors;
    expect(c.surfacePrimary).toBe("#FFFFFF");
    expect(c.appBackground).toBe("#F8FAFC");
    expect(c.surfaceSecondary).toBe("#F1F5F9");
    expect(c.border).toBe("#E2E8F0");
    expect(c.textPrimary).toBe("#0F172A");
    expect(c.textSecondary).toBe("#64748B");
    expect(c.actionPrimary).toBe("#2563EB");

    // WCAG 2.2 AA normal text >= 4.5:1
    expect(contrastRatio(c.textPrimary, c.surfacePrimary)).toBeGreaterThanOrEqual(15);
    expect(contrastRatio(c.textPrimary, c.appBackground)).toBeGreaterThanOrEqual(14);
    expect(contrastRatio(c.textSecondary, c.surfacePrimary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", c.actionPrimary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.success, c.successSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.warning, c.warningSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.error, c.errorSoft)).toBeGreaterThanOrEqual(4.5);
  });

  it("provides 21 standardized non-color-only operational statuses", () => {
    const keys = Object.keys(OPERATIONAL_STATUS_REGISTRY) as OperationalStatus[];
    expect(keys.length).toBe(21);
    for (const k of keys) {
      const meta = getOperationalStatus(k);
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.symbol.length).toBeGreaterThan(0);
      expect(meta.accessibleText).toContain(meta.label);
      expect(meta.description.length).toBeGreaterThan(10);
    }
    // Rate-limited P2 must never be green/success
    expect(getOperationalStatus("rate_limited").tone).toBe("warning");
    expect(getOperationalStatus("not_verified").tone).toBe("warning");
    expect(getOperationalStatus("offline").tone).toBe("warning");
  });

  it("defines 20+ workflow-oriented navigation routes with valid legacy redirects", () => {
    expect(AGENTICVARADHI_NAV_ITEMS.length).toBeGreaterThanOrEqual(20);
    const ids = new Set(AGENTICVARADHI_NAV_ITEMS.map((i) => i.id));
    expect(ids.size).toBe(AGENTICVARADHI_NAV_ITEMS.length);
    for (const target of Object.values(LEGACY_ROUTE_REDIRECTS)) {
      expect(ids.has(target)).toBe(true);
    }
  });

  it("contains zero user-facing Orchesvyn or AttestLease Service Agent strings in app UI sources", () => {
    const repoRoot = path.resolve(process.cwd());
    const dirs = [
      path.join(repoRoot, "apps/workbench/src"),
      path.join(repoRoot, "apps/service-agent/src"),
      path.join(repoRoot, "apps/partner-demo/src"),
      path.join(repoRoot, "apps/docs-site/src"),
      path.join(repoRoot, "packages/ui/src"),
    ];
    const forbidden = [
      /Orchesvyn Operations/i,
      /AttestLease Service Agent/,
      /AttestLease Workbench/,
      /Guided Judge/i,
      /Competition Mode/i,
      /\(OAW-0[0-9]/,
    ];
    const hits: string[] = [];
    function scan(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) scan(full);
        else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
          const content = fs.readFileSync(full, "utf8");
          for (const re of forbidden) {
            if (re.test(content)) hits.push(`${path.relative(repoRoot, full)} matched ${re}`);
          }
        }
      }
    }
    for (const d of dirs) scan(d);
    expect(hits).toEqual([]);
  });
});
