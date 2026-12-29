import {
  computePublicKeyFingerprint,
  generateSigningKeyPair,
  importPublicKeyJwk,
} from "./index";

export type KeyLifecycleStatus = "active" | "retired" | "revoked";

export interface PublicKeyRecord {
  keyId: string;
  fingerprintSha256: string;
  algorithm: "ECDSA-P256-SHA256";
  publicJwk: JsonWebKey;
  status: KeyLifecycleStatus;
  createdAt: string;
  validFrom: string;
  validUntil: string;
  retiredAt?: string;
}

export interface AgentIdentityRecord {
  agentId: string;
  displayName: string;
  origin: string;
  /**
   * Explicitly records that browser-generated identities are self-signed local keys,
   * NOT independently verified CA/PKI real-world identities.
   */
  trustModel: "self-signed-browser-local";
  activeKeyId: string;
  keys: PublicKeyRecord[];
  createdAt: string;
}

export interface AgentIdentityHandle {
  record: AgentIdentityRecord;
  /** Non-extractable private CryptoKey handles kept strictly in memory */
  getActivePrivateKey(): CryptoKey;
  getPublicKey(keyId?: string): Promise<CryptoKey | null>;
}

export interface IssuerVerificationResult {
  trusted: boolean;
  code:
    | "TRUSTED"
    | "UNKNOWN_ISSUER"
    | "ORIGIN_MISMATCH"
    | "UNTRUSTED_KEY"
    | "KEY_RETIRED"
    | "KEY_REVOKED"
    | "KEY_NOT_YET_VALID"
    | "KEY_EXPIRED";
  message: string;
  publicKey?: CryptoKey;
  keyRecord?: PublicKeyRecord;
}

function assertValidOrigin(origin: string): void {
  const parsed = new URL(origin);
  if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || parsed.origin !== origin) {
    throw new Error(`Invalid origin "${origin}": must be an exact HTTP(S) origin without path.`);
  }
}

/**
 * In-memory cryptographic agent identity manager.
 * Private keys are non-extractable Web Crypto handles and are never serialized to localStorage or logs.
 */
export class AgentIdentityManager {
  private readonly identities = new Map<string, AgentIdentityRecord>();
  private readonly privateKeys = new Map<string, CryptoKey>(); // key: `${agentId}::${keyId}`

  async createIdentity(params: {
    agentId: string;
    displayName: string;
    origin: string;
    validityDays?: number;
  }): Promise<AgentIdentityRecord> {
    if (!params.agentId || !/^[a-zA-Z0-9.:_-]{4,128}$/.test(params.agentId)) {
      throw new Error("Invalid agentId format.");
    }
    assertValidOrigin(params.origin);
    if (this.identities.has(params.agentId)) {
      throw new Error(`Identity "${params.agentId}" already exists.`);
    }

    const validityDays = params.validityDays ?? 30;
    const now = Date.now();
    const { keyPair, keyId, fingerprintSha256, publicJwk } = await generateSigningKeyPair();

    const keyRec: PublicKeyRecord = {
      keyId,
      fingerprintSha256,
      algorithm: "ECDSA-P256-SHA256",
      publicJwk,
      status: "active",
      createdAt: new Date(now).toISOString(),
      validFrom: new Date(now).toISOString(),
      validUntil: new Date(now + validityDays * 86_400_000).toISOString(),
    };

    const identity: AgentIdentityRecord = {
      agentId: params.agentId,
      displayName: params.displayName,
      origin: params.origin,
      trustModel: "self-signed-browser-local",
      activeKeyId: keyId,
      keys: [keyRec],
      createdAt: new Date(now).toISOString(),
    };

    this.identities.set(params.agentId, identity);
    this.privateKeys.set(`${params.agentId}::${keyId}`, keyPair.privateKey);
    return structuredClone(identity);
  }

  getIdentity(agentId: string): AgentIdentityRecord | null {
    const rec = this.identities.get(agentId);
    return rec ? structuredClone(rec) : null;
  }

  listIdentities(): AgentIdentityRecord[] {
    return Array.from(this.identities.values()).map((r) => structuredClone(r));
  }

  getActivePrivateKey(agentId: string): CryptoKey {
    const rec = this.identities.get(agentId);
    if (!rec) {
      throw new Error(`Unknown identity "${agentId}".`);
    }
    const key = this.privateKeys.get(`${agentId}::${rec.activeKeyId}`);
    if (!key) {
      throw new Error(`Active private key "${rec.activeKeyId}" unavailable in memory.`);
    }
    return key;
  }

