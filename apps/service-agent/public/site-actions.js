// Origin B (AgenticVaradhi Trust Verification Service) grounded site actions.
const consumedNonces = new Set();

export function getServiceCapabilities() {
  return {
    ok: true,
    service: "AgenticVaradhi Trust Verification Service",
    origin: typeof window !== "undefined" ? window.location.origin : "node",
    specVersion: "MVP Profile 0.3",
    bridgeCallerOrigins: [
      "https://agenticvaradhi.vercel.app",
      "https://agenticvaradhi-partner.vercel.app",
    ],
    capabilities: [
      {
        id: "attestlease:resource:records",
        operations: ["read_record", "verify_lease_envelope"],
        replayScope: "browser-local-profile",
      },
    ],
  };
}

export function verifyLeaseEnvelope({ leaseId, nonce, expiresAt }) {
  if (!leaseId || !nonce || !expiresAt) {
    return { ok: false, verdict: "REJECT", reason: "Missing required fields: leaseId, nonce, expiresAt." };
  }
  const expMs = Date.parse(expiresAt);
  if (Number.isNaN(expMs)) {
    return { ok: false, verdict: "REJECT", reason: "Invalid ISO-8601 expiresAt timestamp." };
  }
  if (Date.now() > expMs) {
    return { ok: false, verdict: "REJECT", reason: "Lease expired." };
  }
  if (consumedNonces.has(nonce)) {
    return { ok: false, verdict: "REJECT", reason: "Replay detected: nonce already consumed in this browser profile." };
  }
  consumedNonces.add(nonce);
  return {
    ok: true,
    verdict: "ALLOW",
    leaseId,
    nonce,
    replayScope: "browser-local-profile",
    verifiedAt: new Date().toISOString(),
  };
}

export function registerActions(actions) {
  actions.register({
    name: "get_service_capabilities",
    description: "List the protected capabilities and cross-origin bridge policy of AgenticVaradhi Trust Verification Service (Origin B).",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => getServiceCapabilities(),
  });

  actions.register({
    name: "verify_lease_envelope",
    description: "Verify a capability lease's expiry and single-use replay nonce on Origin B.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["leaseId", "nonce", "expiresAt"],
      properties: {
        leaseId: { type: "string" },
        nonce: { type: "string" },
        expiresAt: { type: "string" },
      },
    },
    execute: (args) => verifyLeaseEnvelope(args),
  });
}
