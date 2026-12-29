import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  MOBILE_AGENT_TEMPLATES,
  MobilePermissionConsentManager,
  OfflineTaskQueueManager,
  collectMobileContext,
  runMobileFieldOperationsWorkflow,
} from "@agenticvaradhi/sdk";

describe("OAW-07C Mobile Context SDK, Consent Withdrawal, Offline Queue & 12-Step Field Ops", () => {
  it("distinguishes real vs simulated telemetry, never fabricates battery, and enforces explicit consent & withdrawal", async () => {
    const consent = new MobilePermissionConsentManager();

    // Before consent: location MUST be unavailable
    const deniedCtx = await collectMobileContext({
      consent,
      organizationId: "org-1",
      userRole: "field-engineer",
      taskId: "t-1",
      dataClassification: "internal",
    });
    expect(deniedCtx.telemetrySource).toBe("real-browser");
    expect(deniedCtx.batteryLevel).toBe("unavailable");
    expect(deniedCtx.permittedLocation).toBe("unavailable");

    // Grant & withdraw consent
    consent.grant("location-coarse");
    const grantedCtx = await collectMobileContext({
      consent,
      organizationId: "org-1",
      userRole: "field-engineer",
      taskId: "t-1",
      dataClassification: "internal",
    });
    expect(grantedCtx.permittedLocation).not.toBe("unavailable");

    consent.withdraw("location-coarse");
    const withdrawnCtx = await collectMobileContext({
      consent,
      organizationId: "org-1",
      userRole: "field-engineer",
      taskId: "t-1",
      dataClassification: "internal",
    });
    expect(withdrawnCtx.permittedLocation).toBe("unavailable");
  });

  it("enforces bounded offline queue, duplicate rejection, and refuses expired or revoked leases on reconnect", () => {
    const queue = new OfflineTaskQueueManager(2);
    const now = Date.now();

    const first = queue.enqueue(
      {
        checkpointId: "cp-1",
        idempotencyKey: "idem-1",
        workflowId: "wf-1",
        agentId: "mob-field-ops",
        operation: "submit",
        payload: { ok: true },
        leaseId: "lease-expiring",
        leaseExpiresAtMs: now + 30_000,
        contextExpiresAtMs: now + 30_000,
      },
      now
    );
    expect(first.accepted).toBe(true);

    // Duplicate idempotency key rejected
    const dup = queue.enqueue(
      {
        checkpointId: "cp-dup",
        idempotencyKey: "idem-1",
        workflowId: "wf-1",
        agentId: "mob-field-ops",
        operation: "submit",
        payload: { ok: true },
        leaseId: "lease-expiring",
        leaseExpiresAtMs: now + 30_000,
        contextExpiresAtMs: now + 30_000,
      },
      now
    );
    expect(dup.code).toBe("DUPLICATE_IDEMPOTENCY_KEY");

    // Second item with revoked lease
    queue.enqueue(
      {
        checkpointId: "cp-2",
        idempotencyKey: "idem-2",
        workflowId: "wf-2",
        agentId: "mob-field-ops",
        operation: "submit",
        payload: {},
        leaseId: "lease-revoked",
        leaseExpiresAtMs: now + 600_000,
        contextExpiresAtMs: now + 600_000,
      },
      now
    );

    // Third item exceeds maxQueueSize=2
    const overflow = queue.enqueue(
      {
        checkpointId: "cp-3",
        idempotencyKey: "idem-3",
        workflowId: "wf-3",
        agentId: "mob-field-ops",
        operation: "submit",
        payload: {},
        leaseId: "lease-ok",
        leaseExpiresAtMs: now + 600_000,
        contextExpiresAtMs: now + 600_000,
      },
      now
    );
    expect(overflow.code).toBe("QUEUE_CAPACITY_EXCEEDED");

    // Reconnect after cp-1 expired & cp-2 revoked -> ZERO auto-executions!
    const sync = queue.synchronizeOnReconnect({
      revokedLeaseIds: new Set(["lease-revoked"]),
      nowMs: now + 60_000,
    });
    expect(sync.synced.length).toBe(0);
    expect(sync.rejectedExpired.length).toBe(1);
    expect(sync.rejectedRevoked.length).toBe(1);
  });

  it("executes the 12-step Mobile Field Operations workflow and verifies PWA manifest & service worker", async () => {
    expect(MOBILE_AGENT_TEMPLATES.length).toBe(7);
    const res = await runMobileFieldOperationsWorkflow();
    expect(res.steps.length).toBe(12);
    expect(res.telemetryLabel).toBe("explicitly-simulated");
    expect(res.offlineCheckpointPreserved).toBe(true);
    expect(res.expiredLeaseRejectedOnReconnect).toBe(true);
    expect(res.freshLeaseRevalidated).toBe(true);
    expect(res.receiptDigestSha256).toMatch(/^[0-9a-f]{64}$/);

    const pubDir = path.resolve(import.meta.dirname, "../../apps/workbench/public");
    const manifest = JSON.parse(fs.readFileSync(path.join(pubDir, "manifest.webmanifest"), "utf8"));
    expect(manifest.short_name).toBe("AgenticVaradhi");
    expect(manifest.display).toBe("standalone");
    expect(fs.existsSync(path.join(pubDir, "sw.js"))).toBe(true);
  });
});
