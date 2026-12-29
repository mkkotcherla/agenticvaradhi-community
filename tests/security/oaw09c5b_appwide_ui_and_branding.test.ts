import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(__dirname, "../..");

function collectFiles(dir: string, exts: Set<string>, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, exts, out);
    else if (exts.has(path.extname(entry.name))) out.push(full);
  }
  return out;
}

describe("OAW-09C.5B Application-Wide UI Design System & Branding Qualification", () => {
  it("uses @agenticvaradhi/* namespace across all workspace package.json files", () => {
    const pkgDirs = ["apps", "packages", "services"];
    const violations: string[] = [];
    for (const root of pkgDirs) {
      const base = path.join(REPO_ROOT, root);
      if (!fs.existsSync(base)) continue;
      for (const sub of fs.readdirSync(base)) {
        const pj = path.join(base, sub, "package.json");
        if (!fs.existsSync(pj)) continue;
        const pkg = JSON.parse(fs.readFileSync(pj, "utf8")) as { name?: string };
        if (!pkg.name?.startsWith("@agenticvaradhi/")) {
          violations.push(`${root}/${sub}/package.json -> ${String(pkg.name)}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("eliminates all legacy dark-theme / unstandardized UI classes across all 4 apps", () => {
    const appFiles = collectFiles(path.join(REPO_ROOT, "apps"), new Set([".ts", ".tsx"]));
    const forbidden = [
      /StatusBadge\b/,
      /bg-sky-500\b/,
      /bg-teal-600\b/,
      /bg-cyan-600\b/,
      /bg-violet-600\b/,
      /text-teal-300\b/,
      /text-cyan-300\b/,
      /text-teal-200\b/,
      /text-cyan-200\b/,
      /bg-teal-950/,
    ];
    const hits: string[] = [];
    for (const f of appFiles) {
      const content = fs.readFileSync(f, "utf8");
      for (const re of forbidden) {
        if (re.test(content)) {
          hits.push(`${path.relative(REPO_ROOT, f)} matched ${re.source}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("enforces responsive truncation and accessible full-title disclosure for V3-01 in VisualWorkflowStudioPanel", () => {
    const studioPath = path.join(
      REPO_ROOT,
      "apps/workbench/src/components/VisualWorkflowStudioPanel.tsx"
    );
    const src = fs.readFileSync(studioPath, "utf8");
    expect(src).toContain("title={graph.name}");
    expect(src).toContain("Workflow name: ${graph.name}");
    expect(src).toContain("truncate");
    expect(src).not.toContain('className="h-8 w-52');
  });
});