  async rotateKey(agentId: string, validityDays = 30): Promise<{
    identity: AgentIdentityRecord;
    previousKeyId: string;
    newKeyId: string;
  }> {
    const rec = this.identities.get(agentId);
    if (!rec) {
      throw new Error(`Unknown identity "${agentId}".`);
    }
    const previousKeyId = rec.activeKeyId;
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    for (const k of rec.keys) {
      if (k.keyId === previousKeyId && k.status === "active") {
        k.status = "retired";
        k.retiredAt = nowIso;
      }
    }

    const { keyPair, keyId, fingerprintSha256, publicJwk } = await generateSigningKeyPair();
    const newKey: PublicKeyRecord = {
      keyId,
      fingerprintSha256,
      algorithm: "ECDSA-P256-SHA256",
      publicJwk,
      status: "active",
      createdAt: nowIso,
      validFrom: nowIso,
      validUntil: new Date(now + validityDays * 86_400_000).toISOString(),
    };

    rec.keys.unshift(newKey);
    rec.activeKeyId = keyId;
    this.privateKeys.set(`${agentId}::${keyId}`, keyPair.privateKey);

    return { identity: structuredClone(rec), previousKeyId, newKeyId: keyId };
  }

  retireKey(agentId: string, keyId: string, revoke = false): AgentIdentityRecord {
    const rec = this.identities.get(agentId);
    if (!rec) {
      throw new Error(`Unknown identity "${agentId}".`);
    }
    const target = rec.keys.find((k) => k.keyId === keyId);
    if (!target) {
      throw new Error(`Key "${keyId}" not found for identity "${agentId}".`);
    }
    target.status = revoke ? "revoked" : "retired";
    target.retiredAt = new Date().toISOString();
    if (revoke) {
      this.privateKeys.delete(`${agentId}::${keyId}`);
    }
    return structuredClone(rec);
  }
}

/**
 * Verifier-side registry of explicitly trusted issuers and their public keys.
 * Deny-by-default: any issuer or key not explicitly registered is rejected.
 */
export class TrustedIssuerRegistry {
  private readonly issuers = new Map<string, AgentIdentityRecord>();

  async registerTrustedIssuer(identity: AgentIdentityRecord): Promise<void> {
    assertValidOrigin(identity.origin);
    for (const k of identity.keys) {
      // Validate JWK integrity & fingerprint match before trusting
      const { keyId, fingerprintSha256 } = await computePublicKeyFingerprint(k.publicJwk);
      if (keyId !== k.keyId || fingerprintSha256 !== k.fingerprintSha256) {
        throw new Error(`Public key fingerprint mismatch for keyId "${k.keyId}".`);
      }
      await importPublicKeyJwk(k.publicJwk);
    }
    this.issuers.set(identity.agentId, structuredClone(identity));
  }

  removeTrustedIssuer(agentId: string): boolean {
    return this.issuers.delete(agentId);
  }

  listTrustedIssuers(): AgentIdentityRecord[] {
    return Array.from(this.issuers.values()).map((r) => structuredClone(r));
  }

  async resolveAndVerifyIssuerKey(params: {
    issuerId: string;
    issuerOrigin: string;
    keyId: string;
    nowMs?: number;
    allowRetiredForVerification?: boolean;
  }): Promise<IssuerVerificationResult> {
    const issuer = this.issuers.get(params.issuerId);
    if (!issuer) {
      return {
        trusted: false,
        code: "UNKNOWN_ISSUER",
        message: `Issuer "${params.issuerId}" is not in the trusted issuer registry.`,
      };
    }
    if (issuer.origin !== params.issuerOrigin) {
      return {
        trusted: false,
        code: "ORIGIN_MISMATCH",
        message: `Issuer origin "${params.issuerOrigin}" does not match registered origin "${issuer.origin}".`,
      };
    }
    const keyRecord = issuer.keys.find((k) => k.keyId === params.keyId);
    if (!keyRecord) {
      return {
        trusted: false,
        code: "UNTRUSTED_KEY",
        message: `Key "${params.keyId}" is not registered for trusted issuer "${params.issuerId}".`,
      };
    }
    if (keyRecord.status === "revoked") {
      return {
        trusted: false,
        code: "KEY_REVOKED",
        message: `Signing key "${params.keyId}" has been revoked.`,
        keyRecord,
      };
    }
    if (keyRecord.status === "retired" && !params.allowRetiredForVerification) {
      return {
        trusted: false,
        code: "KEY_RETIRED",
        message: `Signing key "${params.keyId}" is retired and no longer accepted for active verification.`,
        keyRecord,
      };
    }
    const nowMs = params.nowMs ?? Date.now();
    if (nowMs < Date.parse(keyRecord.validFrom)) {
      return {
        trusted: false,
        code: "KEY_NOT_YET_VALID",
        message: `Signing key "${params.keyId}" is not valid until ${keyRecord.validFrom}.`,
        keyRecord,
      };
    }
    if (nowMs > Date.parse(keyRecord.validUntil)) {
      return {
        trusted: false,
        code: "KEY_EXPIRED",
        message: `Signing key "${params.keyId}" expired at ${keyRecord.validUntil}.`,
        keyRecord,
      };
    }

    const publicKey = await importPublicKeyJwk(keyRecord.publicJwk);
    return {
      trusted: true,
      code: "TRUSTED",
      message: `Trusted key "${params.keyId}" verified for issuer "${params.issuerId}".`,
      publicKey,
      keyRecord,
    };
  }
}
