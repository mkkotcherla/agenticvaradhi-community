import type { TransactionalStorageAdapter } from "./storage";

export type RevocationTargetType =
  | "lease"
  | "parent-lease"
  | "agent"
  | "signing-key"
  | "capability"
  | "approval"
  | "agent-group"
  | "org-policy";

export type AuthoritativeAgentStatus =
  | "active"
  | "restricted"
  | "paused"
  | "quarantined"
  | "revoked"
  | "recovery_pending";

export interface NonceConsumeRequest {
  tenantId: string;
  nonce: string;
  idempotencyKey?: string;
  issuerId: string;
  audience: string;
  leaseId: string;
  operation: string;
  payloadDigest: string;
  maxUses?: number;
  expiresAtMs: number;
  nowMs?: number;
}

export interface NonceConsumeResult {
  accepted: boolean;
  code:
    | "CONSUMED"
    | "IDEMPOTENT_REPLAY_CACHED"
    | "NONCE_REPLAY_DETECTED"
    | "NONCE_PAYLOAD_MISMATCH"
    | "IDEMPOTENCY_PAYLOAD_MISMATCH"
    | "NONCE_EXPIRED";
  usesCount: number;
  maxUses: number;
  cachedResult?: unknown;
  reason: string;
}

export interface BudgetSnapshot {
  tenantId: string;
  budgetId: string;
  scopeType: string;
  parentBudgetId: string | null;
  currency: string;
  allocatedMinor: number;
  reservedMinor: number;
  committedMinor: number;
  availableMinor: number;
  maxTxMinor: number | null;
  version: number;
}

export interface ContinuousAuthzRequest {
  tenantId: string;
  leaseId: string;
  parentLeaseIds?: string[];
  agentId: string;
  agentGroupId?: string;
  signingKeyId: string;
  capability: string;
  operation: string;
  approvalId?: string;
  nonce: string;
  idempotencyKey?: string;
  issuerId: string;
  audience: string;
  payloadDigest: string;
  leaseExpiresAtMs: number;
  maxUses?: number;
  minRevocationVersion?: number;
  budgetId?: string;
  reservationId?: string;
  workflowId?: string;
  amountMinor?: number;
  nowMs?: number;
}

export interface ContinuousAuthzDecision {
  authorized: boolean;
  decision: "ALLOW" | "DENY";
  code: string;
  reason: string;
  revocationVersion: number;
  linearizationTimestampMs: number;
  cachedResult?: unknown;
  reservationId?: string;
}

export class AuthorityError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AuthorityError";
    this.code = code;
  }
}

/**
 * Authoritative Transactional Security Engine.
 * Enforces atomic replay protection, cascading revocation, integer-minor-unit shared budgets,
 * authoritative agent quarantine, emergency suspension, and continuous authorization.
 */
export class AuthoritativeSecurityEngine {
  constructor(private readonly store: TransactionalStorageAdapter) {}

  getRevocationVersion(tenantId: string): number {
    const row = this.store.queryOne<{ maxVer: number | null }>(
      "SELECT MAX(version) as maxVer FROM revocations WHERE tenant_id = ?",
      [tenantId]
    );
    return Number(row?.maxVer ?? 0);
  }

  // ==================== 1. ATOMIC REPLAY PROTECTION & IDEMPOTENCY ====================

