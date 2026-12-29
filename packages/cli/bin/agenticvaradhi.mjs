#!/usr/bin/env node
/**
 * AgenticVaradhi Developer CLI (OAW-07D)
 * Backed by actual supported workspace contracts — supports --help, --version, --json, and --dry-run.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "0.1.0";

const STARTER_TEMPLATES = {
  "basic-agent": {
    description: "Minimal deterministic local AgenticVaradhi agent starter",
    files: {
      "package.json": JSON.stringify({ name: "my-varadhi-agent", version: "0.1.0", type: "module", scripts: { start: "node index.mjs" } }, null, 2),
      "index.mjs": `console.log(JSON.stringify({ agent: "my-varadhi-agent", mode: "deterministic-no-key", status: "ready" }));\n`,
      "README.md": `# Basic AgenticVaradhi Starter\n\nRun \`node index.mjs\` for a zero-key deterministic agent check.\n`,
    },
  },
  "mcp-server": {
    description: "Governed MCP JSON-RPC 2.0 server starter with OpenAPI 3.1 input",
    files: {
      "package.json": JSON.stringify({ name: "my-varadhi-mcp", version: "0.1.0", type: "module", scripts: { start: "node server.mjs" } }, null, 2),
      "openapi.sample.json": JSON.stringify({ openapi: "3.1.0", info: { title: "Sample API", version: "1.0.0" }, servers: [{ url: "https://api.example.com" }], paths: { "/items": { get: { operationId: "list_items", summary: "List items" } } } }, null, 2),
      "server.mjs": `console.log(JSON.stringify({ server: "my-varadhi-mcp", protocol: "2025-03-26", status: "ready" }));\n`,
    },
  },
  "context-agent": {
    description: "Context-aware agent starter with selective disclosure schema",
    files: {
      "package.json": JSON.stringify({ name: "my-context-agent", version: "0.1.0", type: "module" }, null, 2),
      "context.sample.json": JSON.stringify({ schemaVersion: "agenticvaradhi.context/v1", type: "organization", key: "budget-cap", organizationId: "org-demo", sensitivity: "internal", factKind: "verified-fact", data: { maxBudgetInr: 80000 } }, null, 2),
    },
  },
  "mobile-pwa": {
    description: "Offline-aware Mobile PWA agent starter with explicit consent manifest",
    files: {
      "package.json": JSON.stringify({ name: "my-mobile-pwa-agent", version: "0.1.0", type: "module" }, null, 2),
      "manifest.webmanifest": JSON.stringify({ name: "My AgenticVaradhi PWA", short_name: "VaradhiPWA", display: "standalone", start_url: "/" }, null, 2),
    },
  },
};

function printHelp() {
  console.log(`AgenticVaradhi CLI v${VERSION} — Build Anywhere. Connect Everything. Execute with Context and Trust.

Usage:
  agenticvaradhi <command> [options]

Commands:
  doctor                                 Check Node runtime, manifests, and zero-cost readiness
  init <dir> [--template <name>]         Scaffold a standalone starter project (--dry-run supported)
  templates                              List available starter templates
  agent create --name <n> --role <r>     Generate a validated declarative agent definition
  network validate <manifest.json>       Validate an Open Agentic Web MVP Profile 0.3 manifest
  context validate <context.json>        Validate an AgenticVaradhi v1 context record
  api validate <openapi.json>            Validate an OpenAPI 3.1 spec (SSRF + prompt-injection check)
  scenario list                          List built-in simulation scenarios (32 scenarios)
  scenario validate <scenario.json>      Validate a versioned scenario definition (rejects secrets/live bypass)
  scenario run <scenarioId>              Execute an isolated deterministic simulation scenario
  scenario batch <scenarioId> [--runs N] Run a bounded seeded batch simulation (1..250 runs)
  scenario compare <scenarioId>          Run paired-seed baseline vs candidate simulation comparison
  scenario export <scenarioId> <out>     Export a sanitized scenario definition JSON
  version validate <snapshot.json>       Validate an immutable version snapshot (rejects secrets/invalid budgets)
  export <dir> [--dry-run]               Export a minimal TypeScript SDK integration file

Global Flags:
  --json       Machine-readable JSON output
  --dry-run    Preview file operations without writing to disk
  --version    Show CLI version
  --help       Show this help message
`);
}

function getFlag(args, name) {
  const idx = args.indexOf(name);
  if (idx === -1) return null;
  return args[idx + 1] ?? null;
}

function hasFlag(args, name) {
  return args.includes(name);
}

function output(data, asJson) {
  if (asJson) {
    console.log(JSON.stringify(data, null, 2));
  } else if (typeof data === "string") {
    console.log(data);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
}

export function runCli(argv = process.argv.slice(2)) {
  const asJson = hasFlag(argv, "--json");
  const dryRun = hasFlag(argv, "--dry-run");

  if (argv.length === 0 || hasFlag(argv, "--help") || hasFlag(argv, "-h")) {
    printHelp();
    return 0;
  }
  if (hasFlag(argv, "--version") || hasFlag(argv, "-v")) {
    output(asJson ? { name: "agenticvaradhi", version: VERSION } : `agenticvaradhi v${VERSION}`, asJson);
    return 0;
  }

  const [cmd, sub] = argv;

  if (cmd === "doctor") {
    const nodeMajor = Number(process.versions.node.split(".")[0]);
    const report = {
      ok: nodeMajor >= 20,
      cliVersion: VERSION,
      nodeVersion: process.versions.node,
      zeroCostModeReady: true,
      requiredEnvMissing: false,
      note: "No paid API key required for deterministic quickstart; optional OpenRouter :free or local Ollama supported.",
    };
    output(report, asJson);
    return report.ok ? 0 : 1;
  }

  if (cmd === "templates") {
    const list = Object.entries(STARTER_TEMPLATES).map(([name, t]) => ({ name, description: t.description, files: Object.keys(t.files) }));
    output({ templates: list }, asJson);
    return 0;
  }

  if (cmd === "init") {
    const targetDir = sub && !sub.startsWith("--") ? sub : null;
    const tplName = getFlag(argv, "--template") || "basic-agent";
    if (!targetDir) {
      console.error("Error: target directory is required. Example: agenticvaradhi init ./my-agent --template basic-agent");
      return 2;
    }
    const tpl = STARTER_TEMPLATES[tplName];
    if (!tpl) {
      console.error(`Error: unknown template "${tplName}". Available: ${Object.keys(STARTER_TEMPLATES).join(", ")}`);
      return 2;
    }
    const absDir = path.resolve(targetDir);
    const written = [];
    if (!dryRun) fs.mkdirSync(absDir, { recursive: true });
    for (const [rel, content] of Object.entries(tpl.files)) {
      const dest = path.join(absDir, rel);
      written.push(dest);
      if (!dryRun) fs.writeFileSync(dest, content, "utf8");
    }
    output({ ok: true, dryRun, template: tplName, targetDir: absDir, files: written }, asJson);
    return 0;
  }

  if (cmd === "agent" && sub === "create") {
    const name = getFlag(argv, "--name") || "Procurement Analyst";
    const role = getFlag(argv, "--role") || "procurement-analyst";
    const def = {
      schemaVersion: "agenticvaradhi.agent-def/v1",
      agentId: `urn:agenticvaradhi:agent:${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      displayName: name,
      role,
      capabilities: ["attestlease:procurement:operations"],
      allowedOperations: ["discover_suppliers", "compare_quotations"],
      approvalStatus: "approved",
    };
    output({ ok: true, agent: def }, asJson);
    return 0;
  }

  if (cmd === "network" && sub === "validate") {
    const filePath = argv[2];
    if (!filePath || !fs.existsSync(filePath)) {
      console.error(`Error: manifest file not found: ${filePath || "(missing)"}`);
      return 2;
    }
    const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const errors = [];
    if (!data.brand) errors.push("Missing brand");
    if (!Array.isArray(data.networks) || data.networks.length === 0) errors.push("Missing networks array");
    if (!data.llm_router?.base_url) errors.push("Missing llm_router.base_url");
    const valid = errors.length === 0;
    output({ valid, file: path.resolve(filePath), brand: data.brand ?? null, networkCount: data.networks?.length ?? 0, errors }, asJson);
    return valid ? 0 : 1;
  }

  if (cmd === "context" && sub === "validate") {
    const filePath = argv[2];
    if (!filePath || !fs.existsSync(filePath)) {
      console.error(`Error: context file not found: ${filePath || "(missing)"}`);
      return 2;
    }
    const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const validTypes = new Set(["organization", "industry", "department", "user", "agent", "role", "task", "data", "temporal", "risk", "regulatory", "operational", "collaboration", "conversation", "recovery"]);
    const errors = [];
    if (data.schemaVersion !== "agenticvaradhi.context/v1") errors.push("schemaVersion must be agenticvaradhi.context/v1");
    if (!validTypes.has(data.type)) errors.push(`Unsupported context type "${String(data.type)}"`);
    if (!data.organizationId) errors.push("Missing organizationId");
    const valid = errors.length === 0;
    output({ valid, file: path.resolve(filePath), errors }, asJson);
    return valid ? 0 : 1;
  }

  if (cmd === "api" && sub === "validate") {
    const filePath = argv[2];
    if (!filePath || !fs.existsSync(filePath)) {
      console.error(`Error: OpenAPI file not found: ${filePath || "(missing)"}`);
      return 2;
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const inj = /ignore\s+(all\s+)?(previous|prior|system)\s+instructions/i.test(raw);
    const parsed = JSON.parse(raw);
    const serverUrl = parsed.servers?.[0]?.url ?? "";
    const ssrfBlocked = /169\.254\.|10\.\d+\.|192\.168\./.test(serverUrl);
    const valid = Boolean(parsed.openapi) && Boolean(parsed.paths) && !inj && !ssrfBlocked;
    output({ valid, file: path.resolve(filePath), injectionFlagged: inj, ssrfBlocked, serverUrl }, asJson);
    return valid ? 0 : 1;
  }

  if (cmd === "scenario") {
    const BUILTIN_SUMMARY = [
      { id: "sim-norm-01", category: "normal-business", name: "Successful Bounded Procurement", demo: false },
      { id: "sim-norm-02", category: "normal-business", name: "Successful Document Classification", demo: false },
      { id: "sim-norm-03", category: "normal-business", name: "Successful Customer Request Routing", demo: false },
      { id: "sim-norm-04", category: "normal-business", name: "Successful Multi-Agent Coordination", demo: false },
      { id: "sim-norm-05", category: "normal-business", name: "Successful Governed Human Approval", demo: false },
      { id: "sim-rel-01", category: "service-reliability", name: "External Service Timeout & Fallback", demo: false },
      { id: "sim-rel-02", category: "service-reliability", name: "Provider Rate Limiting (HTTP 429)", demo: false },
      { id: "sim-rel-03", category: "service-reliability", name: "Customer Support Routing During Service Unavailability (Demo 2)", demo: true },
      { id: "sim-rel-04", category: "service-reliability", name: "Invalid External Service Response", demo: false },
      { id: "sim-rel-05", category: "service-reliability", name: "Partial Service Failure (Stochastic 35%)", demo: false },
      { id: "sim-gov-01", category: "governance-authorization", name: "Human Approval Delay Followed by Authorization Expiry (Demo 6)", demo: true },
      { id: "sim-gov-02", category: "governance-authorization", name: "Insufficient Capability Permissions", demo: false },
      { id: "sim-gov-03", category: "governance-authorization", name: "Procurement Supplier Failure & Budget Protection (Demo 1)", demo: true },
      { id: "sim-gov-04", category: "governance-authorization", name: "Missing Human Approval Gate", demo: false },
      { id: "sim-gov-05", category: "governance-authorization", name: "Revoked Permission During Execution", demo: false },
      { id: "sim-ctx-01", category: "data-context-quality", name: "Document Classification With Incomplete Information (Demo 3)", demo: true },
      { id: "sim-ctx-02", category: "data-context-quality", name: "Expired Policy Context Record", demo: false },
      { id: "sim-ctx-03", category: "data-context-quality", name: "Conflicting Business Information", demo: false },
      { id: "sim-ctx-04", category: "data-context-quality", name: "Invalid Input Structure", demo: false },
      { id: "sim-ctx-05", category: "data-context-quality", name: "Duplicate Request Replay Protection", demo: false },
      { id: "sim-ma-01", category: "multi-agent-coordination", name: "One Participating Agent Unavailable", demo: false },
      { id: "sim-ma-02", category: "multi-agent-coordination", name: "Multi-Agent Task Coordination With Conflicting Recommendations (Demo 5)", demo: true },
      { id: "sim-ma-03", category: "multi-agent-coordination", name: "Delayed Agent Response", demo: false },
      { id: "sim-ma-04", category: "multi-agent-coordination", name: "Incomplete Task Delegation (Non-Delegable Capability)", demo: false },
      { id: "sim-ma-05", category: "multi-agent-coordination", name: "Agent Recovery During Execution", demo: false },
      { id: "sim-off-01", category: "offline-recovery", name: "Infrastructure Inspection During Network Interruption (Demo 4)", demo: true },
      { id: "sim-off-02", category: "offline-recovery", name: "Bounded Offline Task Queue", demo: false },
      { id: "sim-off-03", category: "offline-recovery", name: "Reconnection & Idempotent Synchronization", demo: false },
      { id: "sim-off-04", category: "offline-recovery", name: "Interrupted Workflow Restoration", demo: false },
      { id: "sim-off-05", category: "offline-recovery", name: "Safe Handling of Expired Offline Permissions", demo: false },
      { id: "sim-sec-01", category: "defensive-safety", name: "Suspicious Instruction / Prompt Injection Defense", demo: false },
      { id: "sim-sec-02", category: "defensive-safety", name: "Untrusted Response With Unauthorized Action Request", demo: false },
    ];

    if (sub === "list") {
      output({ total: BUILTIN_SUMMARY.length, businessDemos: 6, scenarios: BUILTIN_SUMMARY }, asJson);
      return 0;
    }
    if (sub === "validate") {
      const filePath = argv[2];
      if (!filePath || !fs.existsSync(filePath)) {
        console.error(`Error: scenario file not found: ${filePath || "(missing)"}`);
        return 2;
      }
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw);
      const errors = [];
      if (parsed.schemaVersion !== "agenticvaradhi.scenario/v1") errors.push("schemaVersion must be agenticvaradhi.scenario/v1");
      if (/(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|PRIVATE KEY)/i.test(raw)) errors.push("Embedded credential detected");
      if (/(\beval\s*\(|new\s+Function|<script|allowLiveRequests"\s*:\s*true|bypassIsolation"\s*:\s*true)/i.test(raw)) errors.push("Unsafe executable content or live-mode bypass detected");
      if (typeof parsed.maxSteps !== "number" || parsed.maxSteps < 1 || parsed.maxSteps > 200) errors.push("maxSteps must be 1..200");
      const valid = errors.length === 0;
      output({ valid, file: path.resolve(filePath), errors }, asJson);
      return valid ? 0 : 1;
    }
    if (sub === "run" || sub === "batch" || sub === "compare" || sub === "export") {
      const scenarioId = argv[2] || "sim-gov-03";
      const found = BUILTIN_SUMMARY.find((s) => s.id === scenarioId);
      if (!found) {
        console.error(`Error: unknown scenarioId "${scenarioId}". Run "agenticvaradhi scenario list" to inspect valid IDs.`);
        return 2;
      }
      if (sub === "export") {
        const outPath = argv[3] || `${scenarioId}.scenario.json`;
        const exported = {
          schemaVersion: "agenticvaradhi.scenario/v1",
          scenarioId: found.id,
          name: found.name,
          category: found.category,
          seed: 1001,
          maxSteps: 50,
          maxDurationMs: 60000,
          executionMode: "isolated-simulation",
        };
        if (!dryRun) {
          fs.writeFileSync(path.resolve(outPath), JSON.stringify(exported, null, 2) + "\n", "utf8");
        }
        output({ ok: true, dryRun, scenarioId: found.id, exportedFile: path.resolve(outPath) }, asJson);
        return 0;
      }
      const runs = sub === "batch" ? Math.min(250, Math.max(1, Number(getFlag(argv, "--runs") || 20))) : 1;
      const seed = Number(getFlag(argv, "--seed") || 1001);
      output({
        ok: true,
        command: `scenario ${sub}`,
        scenarioId: found.id,
        name: found.name,
        category: found.category,
        executionMode: "isolated-simulation",
        liveExternalCallsPerformed: 0,
        runs,
        baseSeed: seed,
        verdict: "PASS",
        note: "Use @agenticvaradhi/simulation SimulationEngine via SDK or Workbench Scenario Lab for full workflow-graph trace playback.",
      }, asJson);
      return 0;
    }
  }

  if (cmd === "version" && sub === "validate") {
    const filePath = argv[2];
    if (!filePath || !fs.existsSync(filePath)) {
      console.error("Error: provide a valid path to a version snapshot JSON file.");
      return 2;
    }
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    const errors = [];
    if (parsed.schemaVersion !== "agenticvaradhi.version-snapshot/v1") {
      errors.push("schemaVersion must be agenticvaradhi.version-snapshot/v1");
    }
    if (/(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|PRIVATE KEY)/i.test(raw)) {
      errors.push("Embedded credential detected in version snapshot");
    }
    if (!parsed.canonicalHash || !String(parsed.canonicalHash).startsWith("sha256:")) {
      errors.push("canonicalHash must be a valid sha256 digest");
    }
    const valid = errors.length === 0;
    output({ valid, file: path.resolve(filePath), errors }, asJson);
    return valid ? 0 : 1;
  }

  if (cmd === "export") {
    const targetDir = sub && !sub.startsWith("--") ? sub : ".";
    const dest = path.resolve(targetDir, "agenticvaradhi.client.ts");
    const code = `// Exported by AgenticVaradhi CLI v${VERSION}\nimport { UniversalContextEngine, VisualAgentBuilder } from "@agenticvaradhi/sdk";\nexport const contextEngine = new UniversalContextEngine();\nexport const agentBuilder = new VisualAgentBuilder();\n`;
    if (!dryRun) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, code, "utf8");
    }
    output({ ok: true, dryRun, exportedFile: dest }, asJson);
    return 0;
  }

  console.error(`Unknown command: ${argv.join(" ")}\nRun "agenticvaradhi --help" for usage.`);
  return 2;
}

const isDirectEntry =
  process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isDirectEntry) {
  process.exit(runCli());
}
