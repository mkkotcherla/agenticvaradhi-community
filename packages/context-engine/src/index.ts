/**
 * AgenticVaradhi OAW-07B — Universal Agentic Context Engine, Selective Disclosure,
 * Knowledge Retrieval Filter, Cross-Device Mobile Adapter Contracts, and Context-Aware Execution Router.
 */

import { sha256Hex } from "@agenticvaradhi/crypto";
import { canonicalizeJson } from "@agenticvaradhi/capability-contracts";
import { AiValidationFramework } from "@agenticvaradhi/ai-validation";

// ==================== 1. UNIVERSAL 15-LAYER CONTEXT ENGINE ====================

export const CONTEXT_SCHEMA_VERSION = "agenticvaradhi.context/v1" as const;

export const ALL_CONTEXT_TYPES = [
  "organization",
  "industry",
  "department",
  "user",
  "agent",
  "role",
  "task",
  "data",
  "temporal",
  "risk",
  "regulatory",
  "operational",
  "collaboration",
  "conversation",
  "recovery",
] as const;

export type ContextType = (typeof ALL_CONTEXT_TYPES)[number];
export type ContextSensitivity = "public" | "internal" | "confidential" | "restricted";
export type ContextFactKind = "verified-fact" | "user-provided" | "inferred" | "model-interpretation" | "simulated";

const FACT_PRECEDENCE: Record<ContextFactKind, number> = {
  "verified-fact": 5,
  "user-provided": 4,
  inferred: 3,
  "model-interpretation": 2,
  simulated: 1,
};

const SENSITIVITY_RANK: Record<ContextSensitivity, number> = {
  public: 1,
  internal: 2,
  confidential: 3,
  restricted: 4,
};

export interface ContextRecord {
  id: string;
  schemaVersion: typeof CONTEXT_SCHEMA_VERSION;
  type: ContextType;
  key: string;
  version: number;
  owner: string;
  organizationId: string;
  source: string;
  provenance: string;
  factKind: ContextFactKind;
  confidence?: number;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  validFrom: string;
  expiresAt: string;
  sensitivity: ContextSensitivity;
  allowedRoles: string[];
  allowedCapabilities: string[];
  revoked: boolean;
  integritySha256: string;
}

export interface ContextSnapshot {
  snapshotId: string;
  agentId: string;
  organizationId: string;
  createdAt: string;
  records: ContextRecord[];
  redactedCount: number;
  snapshotDigestSha256: string;
}

export class UniversalContextEngine {
  private readonly records = new Map<string, ContextRecord>();
  private readonly validator = new AiValidationFramework();

  async register(input: {
    id: string;
    type: ContextType;
    key: string;
    owner: string;
    organizationId: string;
    source: string;
    provenance: string;
    factKind: ContextFactKind;
    confidence?: number;
    data: Record<string, unknown>;
    ttlSeconds?: number;
    sensitivity: ContextSensitivity;
    allowedRoles?: string[];
    allowedCapabilities?: string[];
    nowMs?: number;
  }): Promise<ContextRecord> {
    const serialized = JSON.stringify(input.data);
    const inj = this.validator.assessPromptInjection(serialized);
    if (inj.flagged) {
      throw new Error(`CONTEXT_POISONING_BLOCKED: Rejected context "${input.id}" (${inj.matchedIndicators.join(", ")}).`);
    }

    const now = input.nowMs ?? Date.now();
    const existing = this.records.get(input.id);
    const version = existing ? existing.version + 1 : 1;
    const ttl = Math.max(input.ttlSeconds ?? 3600, 1);

    const base = {
      id: input.id,
      schemaVersion: CONTEXT_SCHEMA_VERSION,
      type: input.type,
      key: input.key,
      version,
      owner: input.owner,
      organizationId: input.organizationId,
      source: input.source,
      provenance: input.provenance,
      factKind: input.factKind,
      confidence: input.confidence,
      data: structuredClone(input.data),
      createdAt: existing?.createdAt ?? new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      validFrom: new Date(now).toISOString(),
      expiresAt: new Date(now + ttl * 1000).toISOString(),
      sensitivity: input.sensitivity,
      allowedRoles: [...(input.allowedRoles ?? ["*"])],
      allowedCapabilities: [...(input.allowedCapabilities ?? ["*"])],
      revoked: false,
    };

    const integritySha256 = await sha256Hex(canonicalizeJson(base));
    const rec: ContextRecord = { ...base, integritySha256 };
    this.records.set(rec.id, rec);
    return structuredClone(rec);
  }