  consumeNonceAndCheckIdempotency(req: NonceConsumeRequest): NonceConsumeResult {
    const nowMs = req.nowMs ?? Date.now();
    if (nowMs > req.expiresAtMs) {
      return {
        accepted: false,
        code: "NONCE_EXPIRED",
        usesCount: 0,
        maxUses: req.maxUses ?? 1,
        reason: "Nonce has expired.",
      };
    }

    return this.store.transaction(() => {
      // Check idempotency key first (distinguishes legitimate retry from malicious replay)
      if (req.idempotencyKey) {
        const idem = this.store.queryOne<{
          payload_digest: string;
          status: string;
          result_json: string | null;
        }>(
          "SELECT payload_digest, status, result_json FROM idempotency_records WHERE tenant_id = ? AND idempotency_key = ?",
          [req.tenantId, req.idempotencyKey]
        );
        if (idem) {
          if (idem.payload_digest !== req.payloadDigest) {
            return {
              accepted: false,
              code: "IDEMPOTENCY_PAYLOAD_MISMATCH",
              usesCount: 1,
              maxUses: req.maxUses ?? 1,
              reason: `Idempotency key "${req.idempotencyKey}" was already used with a different payload digest.`,
            };
          }
          return {
            accepted: true,
            code: "IDEMPOTENT_REPLAY_CACHED",
            usesCount: 1,
            maxUses: req.maxUses ?? 1,
            cachedResult: idem.result_json ? JSON.parse(idem.result_json) : undefined,
            reason: `Legitimate retry matched idempotency key "${req.idempotencyKey}"; returning cached execution result without duplicating state change.`,
          };
        }
      }

      const maxUses = Math.max(1, req.maxUses ?? 1);
      const existing = this.store.queryOne<{
        uses_count: number;
        max_uses: number;
        payload_digest: string;
        lease_id: string;
      }>(
        "SELECT uses_count, max_uses, payload_digest, lease_id FROM nonces WHERE tenant_id = ? AND nonce = ?",
        [req.tenantId, req.nonce]
      );

      if (existing) {
        if (existing.payload_digest !== req.payloadDigest && existing.max_uses === 1) {
          return {
            accepted: false,
            code: "NONCE_PAYLOAD_MISMATCH",
            usesCount: existing.uses_count,
            maxUses: existing.max_uses,
            reason: `Replay rejected: nonce "${req.nonce}" was already consumed with a different payload.`,
          };
        }
        if (existing.uses_count >= existing.max_uses) {
          return {
            accepted: false,
            code: "NONCE_REPLAY_DETECTED",
            usesCount: existing.uses_count,
            maxUses: existing.max_uses,
            reason: `Replay rejected: nonce "${req.nonce}" exhausted (${existing.uses_count}/${existing.max_uses}).`,
          };
        }
        const nextUses = existing.uses_count + 1;
        this.store.exec(
          "UPDATE nonces SET uses_count = ? WHERE tenant_id = ? AND nonce = ?",
          [nextUses, req.tenantId, req.nonce]
        );
        return {
          accepted: true,
          code: "CONSUMED",
          usesCount: nextUses,
          maxUses: existing.max_uses,
          reason: `Multi-use nonce consumed (${nextUses}/${existing.max_uses}).`,
        };
      }

      this.store.exec(
        `INSERT INTO nonces (tenant_id, nonce, issuer_id, audience, lease_id, operation, payload_digest, uses_count, max_uses, expires_at_ms, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [req.tenantId, req.nonce, req.issuerId, req.audience, req.leaseId, req.operation, req.payloadDigest, maxUses, req.expiresAtMs, nowMs]
      );

      if (req.idempotencyKey) {
        this.store.exec(
          `INSERT INTO idempotency_records (tenant_id, idempotency_key, lease_id, operation, payload_digest, status, result_json, created_at_ms, expires_at_ms)
           VALUES (?, ?, ?, ?, ?, 'pending', NULL, ?, ?)`,
          [req.tenantId, req.idempotencyKey, req.leaseId, req.operation, req.payloadDigest, nowMs, req.expiresAtMs]
        );
      }

      return {
        accepted: true,
        code: "CONSUMED",
        usesCount: 1,
        maxUses,
        reason: `Nonce "${req.nonce}" atomically consumed (1/${maxUses}).`,
      };
    });
  }

  recordIdempotentResult(tenantId: string, idempotencyKey: string, result: unknown): void {
    this.store.transaction(() => {
      this.store.exec(
        "UPDATE idempotency_records SET status = 'completed', result_json = ? WHERE tenant_id = ? AND idempotency_key = ?",
        [JSON.stringify(result), tenantId, idempotencyKey]
      );
    });
  }

  cleanupExpiredNonces(tenantId: string, nowMs = Date.now()): number {
    return this.store.transaction(() => {
      const before = this.store.queryOne<{ c: number }>(
        "SELECT COUNT(*) as c FROM nonces WHERE tenant_id = ? AND expires_at_ms < ?",
        [tenantId, nowMs]
      );
      this.store.exec("DELETE FROM nonces WHERE tenant_id = ? AND expires_at_ms < ?", [tenantId, nowMs]);
      this.store.exec("DELETE FROM idempotency_records WHERE tenant_id = ? AND expires_at_ms < ?", [tenantId, nowMs]);
      return Number(before?.c ?? 0);
    });
  }

  // ==================== 2. DISTRIBUTED REVOCATION & CASCADING INVALIDATION ====================

  registerDelegationLink(tenantId: string, parentLeaseId: string, childLeaseId: string): void {
    this.store.transaction(() => {
      this.store.exec(
        "INSERT OR IGNORE INTO delegation_links (tenant_id, parent_lease_id, child_lease_id) VALUES (?, ?, ?)",
        [tenantId, parentLeaseId, childLeaseId]
      );
    });
  }

  revokeTarget(input: {
    tenantId: string;
    targetType: RevocationTargetType;
    targetId: string;
    reason: string;
    actorId: string;
    nowMs?: number;
  }): { version: number; revokedIds: string[]; cascadedCount: number } {
    const nowMs = input.nowMs ?? Date.now();
    return this.store.transaction(() => {
      const nextVersion = this.getRevocationVersion(input.tenantId) + 1;
      const revokedIds: string[] = [input.targetId];

      this.store.exec(
        `INSERT OR REPLACE INTO revocations (tenant_id, target_type, target_id, reason, actor_id, revoked_at_ms, version)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [input.tenantId, input.targetType, input.targetId, input.reason, input.actorId, nowMs, nextVersion]
      );

      // Cascade to all descendant leases when revoking a lease or parent-lease
      let cascadedCount = 0;
      if (input.targetType === "lease" || input.targetType === "parent-lease") {
        const queue = [input.targetId];
        const visited = new Set<string>([input.targetId]);
        while (queue.length > 0) {
          const current = queue.shift()!;
          const children = this.store.queryAll<{ child_lease_id: string }>(
            "SELECT child_lease_id FROM delegation_links WHERE tenant_id = ? AND parent_lease_id = ?",
            [input.tenantId, current]
          );
          for (const row of children) {
            if (!visited.has(row.child_lease_id)) {
              visited.add(row.child_lease_id);
              queue.push(row.child_lease_id);
              revokedIds.push(row.child_lease_id);
              cascadedCount++;
              this.store.exec(
                `INSERT OR REPLACE INTO revocations (tenant_id, target_type, target_id, reason, actor_id, revoked_at_ms, version)
                 VALUES (?, 'lease', ?, ?, ?, ?, ?)`,
                [
                  input.tenantId,
                  row.child_lease_id,
                  `Cascaded from revoked parent ${input.targetId}: ${input.reason}`,
                  input.actorId,
                  nowMs,
                  nextVersion,
                ]
              );
            }
          }
        }
      }

      return { version: nextVersion, revokedIds, cascadedCount };
    });
  }

