import { canonicalizeJson } from "@agenticvaradhi/capability-contracts";
import { sha256Hex } from "@agenticvaradhi/crypto";

export interface EvidenceLedgerEntry {
  index: number;
  timestamp: string;
  correlationId: string;
  origin: string;
  actorAgentId: string;
  eventType: string;
  decision: "ALLOW" | "DENY" | "REQUIRE_APPROVAL" | "RESTRICT" | "HOLD" | "INFO";
  detail: string;
  prevHashSha256: string | null;
  entryHashSha256: string;
}

export class ExecutionEvidenceLedger {
  private readonly entries: EvidenceLedgerEntry[] = [];

  async append(input: {
    correlationId: string;
    origin: string;
    actorAgentId: string;
    eventType: string;
    decision: EvidenceLedgerEntry["decision"];
    detail: string;
  }): Promise<EvidenceLedgerEntry> {
    const prevHashSha256 =
      this.entries.length > 0 ? this.entries[this.entries.length - 1].entryHashSha256 : null;
    const base = {
      index: this.entries.length,
      timestamp: new Date().toISOString(),
      correlationId: input.correlationId,
      origin: input.origin,
      actorAgentId: input.actorAgentId,
      eventType: input.eventType,
      decision: input.decision,
      detail: input.detail,
      prevHashSha256,
    };
    const entryHashSha256 = await sha256Hex(canonicalizeJson(base));
    const entry: EvidenceLedgerEntry = { ...base, entryHashSha256 };
    this.entries.push(entry);
    return structuredClone(entry);
  }

  async verifyChainIntegrity(): Promise<{ valid: boolean; brokenAtIndex?: number }> {
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      const expectedPrev = i === 0 ? null : this.entries[i - 1].entryHashSha256;
      if (e.prevHashSha256 !== expectedPrev) return { valid: false, brokenAtIndex: i };
      const { entryHashSha256, ...base } = e;
      const computed = await sha256Hex(canonicalizeJson(base));
      if (computed !== entryHashSha256) return { valid: false, brokenAtIndex: i };
    }
    return { valid: true };
  }

  listEntries(): EvidenceLedgerEntry[] {
    return this.entries.map((e) => structuredClone(e));
  }

  exportJson(): string {
    return JSON.stringify(this.entries, null, 2);
  }
}

/* ============================================================================
 * OAW-09I.1 — Hierarchical Execution Tracing, Redaction & Safe Dry-Run Replay
 * ============================================================================ */

export const TRACE_SPAN_SCHEMA_VERSION = "agenticvaradhi.trace-span/v1" as const;

export type TraceSpanKind =
  | "workflow"
  | "agent"
  | "tool"
  | "model"
  | "policy"
  | "authz"
  | "context"
  | "recovery"
  | "approval";

export type TraceSpanStatus = "ok" | "error" | "blocked" | "recovered" | "skipped";
export type TraceEffectKind = "read" | "write" | "irreversible";

export interface TraceTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface TraceSpan {
  schemaVersion: typeof TRACE_SPAN_SCHEMA_VERSION;
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  correlationId: string;
  workflowId: string;
  workflowVersion: string;
  spanKind: TraceSpanKind;
  name: string;
  effect: TraceEffectKind;
  startedAt: string;
  durationMs: number;
  status: TraceSpanStatus;
  attributes: Record<string, unknown>;
  redactedKeys: string[];
  tokenUsage?: TraceTokenUsage;
  receiptHash?: string;
}

export interface ExecutionTraceRecord {
  traceId: string;
  correlationId: string;
  workflowId: string;
  workflowName: string;
  workflowVersion: string;
  startedAt: string;
  finishedAt: string;
  totalDurationMs: number;
  status: TraceSpanStatus;
  spans: TraceSpan[];
  receiptDigestSha256: string;
}

export interface TraceReplayStepResult {
  spanId: string;
  name: string;
  spanKind: TraceSpanKind;
  effect: TraceEffectKind;
  originalStatus: TraceSpanStatus;
  replayOutcome: "REPLAYED_READ" | "DRY_RUN_INTERCEPTED" | "SKIPPED_BLOCKED";
  externalSideEffectExecuted: boolean;
  note: string;
}

