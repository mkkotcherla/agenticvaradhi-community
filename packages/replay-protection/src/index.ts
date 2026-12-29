/**
 * Replay protection integration interfaces (Full authoritative implementation scheduled for OAW-04).
 *
 * Security boundary:
 * - Browser-local storage (IndexedDB/memory) enforces single-browser-profile replay resistance only;
 *   it MUST NOT be claimed as global cross-client replay prevention.
 * - Global replay prevention requires an authoritative nonce consumption store (Option C hybrid mode).
 */
export type ReplayEnforcementScope = "browser-local-profile" | "authoritative-verifier";

export interface ReplayCheckResult {
  accepted: boolean;
  scope: ReplayEnforcementScope;
  reason: string;
  consumedAt?: string;
}

export interface AuthoritativeNonceStore {
  readonly scope: ReplayEnforcementScope;
  consumeNonce(params: {
    leaseId: string;
    nonce: string;
    expiresAt: string;
    maxInvocations: number;
  }): Promise<ReplayCheckResult>;
  isNonceConsumed(nonce: string): Promise<boolean>;
}

export interface DistributedConsistencyPolicy {
  mode: "best-effort-local" | "fail-closed-authoritative";
  maxStalenessMs: number;
}

export const REPLAY_PROTECTION_STATUS = "interface-only-pending-oaw-04" as const;
