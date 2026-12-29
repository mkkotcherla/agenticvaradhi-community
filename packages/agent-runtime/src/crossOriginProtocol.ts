import type { CapabilityDefinition, CapabilityLease } from "@agenticvaradhi/capability-contracts";
import type { AgentIdentityRecord } from "@agenticvaradhi/crypto";
import type { LeaseVerificationReport } from "@agenticvaradhi/policy-engine";

export const CROSS_ORIGIN_PROTOCOL_VERSION = "attestlease.xorigin/v1" as const;

export interface ExecutionTraceStep {
  timestamp: string;
  origin: string;
  stage: string;
  outcome: "OK" | "ALLOW" | "DENY" | "ERROR";
  detail: string;
}

export type CrossOriginRequest =
  | {
      protocol: typeof CROSS_ORIGIN_PROTOCOL_VERSION;
      type: "discover-capabilities";
      correlationId: string;
    }
  | {
      protocol: typeof CROSS_ORIGIN_PROTOCOL_VERSION;
      type: "register-trusted-issuer";
      correlationId: string;
      issuer: AgentIdentityRecord;
    }
  | {
      protocol: typeof CROSS_ORIGIN_PROTOCOL_VERSION;
      type: "invoke-protected-capability";
      correlationId: string;
      lease: CapabilityLease | null;
      capability: string;
      operation: string;
      resource: string;
      args?: Record<string, unknown>;
    };

export interface CrossOriginResponse {
  protocol: typeof CROSS_ORIGIN_PROTOCOL_VERSION;
  correlationId: string;
  responderOrigin: string;
  ok: boolean;
  decision: "ALLOW" | "DENY" | "INFO";
  errorCode: string | null;
  message: string;
  capabilities?: CapabilityDefinition[];
  result?: unknown;
  stateVersion?: number;
  verification?: LeaseVerificationReport;
  trace: ExecutionTraceStep[];
}

export function isValidCrossOriginRequest(data: unknown): data is CrossOriginRequest {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const obj = data as Record<string, unknown>;
  return (
    obj.protocol === CROSS_ORIGIN_PROTOCOL_VERSION &&
    typeof obj.correlationId === "string" &&
    obj.correlationId.length >= 6 &&
    typeof obj.type === "string"
  );
}

/**
 * Sends a single correlated cross-origin message to a target Window (iframe/popup)
 * using an exact targetOrigin (never "*") and strictly validates event.origin on reply.
 */
export function sendCrossOriginRequest(
  targetWindow: Window,
  targetOrigin: string,
  request: CrossOriginRequest,
  timeoutMs = 5000
): Promise<CrossOriginResponse> {
  if (!targetOrigin || targetOrigin === "*" || !targetOrigin.startsWith("http")) {
    return Promise.reject(new Error(`Refusing wildcard or invalid targetOrigin "${targetOrigin}".`));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      reject(new Error(`Cross-origin request ${request.correlationId} to ${targetOrigin} timed out.`));
    }, timeoutMs);

    function onMessage(event: MessageEvent) {
      if (event.origin !== targetOrigin) return;
      const data = event.data as Partial<CrossOriginResponse> | null;
      if (
        !data ||
        data.protocol !== CROSS_ORIGIN_PROTOCOL_VERSION ||
        data.correlationId !== request.correlationId
      ) {
        return;
      }
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(data as CrossOriginResponse);
    }

    window.addEventListener("message", onMessage);
    targetWindow.postMessage(request, targetOrigin);
  });
}
