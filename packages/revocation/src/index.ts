import type { CapabilityLease } from "@agenticvaradhi/capability-contracts";

/**
 * Revocation, delegation-hook, consent-withdrawal & audit-event integration interfaces.
 * Full delegation belongs to OAW-03; authoritative revocation propagation belongs to OAW-04.
 */
export type RevocationSyncMode = "local-bridge-sync" | "authoritative-endpoint";

export interface RevocationReceipt {
  leaseId: string;
  revokedAt: string;
  reason: string;
  syncMode: RevocationSyncMode;
  receiptDigestSha256: string;
}

export interface RevocationRegistryAdapter {
  readonly mode: RevocationSyncMode;
  revoke(leaseId: string, reason: string): Promise<RevocationReceipt>;
  isRevoked(leaseId: string): Promise<{ revoked: boolean; receipt?: RevocationReceipt }>;
}

export interface RevocationPropagator {
  broadcastRevocation(receipt: RevocationReceipt, targetOrigins: string[]): Promise<void>;
}

export interface DelegationAttenuator {
  delegate(parentLease: CapabilityLease, narrowedOperations: string[], ttlSeconds: number): Promise<CapabilityLease>;
}

export interface ConsentWithdrawalHook {
  withdrawConsent(origin: string, reason: string): Promise<{ withdrawnAt: string; origin: string }>;
}

export interface SecurityAuditEvent {
  eventId: string;
  correlationId: string;
  timestamp: string;
  origin: string;
  category: "identity" | "lease-issue" | "lease-verify" | "capability-exec" | "authz-deny" | "revocation";
  outcome: "ALLOW" | "DENY" | "INFO";
  detail: string;
  prevHashSha256: string | null;
}

export const REVOCATION_STATUS = "interface-only-pending-oaw-04" as const;
