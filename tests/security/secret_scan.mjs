import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const IGNORE_DIRS = new Set(["node_modules", ".git", "runtime"]);
const IGNORE_FILES = new Set([".env.local"]);
const SECRET_PATTERNS = [
  { name: "OpenAI key", regex: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { name: "OpenRouter key", regex: /\bsk-or-v1-[A-Za-z0-9]{20,}\b/ },
  { name: "Otari key", regex: /\botk_v1_[A-Za-z0-9_-]{16,}\b/ },
  { name: "Anthropic key", regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { name: "GitHub token", regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: "Google API key", regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Private key PEM", regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

const findings = [];
let scannedFiles = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile()) {
      if (IGNORE_FILES.has(entry.name)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if ([".png", ".jpg", ".jpeg", ".woff2", ".ico", ".svg"].includes(ext)) continue;
      scannedFiles++;
      const text = fs.readFileSync(full, "utf8");
      for (const pat of SECRET_PATTERNS) {
        if (pat.regex.test(text)) {
          findings.push({ file: path.relative(ROOT, full), pattern: pat.name });
        }
      }
    }
  }
}

walk(ROOT);

if (findings.length > 0) {
  console.error("SECRET SCAN FAILED:", findings);
  process.exit(1);
}

console.log(`SECRET SCAN PASS: Scanned ${scannedFiles} repository files; 0 secrets or private keys found.`);