export interface SafeReplayResult {
  traceId: string;
  replayedAt: string;
  replayMode: "sandbox-dry-run";
  totalSpans: number;
  replayedReadSpans: number;
  interceptedSideEffects: number;
  externalMutationsPerformed: 0;
  steps: TraceReplayStepResult[];
}

export interface TraceComparisonDiff {
  baselineTraceId: string;
  candidateTraceId: string;
  durationDeltaMs: number;
  spanCountDelta: number;
  statusChanged: boolean;
  baselineStatus: TraceSpanStatus;
  candidateStatus: TraceSpanStatus;
  addedSpanNames: string[];
  removedSpanNames: string[];
  newlyBlockedSpans: string[];
}

const SENSITIVE_KEY_RE =
  /(api[_-]?key|secret|token|password|passwd|authorization|cookie|private[_-]?key|credential|ssn|aadhaar)/i;
const SENSITIVE_VALUE_RE = /(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|-----BEGIN\s+[A-Z ]+PRIVATE KEY-----)/i;

export function redactSensitiveAttributes(
  input: Record<string, unknown>
): { sanitized: Record<string, unknown>; redactedKeys: string[] } {
  const sanitized: Record<string, unknown> = {};
  const redactedKeys: string[] = [];

  for (const [key, val] of Object.entries(input)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      sanitized[key] = "[REDACTED]";
      redactedKeys.push(key);
      continue;
    }
    if (typeof val === "string" && SENSITIVE_VALUE_RE.test(val)) {
      sanitized[key] = "[REDACTED_PATTERN]";
      redactedKeys.push(key);
      continue;
    }
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const nested = redactSensitiveAttributes(val as Record<string, unknown>);
      sanitized[key] = nested.sanitized;
      for (const nk of nested.redactedKeys) redactedKeys.push(`${key}.${nk}`);
      continue;
    }
    sanitized[key] = val;
  }

  return { sanitized, redactedKeys };
}

export class ExecutionTraceStore {
  private readonly traces: ExecutionTraceRecord[] = [];
  private readonly maxTraces: number;

  constructor(options?: { maxTraces?: number }) {
    this.maxTraces = Math.max(5, options?.maxTraces ?? 100);
  }