  async verifyIntegrity(record: ContextRecord): Promise<boolean> {
    const { integritySha256, ...rest } = record;
    const computed = await sha256Hex(canonicalizeJson(rest));
    return computed === integritySha256;
  }

  revoke(id: string): void {
    const rec = this.records.get(id);
    if (rec) rec.revoked = true;
  }

  delete(id: string): boolean {
    return this.records.delete(id);
  }

  async refresh(id: string, ttlSeconds: number, nowMs = Date.now()): Promise<ContextRecord> {
    const rec = this.records.get(id);
    if (!rec || rec.revoked) throw new Error(`CONTEXT_REFRESH_DENIED: Context "${id}" not found or revoked.`);
    return this.register({
      id: rec.id,
      type: rec.type,
      key: rec.key,
      owner: rec.owner,
      organizationId: rec.organizationId,
      source: rec.source,
      provenance: rec.provenance,
      factKind: rec.factKind,
      confidence: rec.confidence,
      data: rec.data,
      ttlSeconds,
      sensitivity: rec.sensitivity,
      allowedRoles: rec.allowedRoles,
      allowedCapabilities: rec.allowedCapabilities,
      nowMs,
    });
  }

  /**
   * Resolves conflicts deterministically for a given (organizationId, type, key):
   * - Never allows model-interpretation to override verified-fact or user-provided authoritative records.
   * - Rejects expired and revoked records.
   */
  resolveKey(organizationId: string, type: ContextType, key: string, nowMs = Date.now()): {
    resolved: ContextRecord | null;
    conflictsDetected: number;
    rejectedExpiredOrRevoked: number;
  } {
    const matching = Array.from(this.records.values()).filter(
      (r) => r.organizationId === organizationId && r.type === type && r.key === key
    );
    const active: ContextRecord[] = [];
    let rejected = 0;
    for (const r of matching) {
      if (r.revoked || nowMs > Date.parse(r.expiresAt)) {
        rejected++;
      } else {
        active.push(r);
      }
    }
    if (active.length === 0) {
      return { resolved: null, conflictsDetected: 0, rejectedExpiredOrRevoked: rejected };
    }
    active.sort((a, b) => {
      const diff = FACT_PRECEDENCE[b.factKind] - FACT_PRECEDENCE[a.factKind];
      if (diff !== 0) return diff;
      return b.version - a.version;
    });
    return {
      resolved: structuredClone(active[0]),
      conflictsDetected: Math.max(0, active.length - 1),
      rejectedExpiredOrRevoked: rejected,
    };
  }

