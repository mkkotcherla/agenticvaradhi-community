import { getServiceCapabilities, verifyLeaseEnvelope } from "../site-actions.js";

const ALLOWED_CALLERS = [
  "https://agenticvaradhi.vercel.app",
  "https://agenticvaradhi-partner.vercel.app",
];

export function registerActions(actions) {
  actions.register({
    name: "get_service_capabilities",
    description: "Cross-origin read of AgenticVaradhi Trust Verification Service capabilities.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ALLOWED_CALLERS,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => getServiceCapabilities(),
  });

  actions.register({
    name: "verify_lease_envelope",
    description: "Cross-origin verification of a capability lease expiry and replay nonce.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ALLOWED_CALLERS,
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
