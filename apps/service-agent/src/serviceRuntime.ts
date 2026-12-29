import {
  CapabilityRegistry,
  type CapabilityLease,
} from "@agenticvaradhi/capability-contracts";
import {
  TrustedIssuerRegistry,
  type AgentIdentityRecord,
} from "@agenticvaradhi/crypto";
import {
  LeaseVerificationEngine,
  type LeaseVerificationReport,
} from "@agenticvaradhi/policy-engine";
import { verifyDelegationChain } from "@agenticvaradhi/delegation";
import { resolveRuntimeOrigins, type ExecutionTraceStep } from "@agenticvaradhi/agent-runtime";

export interface ProtectedExecutionRequest {
  correlationId: string;
  callerOrigin: string;
  lease: CapabilityLease | unknown;
  /** Optional ordered delegation chain [root, ..., leaf] for delegated leases */
  delegationChain?: CapabilityLease[];
  agentLifecycleState?: "active" | "paused" | "restricted" | "quarantined";
  capability: string;
  operation: string;
  resource: string;
  args?: Record<string, unknown>;
  nowMs?: number;
}

export interface ProtectedExecutionResponse {
  ok: boolean;
  correlationId: string;
  decision: "ALLOW" | "DENY";
  errorCode: string | null;
  message: string;
  result?: unknown;
  stateVersion: number;
  verification?: LeaseVerificationReport;
  trace: ExecutionTraceStep[];
  enforcementScope: "browser-local-origin-b";
}

interface SyntheticState {
  version: number;
  records: Record<string, { id: string; title: string; classification: string }>;
  annotations: Record<string, Array<{ id: string; note: string; createdAt: string }>>;
  snapshots: Record<string, { label: string; createdAt: string }>;
  quotas: Record<string, { maxRequestsPerMinute: number; updatedAt: string }>;
}

/**
 * Independent protected capability runtime for Origin B (AgenticVaradhi Trust Verification Service).
 *
 * Security model:
 * - Independently verifies every incoming lease before executing any read or write.
 * - Never mutates protected state when verification fails.
 * - Enforcement is browser-local to Origin B; authoritative server-side enforcement
 *   is documented as an Option C production upgrade via the Authority Service.
 */
export class ProtectedServiceRuntime {
  readonly trustedIssuers = new TrustedIssuerRegistry();
  readonly capabilityRegistry = new CapabilityRegistry();
  readonly verifier: LeaseVerificationEngine;
  readonly allowedCallerOrigins: Set<string>;
  readonly serviceOrigin: string;
  private state: SyntheticState;

  constructor(options: { serviceOrigin?: string; allowedCallerOrigins?: string[] } = {}) {
    const resolved = resolveRuntimeOrigins();
    this.serviceOrigin = options.serviceOrigin ?? resolved.serviceAgentOrigin;
    this.allowedCallerOrigins = new Set(
      options.allowedCallerOrigins ?? resolved.allowedCallerOrigins
    );
    this.verifier = new LeaseVerificationEngine(this.trustedIssuers, this.capabilityRegistry);
    this.state = {
      version: 1,
      records: {
        "records/public/oaw-spec-summary": {
          id: "records/public/oaw-spec-summary",
          title: "OAW MVP Profile 0.3 Compliance Summary (Synthetic)",
          classification: "public",
        },
        "records/compliance/lease-audit-001": {
          id: "records/compliance/lease-audit-001",
          title: "Synthetic Lease Audit Record #001",
          classification: "compliance",
        },
      },
      annotations: {
        "records/compliance/lease-audit-001": [
          { id: "ann-001", note: "Initial synthetic baseline review.", createdAt: "2026-12-28T00:00:00.000Z" },
        ],
      },
      snapshots: {
        "snapshots/audit/baseline": { label: "Baseline Synthetic Snapshot", createdAt: "2026-12-28T00:00:00.000Z" },
      },
      quotas: {
        "policy/quotas/default": { maxRequestsPerMinute: 60, updatedAt: "2026-12-28T00:00:00.000Z" },
      },
    };
  }

  getStateVersion(): number {
    return this.state.version;
  }

  getStateSnapshot(): SyntheticState {
    return structuredClone(this.state);
  }