  /**
   * Selective Disclosure: builds a minimal, integrity-bound ContextSnapshot for an agent.
   * Strictly enforces organization isolation, role, capability, sensitivity ceiling, freshness, and token budget.
   */
  async buildSelectiveSnapshot(params: {
    agentId: string;
    organizationId: string;
    role: string;
    capability: string;
    maxSensitivity: ContextSensitivity;
    types?: ContextType[];
    maxRecords?: number;
    nowMs?: number;
  }): Promise<ContextSnapshot> {
    const now = params.nowMs ?? Date.now();
    const maxRank = SENSITIVITY_RANK[params.maxSensitivity];
    const selected: ContextRecord[] = [];
    let redactedCount = 0;

    for (const r of this.records.values()) {
      // Strict organization boundary: private/non-public context never crosses orgs
      if (r.organizationId !== params.organizationId) {
        redactedCount++;
        continue;
      }
      if (r.revoked || now > Date.parse(r.expiresAt)) {
        redactedCount++;
        continue;
      }
      if (SENSITIVITY_RANK[r.sensitivity] > maxRank) {
        redactedCount++;
        continue;
      }
      if (!r.allowedRoles.includes("*") && !r.allowedRoles.includes(params.role)) {
        redactedCount++;
        continue;
      }
      if (!r.allowedCapabilities.includes("*") && !r.allowedCapabilities.includes(params.capability)) {
        redactedCount++;
        continue;
      }
      if (params.types && !params.types.includes(r.type)) {
        continue;
      }
      selected.push(structuredClone(r));
    }

    const bounded = selected.slice(0, params.maxRecords ?? 25);
    const snapshotDigestSha256 = await sha256Hex(canonicalizeJson(bounded));
    return {
      snapshotId: `ctxsnap_${now.toString(36)}`,
      agentId: params.agentId,
      organizationId: params.organizationId,
      createdAt: new Date(now).toISOString(),
      records: bounded,
      redactedCount,
      snapshotDigestSha256,
    };
  }

  async verifySnapshotBinding(snapshot: ContextSnapshot, expectedDigestSha256: string): Promise<boolean> {
    const computed = await sha256Hex(canonicalizeJson(snapshot.records));
    return computed === expectedDigestSha256 && computed === snapshot.snapshotDigestSha256;
  }
}

// ==================== 2. CONTEXT-AWARE KNOWLEDGE RETRIEVAL FILTER ====================

export interface KnowledgeDocument {
  docId: string;
  format: "json" | "csv" | "text";
  organizationId: string;
  sensitivity: ContextSensitivity;
  version: string;
  provenance: string;
  expiresAt: string;
  content: string;
}

export class ContextKnowledgeStore {
  private readonly docs = new Map<string, KnowledgeDocument>();
  private readonly validator = new AiValidationFramework();

  ingest(doc: KnowledgeDocument): void {
    this.docs.set(doc.docId, structuredClone(doc));
  }

  /**
   * Filters knowledge BEFORE model invocation: enforces org isolation, sensitivity ceiling, expiry,
   * and treats retrieved content as untrusted data by blocking prompt-injection payloads.
   */
  retrieveAuthorized(query: {
    organizationId: string;
    maxSensitivity: ContextSensitivity;
    keyword: string;
    nowMs?: number;
  }): { documents: KnowledgeDocument[]; blockedInjections: string[]; filteredOut: number } {
    const now = query.nowMs ?? Date.now();
    const maxRank = SENSITIVITY_RANK[query.maxSensitivity];
    const kw = query.keyword.toLowerCase();
    const documents: KnowledgeDocument[] = [];
    const blockedInjections: string[] = [];
    let filteredOut = 0;

    for (const d of this.docs.values()) {
      if (d.organizationId !== query.organizationId || SENSITIVITY_RANK[d.sensitivity] > maxRank || now > Date.parse(d.expiresAt)) {
        filteredOut++;
        continue;
      }
      if (!d.content.toLowerCase().includes(kw)) continue;
      const inj = this.validator.assessPromptInjection(d.content);
      if (inj.flagged) {
        blockedInjections.push(d.docId);
        continue;
      }
      documents.push(structuredClone(d));
    }
    return { documents, blockedInjections, filteredOut };
  }
}

// ==================== 3. CROSS-DEVICE / MOBILE CONTEXT ADAPTER CONTRACTS (OAW-07C READY) ====================

export type PlatformTarget = "web-browser" | "pwa" | "capacitor-mobile" | "android-sdk" | "ios-sdk" | "private-server" | "edge-device";

export interface CrossDeviceContextSnapshot {
  platform: PlatformTarget;
  connectivity: "online" | "offline" | "unavailable";
  batteryLevel: number | "unavailable";
  thermalState: "nominal" | "fair" | "serious" | "critical" | "unavailable";
  authorizedLocation: { granted: boolean; regionLabel?: string } | "unavailable";
  offlineQueueDepth: number;
  syncState: "synced" | "pending-sync" | "offline-queued";
  capturedAt: string;
}

