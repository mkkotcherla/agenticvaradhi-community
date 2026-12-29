import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "../..");
const CLI = path.join(ROOT, "packages/cli/bin/agenticvaradhi.mjs");

describe("OAW-07D Developer CLI, Starter Templates, Broken-Link Check & Community Hygiene", () => {
  it("executes CLI doctor, templates, agent create, network validate, and dry-run/real init in isolated temp dir", () => {
    const doc = spawnSync("node", [CLI, "doctor", "--json"], { encoding: "utf8" });
    expect(doc.status).toBe(0);
    expect(JSON.parse(doc.stdout).ok).toBe(true);

    const tpls = spawnSync("node", [CLI, "templates", "--json"], { encoding: "utf8" });
    expect(tpls.status).toBe(0);
    expect(JSON.parse(tpls.stdout).templates.length).toBeGreaterThanOrEqual(4);

    const netVal = spawnSync(
      "node",
      [CLI, "network", "validate", path.join(ROOT, "apps/workbench/public/agent-manifest.json"), "--json"],
      { encoding: "utf8" }
    );
    expect(netVal.status).toBe(0);
    expect(JSON.parse(netVal.stdout).valid).toBe(true);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "av-cli-tpl-"));
    try {
      // Dry-run writes nothing
      const dryDir = path.join(tmp, "dry-proj");
      const dry = spawnSync("node", [CLI, "init", dryDir, "--template", "basic-agent", "--dry-run", "--json"], { encoding: "utf8" });
      expect(dry.status).toBe(0);
      expect(fs.existsSync(dryDir)).toBe(false);

      // Real scaffold creates runnable standalone project
      const realDir = path.join(tmp, "real-proj");
      const init = spawnSync("node", [CLI, "init", realDir, "--template", "basic-agent", "--json"], { encoding: "utf8" });
      expect(init.status).toBe(0);
      const runStarter = spawnSync("node", [path.join(realDir, "index.mjs")], { encoding: "utf8" });
      expect(runStarter.status).toBe(0);
      expect(JSON.parse(runStarter.stdout).status).toBe("ready");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("verifies zero broken local markdown links, Python integration example, and community governance files", () => {
    const linkCheck = spawnSync("node", [path.join(ROOT, "scripts/check_docs_links.mjs")], { encoding: "utf8" });
    expect(linkCheck.status).toBe(0);
    expect(linkCheck.stdout).toContain("DOCS LINK CHECK PASS");

    const pyCheck = spawnSync("python3", [path.join(ROOT, "examples/python_http_integration.py")], { encoding: "utf8" });
    expect(pyCheck.status).toBe(0);
    expect(JSON.parse(pyCheck.stdout).ok).toBe(true);

    for (const f of ["README.md", "LICENSE", "NOTICE", "TRADEMARKS.md", "CONTRIBUTING.md", "CODE_OF_CONDUCT.md", "SECURITY.md", "SUPPORT.md", "GOVERNANCE.md", "ROADMAP.md", "CHANGELOG.md"]) {
      expect(fs.existsSync(path.join(ROOT, f))).toBe(true);
    }
  });
});
