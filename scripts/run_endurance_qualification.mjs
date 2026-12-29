#!/usr/bin/env node
/**
 * Representative Full-Stack Application Endurance Qualification Runner.
 * Supports staged E1 (600s / 10m), E2 (1800s / 30m), E3 (3600s / 60m), or --duration-sec <N>.
 * Applies conservative memory safety limits (RSS <= 1024 MB) and records exact wall-clock start/end.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createBlankWorkflowGraph,
  createProcurementStarterGraph,
  createSixIndependentWorkflows,
  executeWorkflowGraph,
  importWorkflowGraphJson,
  sanitizeWorkflowForExport,
} from "../packages/workflow-studio/src/index.ts";

const args = process.argv.slice(2);
const stageIdx = args.indexOf("--stage");
const durIdx = args.indexOf("--duration-sec");
const outIdx = args.indexOf("--out");
const paceIdx = args.indexOf("--pace-ms");

const stage = stageIdx >= 0 ? args[stageIdx + 1] : "bounded-60s";
const STAGE_SECONDS = { E1: 600, E2: 1800, E3: 3600, "bounded-60s": 60 };
const targetSec = durIdx >= 0 ? Number(args[durIdx + 1]) : (STAGE_SECONDS[stage] ?? 60);
const paceMs = paceIdx >= 0 ? Math.max(0, Number(args[paceIdx + 1])) : 0;
const MAX_RSS_MB = 1024;
const cpuStart = process.cpuUsage();

const workflows = [createProcurementStarterGraph(), ...createSixIndependentWorkflows()];
const latencies = [];
let completedWorkflows = 0;
let completedNodes = 0;
let failedOps = 0;
let securityInterventions = 0;
let persistenceRoundTrips = 0;
let abortedReason = null;

const memStart = process.memoryUsage();
let peakRssBytes = memStart.rss;
let peakHeapBytes = memStart.heapUsed;

const startedAt = new Date().toISOString();
const t0 = performance.now();
const deadlineMs = t0 + targetSec * 1000;

let iter = 0;
while (performance.now() < deadlineMs) {
  const wf = workflows[iter % workflows.length];
  const w0 = performance.now();
  try {
    const report = await executeWorkflowGraph(wf, {
      simulateRogueSupplier: iter % 2 === 0,
      approveHumanGate: iter % 3 !== 0,
    });
    completedWorkflows++;
    completedNodes += report.nodeRecords.length;
    securityInterventions += report.businessOutcome.securityInterventions;

    // Exercise blank creation + secret-safe export + validated re-import every 25 iterations
    if (iter % 25 === 0) {
      const blank = createBlankWorkflowGraph(`Endurance-${iter}`);
      const { sanitized } = sanitizeWorkflowForExport(blank);
      const reimp = importWorkflowGraphJson(JSON.stringify(sanitized));
      if (!reimp.ok) failedOps++;
      else persistenceRoundTrips++;
    }
  } catch {
    failedOps++;
  }
  latencies.push(Number((performance.now() - w0).toFixed(3)));
  iter++;

  if (paceMs > 0) {
    await new Promise((r) => setTimeout(r, paceMs));
  }

  if (iter % 100 === 0) {
    const m = process.memoryUsage();
    if (m.rss > peakRssBytes) peakRssBytes = m.rss;
    if (m.heapUsed > peakHeapBytes) peakHeapBytes = m.heapUsed;
    if (m.rss / (1024 * 1024) > MAX_RSS_MB) {
      abortedReason = `Hardware safety limit exceeded: RSS ${(m.rss / (1024 * 1024)).toFixed(1)} MB > ${MAX_RSS_MB} MB`;
      break;
    }
  }
}

const finishedAt = new Date().toISOString();
const elapsedSec = Number(((performance.now() - t0) / 1000).toFixed(2));
const memEnd = process.memoryUsage();
const cpuDelta = process.cpuUsage(cpuStart);
const cpuUtilPct = Number((((cpuDelta.user + cpuDelta.system) / 1000) / Math.max(1, elapsedSec * 1000) * 100).toFixed(1));
latencies.sort((a, b) => a - b);
const pct = (p) => latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))] ?? 0;

const summary = {
  stage,
  targetDurationSec: targetSec,
  actualDurationSec: elapsedSec,
  startedAt,
  finishedAt,
  abortedReason,
  completed: !abortedReason && elapsedSec >= targetSec * 0.98,
  host: {
    platform: os.platform(),
    arch: os.arch(),
    cpus: os.cpus().length,
    totalMemGb: Number((os.totalmem() / (1024 ** 3)).toFixed(1)),
    nodeVersion: process.version,
  },
  workload: {
    distinctWorkflowsRotated: workflows.length,
    completedWorkflows,
    completedNodes,
    persistenceRoundTrips,
    securityInterventions,
    failedOps,
    workflowsPerSec: Number((completedWorkflows / Math.max(0.1, elapsedSec)).toFixed(1)),
  },
  latencyMs: {
    p50: pct(50),
    p95: pct(95),
    p99: pct(99),
  },
  memoryMb: {
    startRss: Number((memStart.rss / (1024 * 1024)).toFixed(1)),
    endRss: Number((memEnd.rss / (1024 * 1024)).toFixed(1)),
    peakRss: Number((peakRssBytes / (1024 * 1024)).toFixed(1)),
    startHeap: Number((memStart.heapUsed / (1024 * 1024)).toFixed(1)),
    endHeap: Number((memEnd.heapUsed / (1024 * 1024)).toFixed(1)),
    peakHeap: Number((peakHeapBytes / (1024 * 1024)).toFixed(1)),
  },
  cpuUtilizationPct: cpuUtilPct,
  paceMs,
};

if (outIdx >= 0 && args[outIdx + 1]) {
  fs.mkdirSync(path.dirname(args[outIdx + 1]), { recursive: true });
  fs.writeFileSync(args[outIdx + 1], JSON.stringify(summary, null, 2), "utf8");
}
console.log(JSON.stringify(summary, null, 2));
process.exit(failedOps > 0 || abortedReason ? 1 : 0);
