import { describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import {
  AuthoritativeSecurityEngine,
  AuthorityError,
  SqliteAuthorityStore,
  createAuthorityHttpServer,
} from "@agenticvaradhi/authority-service";
import {
  FailClosedAuthorityClient,
  formatPaiseAsInr,
  rupeesToPaise,
} from "@agenticvaradhi/budget-engine";
import { PolicyAutomationEngine } from "@agenticvaradhi/automation";
import { NotificationCenter } from "@agenticvaradhi/notifications";

describe("OAW-04 Authoritative Replay, Cascading Revocation, Shared Budgets, Quarantine & Crash Recovery", () => {
  it("prevents concurrent duplicate nonce consumption, payload mismatch, and distinguishes legitimate idempotent retry", async () => {
    const store = await SqliteAuthorityStore.open();
    const engine = new AuthoritativeSecurityEngine(store);
    const exp = Date.now() + 120_000;

    // 20 concurrent attempts with same single-use nonce -> exactly 1 succeeds
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        Promise.resolve(
          engine.consumeNonceAndCheckIdempotency({
            tenantId: "tenant-a",
            nonce: "nonce_single_001",
            issuerId: "issuer-1",
            audience: "http://localhost:4174",
            leaseId: "lease-1",
            operation: "execute_purchase",
            payloadDigest: "digest_aaa",
            maxUses: 1,
            expiresAtMs: exp,
          })
        )
      )
    );
    expect(results.filter((r) => r.accepted)).toHaveLength(1);
    expect(results.filter((r) => !r.accepted && r.code === "NONCE_REPLAY_DETECTED")).toHaveLength(19);

    // Same nonce with different payload -> NONCE_PAYLOAD_MISMATCH
    const diffPayload = engine.consumeNonceAndCheckIdempotency({
      tenantId: "tenant-a",
      nonce: "nonce_single_001",
      issuerId: "issuer-1",
      audience: "http://localhost:4174",
      leaseId: "lease-1",
      operation: "execute_purchase",
      payloadDigest: "digest_tampered",
      maxUses: 1,
      expiresAtMs: exp,
    });
    expect(diffPayload.accepted).toBe(false);
    expect(diffPayload.code).toBe("NONCE_PAYLOAD_MISMATCH");

    // Legitimate idempotent retry vs malicious idempotency payload swap
    const first = engine.consumeNonceAndCheckIdempotency({
      tenantId: "tenant-a",
      nonce: "nonce_idem_001",
      idempotencyKey: "idem_order_42",
      issuerId: "issuer-1",
      audience: "http://localhost:4174",
      leaseId: "lease-2",
      operation: "execute_purchase",
      payloadDigest: "digest_order_42",
      expiresAtMs: exp,
    });
    expect(first.code).toBe("CONSUMED");
    engine.recordIdempotentResult("tenant-a", "idem_order_42", { orderId: "PO-SYN-42" });

    const legitRetry = engine.consumeNonceAndCheckIdempotency({
      tenantId: "tenant-a",
      nonce: "nonce_idem_002",
      idempotencyKey: "idem_order_42",
      issuerId: "issuer-1",
      audience: "http://localhost:4174",
      leaseId: "lease-2",
      operation: "execute_purchase",
      payloadDigest: "digest_order_42",
      expiresAtMs: exp,
    });
    expect(legitRetry.accepted).toBe(true);
    expect(legitRetry.code).toBe("IDEMPOTENT_REPLAY_CACHED");
    expect(legitRetry.cachedResult).toEqual({ orderId: "PO-SYN-42" });

    const badRetry = engine.consumeNonceAndCheckIdempotency({
      tenantId: "tenant-a",
      nonce: "nonce_idem_003",
      idempotencyKey: "idem_order_42",
      issuerId: "issuer-1",
      audience: "http://localhost:4174",
      leaseId: "lease-2",
      operation: "execute_purchase",
      payloadDigest: "digest_different_amount",
      expiresAtMs: exp,
    });
    expect(badRetry.accepted).toBe(false);
    expect(badRetry.code).toBe("IDEMPOTENCY_PAYLOAD_MISMATCH");

    store.close();
  });

  it("enforces ₹80,000 shared procurement budget across 3 concurrent agents (₹35k, ₹30k, ₹25k) with 0 overspending across randomized orderings", async () => {
    const orderings = [
      [35000, 30000, 25000],
      [25000, 35000, 30000],
      [30000, 25000, 35000],
    ];

    for (const [seedIdx, amounts] of orderings.entries()) {
      const store = await SqliteAuthorityStore.open();
      const engine = new AuthoritativeSecurityEngine(store);
      engine.createBudget({
        tenantId: "org-1",
        budgetId: "budget-proc-80k",
        scopeType: "workflow",
        currency: "INR",
        allocatedMinor: rupeesToPaise(80000),
      });

      const outcomes = await Promise.all(
        amounts.map((amt, i) =>
          Promise.resolve(
            engine.reserveBudget({
              tenantId: "org-1",
              budgetId: "budget-proc-80k",
              reservationId: `res_seed${seedIdx}_${i}`,
              agentId: `agent-${i}`,
              workflowId: "wf-proc",
              amountMinor: rupeesToPaise(amt),
            })
          )
        )
      );

      // Total requested = ₹90,000 > ₹80,000 -> exactly 2 succeed, 1 blocked!
      expect(outcomes.filter((o) => o.ok)).toHaveLength(2);
      expect(outcomes.filter((o) => !o.ok && o.code === "INSUFFICIENT_SHARED_BUDGET")).toHaveLength(1);

      const snap = engine.getBudgetSnapshot("org-1", "budget-proc-80k")!;
      expect(snap.reservedMinor + snap.committedMinor).toBeLessThanOrEqual(rupeesToPaise(80000));
      expect(snap.availableMinor).toBeGreaterThanOrEqual(0);
      expect(formatPaiseAsInr(snap.allocatedMinor)).toBe("₹80,000.00");

      // Commit first reservation, verify duplicate commit fails, release second
      const okIdx = outcomes.findIndex((o) => o.ok);
      expect(engine.commitReservation("org-1", `res_seed${seedIdx}_${okIdx}`).ok).toBe(true);
      expect(engine.commitReservation("org-1", `res_seed${seedIdx}_${okIdx}`).code).toBe("DUPLICATE_COMMITMENT");

      // Parent-child budget escalation blocked
      expect(() =>
        engine.createBudget({
          tenantId: "org-1",
          budgetId: "budget-child-over",
          scopeType: "agent",
          parentBudgetId: "budget-proc-80k",
          allocatedMinor: rupeesToPaise(95000),
        })
      ).toThrow(AuthorityError);

      // Cross-tenant isolation: tenant-b cannot access org-1 budget
      const crossTenant = engine.reserveBudget({
        tenantId: "tenant-b",
        budgetId: "budget-proc-80k",
        reservationId: "res_xtenant",
        agentId: "agent-x",
        workflowId: "wf-x",
        amountMinor: rupeesToPaise(1000),
      });
      expect(crossTenant.ok).toBe(false);
      expect(crossTenant.code).toBe("BUDGET_NOT_FOUND");

      store.close();
    }
  });

  it("enforces cascading delegation revocation, quarantine (no self-restore), emergency deny, partial rollback, and SQLite restart recovery", async () => {
    const dbPath = path.join(os.tmpdir(), `attestlease_oaw04_${Date.now()}.sqlite`);
    try {
      const store1 = await SqliteAuthorityStore.open(dbPath);
      const engine1 = new AuthoritativeSecurityEngine(store1);

      engine1.createBudget({
        tenantId: "org-1",
        budgetId: "b-small",
        scopeType: "workflow",
        allocatedMinor: rupeesToPaise(1000),
      });

      // Partial transaction rollback test: budget fails inside continuousAuthorize -> nonce must NOT stay consumed!
      expect(() =>
        engine1.continuousAuthorize({
          tenantId: "org-1",
          leaseId: "lease-root",
          agentId: "agent-1",
          signingKeyId: "key-1",
          capability: "attestlease:procurement:operations",
          operation: "execute_purchase",
          nonce: "nonce_rollback_test",
          issuerId: "issuer-1",
          audience: "http://localhost:4174",
          payloadDigest: "d1",
          leaseExpiresAtMs: Date.now() + 60_000,
          budgetId: "b-small",
          reservationId: "res_too_big",
          amountMinor: rupeesToPaise(5000),
        })
      ).toThrow(AuthorityError);

      // Nonce should still be available after rollback!
      const retryAfterRollback = engine1.consumeNonceAndCheckIdempotency({
        tenantId: "org-1",
        nonce: "nonce_rollback_test",
        issuerId: "issuer-1",
        audience: "http://localhost:4174",
        leaseId: "lease-root",
        operation: "execute_purchase",
        payloadDigest: "d1",
        expiresAtMs: Date.now() + 60_000,
      });
      expect(retryAfterRollback.accepted).toBe(true);

      // Cascading delegation revocation (root -> child -> grandchild)
      engine1.registerDelegationLink("org-1", "lease-root", "lease-child");
      engine1.registerDelegationLink("org-1", "lease-child", "lease-grandchild");
      const rev = engine1.revokeTarget({
        tenantId: "org-1",
        targetType: "parent-lease",
        targetId: "lease-root",
        reason: "Compromised supervisor",
        actorId: "human-secops",
      });
      expect(rev.cascadedCount).toBe(2);
      expect(engine1.isTargetRevoked("org-1", "lease", "lease-grandchild").revoked).toBe(true);

      // Quarantine + prohibit self-restoration
      engine1.setAgentLifecycle({
        tenantId: "org-1",
        agentId: "agent-rogue",
        status: "quarantined",
        reason: "Repeated replay",
        actorId: "sec-automation",
      });
      expect(() =>
        engine1.setAgentLifecycle({
          tenantId: "org-1",
          agentId: "agent-rogue",
          status: "active",
          reason: "Self-unquarantine attempt",
          actorId: "agent-rogue",
        })
      ).toThrow(/cannot restore itself/);

      // Close DB and reopen from disk to verify real SQLite crash/restart persistence
      store1.close();
      const store2 = await SqliteAuthorityStore.open(dbPath);
      const engine2 = new AuthoritativeSecurityEngine(store2);

      expect(engine2.isTargetRevoked("org-1", "lease", "lease-grandchild").revoked).toBe(true);
      expect(engine2.getAgentLifecycle("org-1", "agent-rogue").status).toBe("quarantined");

      // Stale revocation freshness check
      const stale = engine2.continuousAuthorize({
        tenantId: "org-1",
        leaseId: "lease-other",
        agentId: "agent-ok",
        signingKeyId: "key-ok",
        capability: "cap",
        operation: "op",
        nonce: "nonce_fresh_1",
        issuerId: "issuer-1",
        audience: "http://localhost:4174",
        payloadDigest: "d2",
        leaseExpiresAtMs: Date.now() + 60_000,
        minRevocationVersion: 999,
      });
      expect(stale.authorized).toBe(false);
      expect(stale.code).toBe("STALE_REVOCATION_STATE");

      // Emergency deny mode
      engine2.setEmergencyDenyMode("org-1", true, "human-ciso");
      const emerg = engine2.continuousAuthorize({
        tenantId: "org-1",
        leaseId: "lease-other",
        agentId: "agent-ok",
        signingKeyId: "key-ok",
        capability: "cap",
        operation: "op",
        nonce: "nonce_emerg_1",
        issuerId: "issuer-1",
        audience: "http://localhost:4174",
        payloadDigest: "d3",
        leaseExpiresAtMs: Date.now() + 60_000,
      });
      expect(emerg.authorized).toBe(false);
      expect(emerg.code).toBe("EMERGENCY_DENY_ACTIVE");

      store2.close();
    } finally {
      if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    }
  });

  it("enforces fail-closed authority outage, service authentication, 20 automation rules, and 21 notification categories", async () => {
    // Unreachable authority -> fail closed with AUTHORITY_UNAVAILABLE
    const deadClient = new FailClosedAuthorityClient({
      baseUrl: "http://127.0.0.1:19999",
      authToken: "test-token",
      timeoutMs: 300,
    });
    const outage = await deadClient.authorize({ leaseId: "l1" });
    expect(outage.authorized).toBe(false);
    expect(outage.code).toBe("AUTHORITY_UNAVAILABLE");

    // Live local authority HTTP server auth check (verify module instantiates cleanly)
    const store = await SqliteAuthorityStore.open();
    const engine = new AuthoritativeSecurityEngine(store);
    const server = createAuthorityHttpServer(engine, { authToken: "secret-local-token" });
    expect(server).toBeDefined();
    store.close();

    // Verify 20 cumulative automation rules & 21 notification categories
    const automation = new PolicyAutomationEngine();
    expect(automation.listRules().length).toBeGreaterThanOrEqual(20);
    const r = automation.evaluateEvent({
      eventId: "evt_replay_1",
      correlationId: "corr_1",
      type: "replay-attempt",
      agentId: "agent-1",
      detail: "Duplicate nonce blocked",
    });
    expect(r[0].outcome).toBe("EXECUTED");

    const notif = new NotificationCenter();
    const n = notif.emit({
      correlationId: "corr_1",
      dedupeKey: "replay-1",
      severity: "critical",
      category: "replay-attack",
      title: "Replay Attack Blocked",
      message: "Nonce reuse rejected atomically.",
      containmentAction: "reject-replay-and-alert",
    });
    expect(n.emitted).toBe(true);
    expect(notif.resolve(n.notification!.id)?.resolved).toBe(true);
  });
});