  isTargetRevoked(tenantId: string, targetType: RevocationTargetType, targetId: string): { revoked: boolean; reason?: string; version?: number } {
    const row = this.store.queryOne<{ reason: string; version: number }>(
      "SELECT reason, version FROM revocations WHERE tenant_id = ? AND target_type = ? AND target_id = ?",
      [tenantId, targetType, targetId]
    );
    if (!row) return { revoked: false };
    return { revoked: true, reason: row.reason, version: row.version };
  }

  listRevocations(tenantId: string): Array<{ targetType: string; targetId: string; reason: string; actorId: string; version: number; revokedAtMs: number }> {
    return this.store
      .queryAll<{ target_type: string; target_id: string; reason: string; actor_id: string; version: number; revoked_at_ms: number }>(
        "SELECT target_type, target_id, reason, actor_id, version, revoked_at_ms FROM revocations WHERE tenant_id = ? ORDER BY seq DESC",
        [tenantId]
      )
      .map((r) => ({
        targetType: r.target_type,
        targetId: r.target_id,
        reason: r.reason,
        actorId: r.actor_id,
        version: r.version,
        revokedAtMs: r.revoked_at_ms,
      }));
  }

  // ==================== 3. SHARED BUSINESS BUDGET ENGINE (INTEGER MINOR UNITS) ====================