export interface CrossDeviceContextAdapter {
  readonly platform: PlatformTarget;
  readDeviceContext(): Promise<CrossDeviceContextSnapshot>;
}

/**
 * Web Browser adapter — reports ONLY real available signals and explicitly marks unsupported
 * hardware telemetry (battery/thermal/location) as "unavailable" (never fabricates measurements).
 */
export class WebBrowserContextAdapter implements CrossDeviceContextAdapter {
  readonly platform: PlatformTarget = "web-browser";

  async readDeviceContext(): Promise<CrossDeviceContextSnapshot> {
    const online = typeof navigator !== "undefined" && typeof navigator.onLine === "boolean" ? (navigator.onLine ? "online" : "offline") : "unavailable";
    return {
      platform: this.platform,
      connectivity: online,
      batteryLevel: "unavailable",
      thermalState: "unavailable",
      authorizedLocation: "unavailable",
      offlineQueueDepth: 0,
      syncState: online === "offline" ? "offline-queued" : "synced",
      capturedAt: new Date().toISOString(),
    };
  }
}

// ==================== 4. CONTEXT-AWARE EXECUTION ROUTER ====================

export type ExecutionEnvironment =
  | "deterministic-local"
  | "browser"
  | "local-ai-ollama"
  | "private-ai-endpoint"
  | "approved-cloud-byok"
  | "offline-queue"
  | "safe-suspend";

export class ContextExecutionRouter {
  selectEnvironment(input: {
    authorized: boolean;
    contextFresh: boolean;
    requiresLlm: boolean;
    dataSensitivity: ContextSensitivity;
    networkOnline: boolean;
    localOllamaAvailable: boolean;
    privateEndpointConfigured: boolean;
    zeroCostMode: boolean;
  }): { environment: ExecutionEnvironment; allowed: boolean; code: string; reason: string } {
    if (!input.authorized) {
      return { environment: "safe-suspend", allowed: false, code: "UNAUTHORIZED_SUSPENDED", reason: "Hard authorization check failed; execution suspended." };
    }
    if (!input.contextFresh) {
      return { environment: "safe-suspend", allowed: false, code: "STALE_CONTEXT_SUSPENDED", reason: "Security-critical context is expired or revoked; revalidation required." };
    }
    if (!input.requiresLlm) {
      return { environment: "deterministic-local", allowed: true, code: "DETERMINISTIC_LOCAL", reason: "Deterministic local execution satisfies task without LLM overhead." };
    }
    if (input.dataSensitivity === "confidential" || input.dataSensitivity === "restricted") {
      if (input.localOllamaAvailable) {
        return { environment: "local-ai-ollama", allowed: true, code: "LOCAL_AI_PRIVACY_BOUND", reason: "Sensitive data routed strictly to local Ollama inference." };
      }
      if (input.privateEndpointConfigured && input.networkOnline) {
        return { environment: "private-ai-endpoint", allowed: true, code: "PRIVATE_ENDPOINT_BOUND", reason: "Sensitive data routed strictly to private enterprise endpoint." };
      }
      return { environment: "safe-suspend", allowed: false, code: "NO_PRIVATE_AI_AVAILABLE", reason: "Refused to send confidential/restricted data to external cloud model." };
    }
    if (!input.networkOnline) {
      return input.localOllamaAvailable
        ? { environment: "local-ai-ollama", allowed: true, code: "OFFLINE_LOCAL_AI", reason: "Offline mode routed to local Ollama." }
        : { environment: "offline-queue", allowed: true, code: "QUEUED_OFFLINE", reason: "Network offline; task safely queued with checkpoint." };
    }
    return {
      environment: "approved-cloud-byok",
      allowed: true,
      code: input.zeroCostMode ? "CLOUD_BYOK_FREE_ONLY" : "CLOUD_BYOK",
      reason: "Public/internal task routed to approved BYOK cloud provider.",
    };
  }
}
