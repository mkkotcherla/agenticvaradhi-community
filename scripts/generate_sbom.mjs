#!/usr/bin/env node
/**
 * Generates a CycloneDX 1.5 JSON Software Bill of Materials (SBOM.json)
 * and dependency license inventory from package-lock.json.
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
const pkgs = lock.packages || {};

const components = [];
const licenseCounts = {};

for (const [pkgPath, meta] of Object.entries(pkgs)) {
  if (!pkgPath || !pkgPath.startsWith("node_modules/")) continue;
  const name = pkgPath.replace(/^node_modules\//, "");
  const license = typeof meta.license === "string" ? meta.license : "UNKNOWN";
  licenseCounts[license] = (licenseCounts[license] || 0) + 1;
  components.push({
    type: "library",
    name,
    version: meta.version || "0.0.0",
    scope: meta.dev ? "optional" : "required",
    licenses: [{ license: { id: license } }],
    purl: `pkg:npm/${name.replace("@", "%40")}@${meta.version || "0.0.0"}`,
  });
}

const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: "application",
      name: "agenticvaradhi",
      version: "0.1.0-rc.2",
      licenses: [{ license: { id: "Apache-2.0" } }],
    },
  },
  components,
};

fs.writeFileSync(path.join(ROOT, "SBOM.json"), JSON.stringify(sbom, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ sbomFile: "SBOM.json", totalComponents: components.length, licenseCounts }, null, 2));