  createBudget(input: {
    tenantId: string;
    budgetId: string;
    scopeType: "organization" | "department" | "workflow" | "agent";
    parentBudgetId?: string;
    currency?: string;
    allocatedMinor: number;
    maxTxMinor?: number;
    expiresAtMs?: number;
  }): BudgetSnapshot {
    if (!Number.isInteger(input.allocatedMinor) || input.allocatedMinor < 0) {
      throw new AuthorityError("INVALID_BUDGET_AMOUNT", "allocatedMinor must be a non-negative integer in minor currency units.");
    }
    return this.store.transaction(() => {
      if (input.parentBudgetId) {
        const parent = this.store.queryOne<{ allocated_minor: number }>(
          "SELECT allocated_minor FROM budgets WHERE tenant_id = ? AND budget_id = ?",
          [input.tenantId, input.parentBudgetId]
        );
        if (!parent) {
          throw new AuthorityError("PARENT_BUDGET_NOT_FOUND", `Parent budget "${input.parentBudgetId}" not found in tenant "${input.tenantId}".`);
        }
        if (input.allocatedMinor > parent.allocated_minor) {
          throw new AuthorityError(
            "BUDGET_DELEGATION_ESCALATION",
            `Child budget (${input.allocatedMinor}) cannot exceed parent budget (${parent.allocated_minor}).`
          );
        }
      }

      this.store.exec(
        `INSERT INTO budgets (tenant_id, budget_id, scope_type, parent_budget_id, currency, allocated_minor, reserved_minor, committed_minor, max_tx_minor, expires_at_ms, version)
         VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 1)`,
        [
          input.tenantId,
          input.budgetId,
          input.scopeType,
          input.parentBudgetId ?? null,
          input.currency ?? "INR",
          input.allocatedMinor,
          input.maxTxMinor ?? null,
          input.expiresAtMs ?? null,
        ]
      );
      return this.getBudgetSnapshot(input.tenantId, input.budgetId)!;
    });
  }

  getBudgetSnapshot(tenantId: string, budgetId: string): BudgetSnapshot | null {
    const r = this.store.queryOne<{
      tenant_id: string;
      budget_id: string;
      scope_type: string;
      parent_budget_id: string | null;
      currency: string;
      allocated_minor: number;
      reserved_minor: number;
      committed_minor: number;
      max_tx_minor: number | null;
      version: number;
    }>("SELECT * FROM budgets WHERE tenant_id = ? AND budget_id = ?", [tenantId, budgetId]);
    if (!r) return null;
    return {
      tenantId: r.tenant_id,
      budgetId: r.budget_id,
      scopeType: r.scope_type,
      parentBudgetId: r.parent_budget_id,
      currency: r.currency,
      allocatedMinor: r.allocated_minor,
      reservedMinor: r.reserved_minor,
      committedMinor: r.committed_minor,
      availableMinor: r.allocated_minor - r.reserved_minor - r.committed_minor,
      maxTxMinor: r.max_tx_minor,
      version: r.version,
    };
  }