  async recordTrace(input: {
    traceId?: string;
    correlationId: string;
    workflowId: string;
    workflowName: string;
    workflowVersion: string;
    startedAt?: string;
    finishedAt?: string;
    status: TraceSpanStatus;
    spans: Array<{
      spanId: string;
      parentSpanId: string | null;
      spanKind: TraceSpanKind;
      name: string;
      effect?: TraceEffectKind;
      startedAt?: string;
      durationMs: number;
      status: TraceSpanStatus;
      attributes?: Record<string, unknown>;
      tokenUsage?: TraceTokenUsage;
    }>;
  }): Promise<ExecutionTraceRecord> {
    const traceId = input.traceId ?? `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const startedAt = input.startedAt ?? nowIso;
    const finishedAt = input.finishedAt ?? nowIso;

    const spans: TraceSpan[] = [];
    let totalDurationMs = 0;

    for (const raw of input.spans) {
      const { sanitized, redactedKeys } = redactSensitiveAttributes(raw.attributes ?? {});
      const spanBase = {
        schemaVersion: TRACE_SPAN_SCHEMA_VERSION,
        traceId,
        spanId: raw.spanId,
        parentSpanId: raw.parentSpanId,
        correlationId: input.correlationId,
        workflowId: input.workflowId,
        workflowVersion: input.workflowVersion,
        spanKind: raw.spanKind,
        name: raw.name,
        effect: raw.effect ?? "read",
        startedAt: raw.startedAt ?? startedAt,
        durationMs: Math.max(0, Number(raw.durationMs.toFixed(3))),
        status: raw.status,
        attributes: sanitized,
        redactedKeys,
        ...(raw.tokenUsage ? { tokenUsage: raw.tokenUsage } : {}),
      };
      const receiptHash = await sha256Hex(canonicalizeJson(spanBase));
      spans.push({ ...spanBase, receiptHash });
      if (raw.parentSpanId === null) {
        totalDurationMs = Math.max(totalDurationMs, spanBase.durationMs);
      }
    }

    if (totalDurationMs === 0) {
      totalDurationMs = Number(
        spans.reduce((acc, s) => acc + s.durationMs, 0).toFixed(3)
      );
    }

    const receiptDigestSha256 = await sha256Hex(
      canonicalizeJson({
        traceId,
        correlationId: input.correlationId,
        workflowId: input.workflowId,
        workflowVersion: input.workflowVersion,
        spanHashes: spans.map((s) => s.receiptHash),
      })
    );

    const record: ExecutionTraceRecord = {
      traceId,
      correlationId: input.correlationId,
      workflowId: input.workflowId,
      workflowName: input.workflowName,
      workflowVersion: input.workflowVersion,
      startedAt,
      finishedAt,
      totalDurationMs,
      status: input.status,
      spans,
      receiptDigestSha256,
    };

    this.traces.unshift(record);
    if (this.traces.length > this.maxTraces) {
      this.traces.length = this.maxTraces;
    }
    return structuredClone(record);
  }

  getTrace(traceId: string): ExecutionTraceRecord | undefined {
    const found = this.traces.find((t) => t.traceId === traceId);
    return found ? structuredClone(found) : undefined;
  }

  listTraces(): ExecutionTraceRecord[] {
    return this.traces.map((t) => structuredClone(t));
  }

  /**
   * Safe Dry-Run Replay: replays read spans deterministically while strictly
   * intercepting all write/irreversible spans so external actions are never duplicated.
   */
  replayTraceSafely(traceId: string): SafeReplayResult {
    const trace = this.traces.find((t) => t.traceId === traceId);
    if (!trace) {
      throw new Error(`Trace "${traceId}" not found for safe replay.`);
    }
    let replayedReadSpans = 0;
    let interceptedSideEffects = 0;
    const steps: TraceReplayStepResult[] = trace.spans.map((span) => {
      if (span.status === "blocked") {
        return {
          spanId: span.spanId,
          name: span.name,
          spanKind: span.spanKind,
          effect: span.effect,
          originalStatus: span.status,
          replayOutcome: "SKIPPED_BLOCKED",
          externalSideEffectExecuted: false,
          note: "Blocked security/policy span preserved as blocked during replay.",
        };
      }
      if (span.effect === "write" || span.effect === "irreversible") {
        interceptedSideEffects++;
        return {
          spanId: span.spanId,
          name: span.name,
          spanKind: span.spanKind,
          effect: span.effect,
          originalStatus: span.status,
          replayOutcome: "DRY_RUN_INTERCEPTED",
          externalSideEffectExecuted: false,
          note: `Intercepted ${span.effect} operation in sandbox-dry-run mode; served recorded fixture without external mutation.`,
        };
      }
      replayedReadSpans++;
      return {
        spanId: span.spanId,
        name: span.name,
        spanKind: span.spanKind,
        effect: span.effect,
        originalStatus: span.status,
        replayOutcome: "REPLAYED_READ",
        externalSideEffectExecuted: false,
        note: "Deterministic read-only span replayed safely.",
      };
    });

    return {
      traceId: trace.traceId,
      replayedAt: new Date().toISOString(),
      replayMode: "sandbox-dry-run",
      totalSpans: trace.spans.length,
      replayedReadSpans,
      interceptedSideEffects,
      externalMutationsPerformed: 0,
      steps,
    };
  }

  compareTraces(baselineTraceId: string, candidateTraceId: string): TraceComparisonDiff {
    const base = this.traces.find((t) => t.traceId === baselineTraceId);
    const cand = this.traces.find((t) => t.traceId === candidateTraceId);
    if (!base || !cand) {
      throw new Error("Both baseline and candidate traces must exist for comparison.");
    }
    const baseNames = new Set(base.spans.map((s) => s.name));
    const candNames = new Set(cand.spans.map((s) => s.name));
    const baseBlocked = new Set(base.spans.filter((s) => s.status === "blocked").map((s) => s.name));

    return {
      baselineTraceId: base.traceId,
      candidateTraceId: cand.traceId,
      durationDeltaMs: Number((cand.totalDurationMs - base.totalDurationMs).toFixed(3)),
      spanCountDelta: cand.spans.length - base.spans.length,
      statusChanged: base.status !== cand.status,
      baselineStatus: base.status,
      candidateStatus: cand.status,
      addedSpanNames: Array.from(candNames).filter((n) => !baseNames.has(n)),
      removedSpanNames: Array.from(baseNames).filter((n) => !candNames.has(n)),
      newlyBlockedSpans: cand.spans
        .filter((s) => s.status === "blocked" && !baseBlocked.has(s.name))
        .map((s) => s.name),
    };
  }
}

export interface SpecializedAgentDescriptor {
  id: string;
  role: string;
  mode: "deterministic" | "hybrid" | "planned";
  implementationStatus: "implemented" | "interface-only-planned";
  packageRef: string;
  description: string;
}

/**
 * Explicit catalog of all 16 Specialized Agent interfaces implemented across
 * AgenticVaradhi's modular workspace packages.
 */
export const SPECIALIZED_AGENT_CATALOG: SpecializedAgentDescriptor[] = [
  { id: "policy-agent", role: "Policy Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/business-policy", description: "Evaluates 19-dimension versioned business policies with deny precedence." },
  { id: "risk-intelligence-agent", role: "Risk Intelligence Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/risk-intelligence", description: "Computes explainable rule-based contextual risk scores and TTL bounds." },
  { id: "consent-agent", role: "Consent Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/consent", description: "Manages parameter-bound single/multi-party approvals and SoD checks." },
  { id: "delegation-agent", role: "Delegation Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/delegation", description: "Constructs and cryptographically verifies attenuated parent-child chains." },
  { id: "lease-authority-agent", role: "Lease Authority Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/lease-authority", description: "Mints adaptive ECDSA P-256 capability leases bounded by policy and risk." },
  { id: "notification-agent", role: "Notification Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/notifications", description: "Emits deduplicated, correlated risk and incident alerts (21 categories)." },
  { id: "monitoring-agent", role: "Monitoring Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/automation", description: "Monitors real security events across 20 containment rules with loop & cooldown guards." },
  { id: "security-incident-agent", role: "Security Incident Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/authority-service", description: "Enforces atomic replay protection, quarantine, and emergency suspension." },
  { id: "budget-control-agent", role: "Budget Control Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/budget-engine", description: "Enforces integer-minor-unit shared business budgets with atomic reserve/commit/release." },
  { id: "revocation-agent", role: "Revocation Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/authority-service", description: "Enforces authoritative cascading delegation revocation and freshness checks." },
  { id: "supervisor-agent", role: "AI Supervisor Agent", mode: "hybrid", implementationStatus: "implemented", packageRef: "@agenticvaradhi/supervisor", description: "Model-assisted BYOK multi-agent planning supervisor with validated DAG execution and deterministic fallback." },
  { id: "recovery-agent", role: "Recovery Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/recovery", description: "Authorization-aware ACLR recovery coordinator with idempotent retry, reassignment, and fresh-consent enforcement." },
  { id: "integration-agent", role: "Integration Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/ecosystem", description: "Manages Universal Integration Gateway adapters, SSRF guards, and circuit-broken endpoint routing." },
  { id: "compatibility-agent", role: "Compatibility Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/ecosystem", description: "Executes local Agent Compatibility Lab qualification checks and emits versioned reports." },
  { id: "trust-evidence-agent", role: "Trust Evidence Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/ecosystem", description: "Issues, verifies, rotates, and revokes ECDSA P-256 Agent Trust Passports." },
  { id: "cross-org-agent", role: "Cross-Organization Collaboration Agent", mode: "deterministic", implementationStatus: "implemented", packageRef: "@agenticvaradhi/ecosystem", description: "Enforces cross-organization trust agreements, tenant isolation, and data-sharing boundaries." },
];