  async registerTrustedIssuer(identity: AgentIdentityRecord): Promise<void> {
    await this.trustedIssuers.registerTrustedIssuer(identity);
  }

  async executeProtectedCapability(req: ProtectedExecutionRequest): Promise<ProtectedExecutionResponse> {
    const trace: ExecutionTraceStep[] = [];
    const nowIso = new Date(req.nowMs ?? Date.now()).toISOString();

    trace.push({
      timestamp: nowIso,
      origin: this.serviceOrigin,
      stage: "receive-request",
      outcome: "OK",
      detail: `Received ${req.operation} on ${req.resource} from callerOrigin ${req.callerOrigin}.`,
    });

    // 1. Strict caller origin check (prevent cross-origin spoofing / confused deputy)
    if (!this.allowedCallerOrigins.has(req.callerOrigin)) {
      trace.push({
        timestamp: nowIso,
        origin: this.serviceOrigin,
        stage: "caller-origin-check",
        outcome: "DENY",
        detail: `Caller origin "${req.callerOrigin}" is not in allowedCallerOrigins.`,
      });
      return {
        ok: false,
        correlationId: req.correlationId,
        decision: "DENY",
        errorCode: "UNTRUSTED_CALLER_ORIGIN",
        message: `Caller origin "${req.callerOrigin}" is not permitted to invoke Origin B capabilities.`,
        stateVersion: this.state.version,
        trace,
        enforcementScope: "browser-local-origin-b",
      };
    }

    // 1b. Agent lifecycle check (paused / quarantined agents are denied before verification/execution)
    if (req.agentLifecycleState === "paused" || req.agentLifecycleState === "quarantined") {
      const code = req.agentLifecycleState === "paused" ? "AGENT_PAUSED" : "AGENT_QUARANTINED";
      trace.push({
        timestamp: nowIso,
        origin: this.serviceOrigin,
        stage: "agent-lifecycle-check",
        outcome: "DENY",
        detail: `Denied because caller agent lifecycle state is "${req.agentLifecycleState}".`,
      });
      return {
        ok: false,
        correlationId: req.correlationId,
        decision: "DENY",
        errorCode: code,
        message: `Agent is ${req.agentLifecycleState}; protected capability execution denied.`,
        stateVersion: this.state.version,
        trace,
        enforcementScope: "browser-local-origin-b",
      };
    }

    // 1c. If a delegation chain is supplied, verify the complete parent-child cryptographic chain
    if (req.delegationChain && req.delegationChain.length > 0) {
      const chainRes = await verifyDelegationChain({
        chain: req.delegationChain,
        trustedIssuers: this.trustedIssuers,
        capabilityRegistry: this.capabilityRegistry,
        nowMs: req.nowMs,
        requestedOperation: req.operation,
        requestedResource: req.resource,
      });
      trace.push({
        timestamp: nowIso,
        origin: this.serviceOrigin,
        stage: "delegation-chain-verification",
        outcome: chainRes.decision,
        detail: chainRes.summary,
      });
      if (!chainRes.valid) {
        return {
          ok: false,
          correlationId: req.correlationId,
          decision: "DENY",
          errorCode: chainRes.errorCode ?? "DELEGATION_CHAIN_INVALID",
          message: chainRes.summary,
          stateVersion: this.state.version,
          trace,
          enforcementScope: "browser-local-origin-b",
        };
      }
    }

    // 2. Independent cryptographic & policy lease verification (deny-by-default)
    const verification = await this.verifier.verify(req.lease, {
      expectedAudience: this.serviceOrigin,
      expectedOrigin: this.serviceOrigin,
      requestedCapability: req.capability,
      requestedOperation: req.operation,
      requestedResource: req.resource,
      nowMs: req.nowMs,
    });

    trace.push({
      timestamp: nowIso,
      origin: this.serviceOrigin,
      stage: "independent-lease-verification",
      outcome: verification.decision,
      detail: verification.summary,
    });

    if (!verification.authorized) {
      return {
        ok: false,
        correlationId: req.correlationId,
        decision: "DENY",
        errorCode: verification.errorCode ?? "AUTHORIZATION_DENIED",
        message: verification.summary,
        stateVersion: this.state.version,
        verification,
        trace,
        enforcementScope: "browser-local-origin-b",
      };
    }

    // 3. Execute real synthetic capability (only reached when verification.authorized === true)
    const result = this.dispatchOperation(req.capability, req.operation, req.resource, req.args ?? {});
    trace.push({
      timestamp: nowIso,
      origin: this.serviceOrigin,
      stage: "capability-execution",
      outcome: "ALLOW",
      detail: `Executed ${req.capability}::${req.operation} on ${req.resource} (stateVersion=${this.state.version}).`,
    });

    return {
      ok: true,
      correlationId: req.correlationId,
      decision: "ALLOW",
      errorCode: null,
      message: `Executed ${req.operation} on ${req.resource}.`,
      result,
      stateVersion: this.state.version,
      verification,
      trace,
      enforcementScope: "browser-local-origin-b",
    };
  }