  reserveBudget(input: {
    tenantId: string;
    budgetId: string;
    reservationId: string;
    agentId: string;
    workflowId: string;
    amountMinor: number;
    ttlMs?: number;
    nowMs?: number;
  }): { ok: boolean; code: string; reason: string; snapshot?: BudgetSnapshot } {
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
      return { ok: false, code: "INVALID_AMOUNT", reason: "amountMinor must be a positive integer." };
    }
    const nowMs = input.nowMs ?? Date.now();
    return this.store.transaction(() => {
      const existingRes = this.store.queryOne<{ status: string }>(
        "SELECT status FROM budget_reservations WHERE tenant_id = ? AND reservation_id = ?",
        [input.tenantId, input.reservationId]
      );
      if (existingRes) {
        return { ok: false, code: "DUPLICATE_RESERVATION", reason: `Reservation "${input.reservationId}" already exists (${existingRes.status}).` };
      }

      const b = this.store.queryOne<{
        allocated_minor: number;
        reserved_minor: number;
        committed_minor: number;
        max_tx_minor: number | null;
        expires_at_ms: number | null;
      }>("SELECT allocated_minor, reserved_minor, committed_minor, max_tx_minor, expires_at_ms FROM budgets WHERE tenant_id = ? AND budget_id = ?", [
        input.tenantId,
        input.budgetId,
      ]);
      if (!b) {
        return { ok: false, code: "BUDGET_NOT_FOUND", reason: `Budget "${input.budgetId}" not found in tenant "${input.tenantId}".` };
      }
      if (b.expires_at_ms !== null && nowMs > b.expires_at_ms) {
        return { ok: false, code: "BUDGET_EXPIRED", reason: `Budget "${input.budgetId}" has expired.` };
      }
      if (b.max_tx_minor !== null && input.amountMinor > b.max_tx_minor) {
        return { ok: false, code: "TX_LIMIT_EXCEEDED", reason: `Amount ${input.amountMinor} exceeds per-transaction cap ${b.max_tx_minor}.` };
      }
      const available = b.allocated_minor - b.reserved_minor - b.committed_minor;
      if (input.amountMinor > available) {
        return {
          ok: false,
          code: "INSUFFICIENT_SHARED_BUDGET",
          reason: `Requested ${input.amountMinor} minor units exceeds available shared balance ${available}.`,
          snapshot: this.getBudgetSnapshot(input.tenantId, input.budgetId) ?? undefined,
        };
      }

      this.store.exec(
        "UPDATE budgets SET reserved_minor = reserved_minor + ?, version = version + 1 WHERE tenant_id = ? AND budget_id = ?",
        [input.amountMinor, input.tenantId, input.budgetId]
      );
      this.store.exec(
        `INSERT INTO budget_reservations (tenant_id, reservation_id, budget_id, agent_id, workflow_id, amount_minor, status, created_at_ms, expires_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, 'reserved', ?, ?)`,
        [input.tenantId, input.reservationId, input.budgetId, input.agentId, input.workflowId, input.amountMinor, nowMs, nowMs + (input.ttlMs ?? 300_000)]
      );

      return {
        ok: true,
        code: "RESERVED",
        reason: `Atomically reserved ${input.amountMinor} minor units on ${input.budgetId}.`,
        snapshot: this.getBudgetSnapshot(input.tenantId, input.budgetId) ?? undefined,
      };
    });
  }

  commitReservation(tenantId: string, reservationId: string): { ok: boolean; code: string; reason: string; snapshot?: BudgetSnapshot } {
    return this.store.transaction(() => {
      const r = this.store.queryOne<{ budget_id: string; amount_minor: number; status: string }>(
        "SELECT budget_id, amount_minor, status FROM budget_reservations WHERE tenant_id = ? AND reservation_id = ?",
        [tenantId, reservationId]
      );
      if (!r) return { ok: false, code: "RESERVATION_NOT_FOUND", reason: `Reservation "${reservationId}" not found.` };
      if (r.status === "committed") return { ok: false, code: "DUPLICATE_COMMITMENT", reason: `Reservation "${reservationId}" was already committed.` };
      if (r.status !== "reserved") return { ok: false, code: "RESERVATION_NOT_ACTIVE", reason: `Reservation "${reservationId}" is "${r.status}".` };

      this.store.exec(
        "UPDATE budgets SET reserved_minor = reserved_minor - ?, committed_minor = committed_minor + ?, version = version + 1 WHERE tenant_id = ? AND budget_id = ?",
        [r.amount_minor, r.amount_minor, tenantId, r.budget_id]
      );
      this.store.exec(
        "UPDATE budget_reservations SET status = 'committed' WHERE tenant_id = ? AND reservation_id = ?",
        [tenantId, reservationId]
      );
      return {
        ok: true,
        code: "COMMITTED",
        reason: `Atomically committed ${r.amount_minor} minor units on ${r.budget_id}.`,
        snapshot: this.getBudgetSnapshot(tenantId, r.budget_id) ?? undefined,
      };
    });
  }

  releaseReservation(tenantId: string, reservationId: string, expired = false): { ok: boolean; code: string; reason: string; snapshot?: BudgetSnapshot } {
    return this.store.transaction(() => {
      const r = this.store.queryOne<{ budget_id: string; amount_minor: number; status: string }>(
        "SELECT budget_id, amount_minor, status FROM budget_reservations WHERE tenant_id = ? AND reservation_id = ?",
        [tenantId, reservationId]
      );
      if (!r) return { ok: false, code: "RESERVATION_NOT_FOUND", reason: `Reservation "${reservationId}" not found.` };
      if (r.status !== "reserved") return { ok: false, code: "RESERVATION_NOT_ACTIVE", reason: `Reservation "${reservationId}" is already "${r.status}".` };

      this.store.exec(
        "UPDATE budgets SET reserved_minor = reserved_minor - ?, version = version + 1 WHERE tenant_id = ? AND budget_id = ?",
        [r.amount_minor, tenantId, r.budget_id]
      );
      this.store.exec(
        "UPDATE budget_reservations SET status = ? WHERE tenant_id = ? AND reservation_id = ?",
        [expired ? "expired" : "released", tenantId, reservationId]
      );
      return {
        ok: true,
        code: expired ? "EXPIRED_RELEASED" : "RELEASED",
        reason: `Released ${r.amount_minor} minor units back to ${r.budget_id}.`,
        snapshot: this.getBudgetSnapshot(tenantId, r.budget_id) ?? undefined,
      };
    });
  }

  releaseExpiredReservations(tenantId: string, nowMs = Date.now()): number {
    const expired = this.store.queryAll<{ reservation_id: string }>(
      "SELECT reservation_id FROM budget_reservations WHERE tenant_id = ? AND status = 'reserved' AND expires_at_ms < ?",
      [tenantId, nowMs]
    );
    let count = 0;
    for (const row of expired) {
      if (this.releaseReservation(tenantId, row.reservation_id, true).ok) count++;
    }
    return count;
  }

  // ==================== 4. AGENT QUARANTINE, EMERGENCY DENY & RESTORATION ====================

  setAgentLifecycle(input: {
    tenantId: string;
    agentId: string;
    groupId?: string;
    status: AuthoritativeAgentStatus;
    reason: string;
    actorId: string;
    incidentId?: string;
    nowMs?: number;
  }): { agentId: string; status: AuthoritativeAgentStatus; version: number } {
    const nowMs = input.nowMs ?? Date.now();
    return this.store.transaction(() => {
      const existing = this.store.queryOne<{ status: AuthoritativeAgentStatus; version: number }>(
        "SELECT status, version FROM agent_states WHERE tenant_id = ? AND agent_id = ?",
        [input.tenantId, input.agentId]
      );
      // Prohibit agent from lifting its own quarantine or revocation
      if (
        existing &&
        (existing.status === "quarantined" || existing.status === "revoked") &&
        input.status === "active" &&
        input.actorId === input.agentId
      ) {
        throw new AuthorityError("SELF_RESTORATION_FORBIDDEN", "A quarantined or revoked agent cannot restore itself.");
      }
      const nextVersion = (existing?.version ?? 0) + 1;
      this.store.exec(
        `INSERT OR REPLACE INTO agent_states (tenant_id, agent_id, group_id, status, reason, actor_id, incident_id, updated_at_ms, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [input.tenantId, input.agentId, input.groupId ?? null, input.status, input.reason, input.actorId, input.incidentId ?? null, nowMs, nextVersion]
      );
      return { agentId: input.agentId, status: input.status, version: nextVersion };
    });
  }

  getAgentLifecycle(tenantId: string, agentId: string): { status: AuthoritativeAgentStatus; reason: string; version: number } {
    const row = this.store.queryOne<{ status: AuthoritativeAgentStatus; reason: string; version: number }>(
      "SELECT status, reason, version FROM agent_states WHERE tenant_id = ? AND agent_id = ?",
      [tenantId, agentId]
    );
    return row ?? { status: "active", reason: "Default active state", version: 0 };
  }

  setEmergencyDenyMode(tenantId: string, enabled: boolean, actorId: string, nowMs = Date.now()): void {
    this.store.transaction(() => {
      this.store.exec(
        "INSERT OR REPLACE INTO system_flags (tenant_id, flag_key, flag_value, actor_id, updated_at_ms) VALUES (?, 'emergency_deny_mode', ?, ?, ?)",
        [tenantId, enabled ? "true" : "false", actorId, nowMs]
      );
    });
  }

  isEmergencyDenyMode(tenantId: string): boolean {
    const row = this.store.queryOne<{ flag_value: string }>(
      "SELECT flag_value FROM system_flags WHERE tenant_id = ? AND flag_key = 'emergency_deny_mode'",
      [tenantId]
    );
    return row?.flag_value === "true";
  }

  // ==================== 5. CONTINUOUS AUTHORIZATION (ATOMIC LINEARIZATION) ====================

  continuousAuthorize(req: ContinuousAuthzRequest): ContinuousAuthzDecision {
    const nowMs = req.nowMs ?? Date.now();
    return this.store.transaction(() => {
      const revVersion = this.getRevocationVersion(req.tenantId);

      // 1. Emergency deny mode
      if (this.isEmergencyDenyMode(req.tenantId)) {
        return { authorized: false, decision: "DENY", code: "EMERGENCY_DENY_ACTIVE", reason: "Organization emergency deny mode is active.", revocationVersion: revVersion, linearizationTimestampMs: nowMs };
      }

      // 2. Revocation freshness check
      if (req.minRevocationVersion !== undefined && revVersion < req.minRevocationVersion) {
        return { authorized: false, decision: "DENY", code: "STALE_REVOCATION_STATE", reason: `Authority revocation version ${revVersion} is behind required ${req.minRevocationVersion}.`, revocationVersion: revVersion, linearizationTimestampMs: nowMs };
      }

      // 3. Lease expiry
      if (nowMs > req.leaseExpiresAtMs) {
        return { authorized: false, decision: "DENY", code: "LEASE_EXPIRED", reason: "Lease expired before authoritative linearization point.", revocationVersion: revVersion, linearizationTimestampMs: nowMs };
      }

      // 4. Authoritative agent lifecycle state
      const agentState = this.getAgentLifecycle(req.tenantId, req.agentId);
      if (agentState.status !== "active") {
        return {
          authorized: false,
          decision: "DENY",
          code: `AGENT_${agentState.status.toUpperCase()}`,
          reason: `Agent "${req.agentId}" is "${agentState.status}": ${agentState.reason}`,
          revocationVersion: revVersion,
          linearizationTimestampMs: nowMs,
        };
      }

      // 5. Revocation checks across lease, parents, agent, group, key, capability, approval
      const targets: Array<[RevocationTargetType, string]> = [
        ["lease", req.leaseId],
        ["agent", req.agentId],
        ["signing-key", req.signingKeyId],
        ["capability", req.capability],
      ];
      if (req.agentGroupId) targets.push(["agent-group", req.agentGroupId]);
      if (req.approvalId) targets.push(["approval", req.approvalId]);
      for (const pid of req.parentLeaseIds ?? []) {
        targets.push(["lease", pid]);
        targets.push(["parent-lease", pid]);
      }

      for (const [tType, tId] of targets) {
        const rev = this.isTargetRevoked(req.tenantId, tType, tId);
        if (rev.revoked) {
          return {
            authorized: false,
            decision: "DENY",
            code: `REVOKED_${tType.toUpperCase().replace("-", "_")}`,
            reason: `Target ${tType}:${tId} was revoked (v${rev.version}): ${rev.reason}`,
            revocationVersion: revVersion,
            linearizationTimestampMs: nowMs,
          };
        }
      }

      // 6. Atomic nonce & idempotency consumption
      const nonceRes = this.consumeNonceAndCheckIdempotency({
        tenantId: req.tenantId,
        nonce: req.nonce,
        idempotencyKey: req.idempotencyKey,
        issuerId: req.issuerId,
        audience: req.audience,
        leaseId: req.leaseId,
        operation: req.operation,
        payloadDigest: req.payloadDigest,
        maxUses: req.maxUses,
        expiresAtMs: req.leaseExpiresAtMs,
        nowMs,
      });
      if (!nonceRes.accepted) {
        return {
          authorized: false,
          decision: "DENY",
          code: nonceRes.code,
          reason: nonceRes.reason,
          revocationVersion: revVersion,
          linearizationTimestampMs: nowMs,
        };
      }
      if (nonceRes.code === "IDEMPOTENT_REPLAY_CACHED") {
        return {
          authorized: true,
          decision: "ALLOW",
          code: "IDEMPOTENT_REPLAY_CACHED",
          reason: nonceRes.reason,
          revocationVersion: revVersion,
          linearizationTimestampMs: nowMs,
          cachedResult: nonceRes.cachedResult,
        };
      }

      // 7. Optional atomic shared budget reservation inside the same transaction
      if (req.budgetId && req.amountMinor !== undefined && req.reservationId) {
        const bRes = this.reserveBudget({
          tenantId: req.tenantId,
          budgetId: req.budgetId,
          reservationId: req.reservationId,
          agentId: req.agentId,
          workflowId: req.workflowId ?? "default",
          amountMinor: req.amountMinor,
          nowMs,
        });
        if (!bRes.ok) {
          // Throw inside transaction so nonce consumption is atomically rolled back on budget failure!
          throw new AuthorityError(bRes.code, bRes.reason);
        }
      }

      return {
        authorized: true,
        decision: "ALLOW",
        code: "AUTHORIZED",
        reason: "Continuous authoritative verification passed.",
        revocationVersion: revVersion,
        linearizationTimestampMs: nowMs,
        reservationId: req.reservationId,
      };
    });
  }
}
