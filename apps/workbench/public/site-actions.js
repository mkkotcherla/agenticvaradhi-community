// Grounded browser-side site actions for AgenticVaradhi Workbench (Origin A).
const revokedLeases = new Map();

export function registerActions(actions) {
  actions.register({
    name: "get_workbench_state",
    description: "Read the current AgenticVaradhi Workbench origin, spec version, configured peer origins, and revoked lease count.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => ({
      ok: true,
      app: "AgenticVaradhi Workbench",
      specVersion: "MVP Profile 0.3",
      origin: typeof window !== "undefined" ? window.location.origin : "node",
      allowedPeers: [
        "https://agenticvaradhi-service.vercel.app",
        "https://agenticvaradhi-partner.vercel.app",
      ],
      revokedCount: revokedLeases.size,
      revokedLeaseIds: Array.from(revokedLeases.keys()),
    }),
  });

  actions.register({
    name: "validate_lease_draft",
    description: "Validate a capability lease draft's capability name, operation list, and TTL seconds against AgenticVaradhi v1 policy bounds.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["capability", "operation", "ttlSeconds"],
      properties: {
        capability: { type: "string", description: "Capability identifier (e.g., attestlease:resource:records)." },
        operation: { type: "string", description: "Explicit operation name (wildcards forbidden)." },
        ttlSeconds: { type: "integer", minimum: 10, maximum: 3600, description: "Lease TTL in seconds." },
      },
    },
    execute: ({ capability, operation, ttlSeconds }) => {
      if (!capability || capability.length < 3) {
        return { ok: false, reason: "capability must be at least 3 characters." };
      }
      if (!operation || operation.includes("*")) {
        return { ok: false, reason: "Wildcard operations are forbidden by AgenticVaradhi policy." };
      }
      if (!Number.isInteger(ttlSeconds) || ttlSeconds < 10 || ttlSeconds > 3600) {
        return { ok: false, reason: "ttlSeconds must be an integer between 10 and 3600." };
      }
      return {
        ok: true,
        schemaVersion: "attestlease.capability-lease/v1",
        capability,
        allowedOperations: [operation],
        ttlSeconds,
        verdict: "POLICY_VALID",
      };
    },
  });

  actions.register({
    name: "revoke_lease_record",
    description: "Record an irreversible local revocation for a leaseId. The browser asks the user to confirm before execution.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["leaseId", "reason"],
      properties: {
        leaseId: { type: "string", description: "The leaseId to revoke." },
        reason: { type: "string", description: "Human-readable revocation reason." },
      },
    },
    execute: ({ leaseId, reason }) => {
      if (!leaseId || leaseId.trim().length < 4) {
        return { ok: false, reason: "leaseId must be at least 4 characters." };
      }
      const record = {
        leaseId,
        reason: reason || "User-initiated revocation",
        revokedAt: new Date().toISOString(),
        scope: "browser-local-profile",
      };
      revokedLeases.set(leaseId, record);
      return { ok: true, revoked: record };
    },
  });
}