  private dispatchOperation(
    capability: string,
    operation: string,
    resource: string,
    args: Record<string, unknown>
  ): unknown {
    if (capability === "attestlease:records:catalog") {
      if (operation === "list_records") {
        const prefix = resource.endsWith("*") ? resource.slice(0, -1) : resource;
        const records = Object.values(this.state.records).filter((r) => r.id.startsWith(prefix));
        return { records };
      }
      if (operation === "get_record") {
        return { record: this.state.records[resource] ?? null };
      }
    }

    if (capability === "attestlease:records:annotations") {
      if (operation === "read_annotations") {
        return { annotations: this.state.annotations[resource] ?? [] };
      }
      if (operation === "append_annotation") {
        const note = String(args.note ?? "Synthetic review note");
        const list = this.state.annotations[resource] ?? [];
        const entry = {
          id: `ann-${String(list.length + 1).padStart(3, "0")}`,
          note,
          createdAt: new Date().toISOString(),
        };
        this.state.annotations[resource] = [...list, entry];
        this.state.version++;
        return { annotationId: entry.id, totalAnnotations: this.state.annotations[resource].length };
      }
    }

    if (capability === "attestlease:audit:snapshots") {
      if (operation === "read_snapshot") {
        return { snapshot: this.state.snapshots[resource] ?? null };
      }
      if (operation === "create_snapshot") {
        const label = String(args.label ?? "Synthetic Snapshot");
        const snap = { label, createdAt: new Date().toISOString() };
        this.state.snapshots[resource] = snap;
        this.state.version++;
        return { resource, snapshot: snap };
      }
    }

    if (capability === "attestlease:vault:policy") {
      if (operation === "read_policy") {
        return { policy: this.state.quotas[resource] ?? null };
      }
      if (operation === "update_quota") {
        const maxRequestsPerMinute = Number(args.maxRequestsPerMinute ?? 30);
        const updated = { maxRequestsPerMinute, updatedAt: new Date().toISOString() };
        this.state.quotas[resource] = updated;
        this.state.version++;
        return { resource, policy: updated };
      }
    }

    if (capability === "attestlease:procurement:operations") {
      if (operation === "discover_suppliers") {
        return {
          synthetic: true,
          suppliers: [
            { id: "sup-alpha", name: "Alpha Industrial Components (Synthetic)", quoteInr: 36500 },
            { id: "sup-beta", name: "Beta Office Logistics (Synthetic)", quoteInr: 39200 },
          ],
        };
      }
      if (operation === "compare_quotations") {
        return {
          synthetic: true,
          recommendedVendor: "Alpha Industrial Components (Synthetic)",
          lowestQuoteInr: 36500,
          currency: "INR",
        };
      }
      if (operation === "prepare_purchase_request") {
        this.state.version++;
        return {
          synthetic: true,
          purchaseRequestId: `PR-SYN-${this.state.version}`,
          amountInr: Number(args.amountInr ?? 36500),
          vendor: String(args.vendor ?? "Alpha Industrial Components (Synthetic)"),
          status: "prepared-synthetic",
        };
      }
      if (operation === "execute_purchase") {
        this.state.version++;
        return {
          synthetic: true,
          orderId: `PO-SYN-${this.state.version}`,
          amountInr: Number(args.amountInr ?? 36500),
          approvalId: String(args.approvalId ?? "verified"),
          status: "executed-synthetic-no-real-payment",
        };
      }
    }

    return { executed: true, capability, operation, resource };
  }
}
