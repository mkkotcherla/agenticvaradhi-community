#!/usr/bin/env node
/**
 * Automated Markdown broken-link checker for README.md and docs/*.md.
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const files = [
  path.join(ROOT, "README.md"),
  ...fs.readdirSync(path.join(ROOT, "docs")).filter((f) => f.endsWith(".md")).map((f) => path.join(ROOT, "docs", f)),
];

const linkRegex = /\[[^\]]+\]\(([^)]+)\)/g;
const broken = [];
let checked = 0;

for (const file of files) {
  const content = fs.readFileSync(file, "utf8");
  let match;
  while ((match = linkRegex.exec(content)) !== null) {
    const target = match[1].split("#")[0].trim();
    if (!target || target.startsWith("http://") || target.startsWith("https://") || target.startsWith("mailto:")) {
      continue;
    }
    checked++;
    const resolved = path.resolve(path.dirname(file), target);
    if (!fs.existsSync(resolved)) {
      broken.push({ source: path.relative(ROOT, file), link: target });
    }
  }
}

if (broken.length > 0) {
  console.error("BROKEN DOC LINKS FOUND:", broken);
  process.exit(1);
}

console.log(`DOCS LINK CHECK PASS: Verified ${checked} local links across ${files.length} markdown files; 0 broken links.`);
