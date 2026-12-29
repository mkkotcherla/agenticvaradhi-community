import {
  CAPABILITY_LEASE_SCHEMA_VERSION,
  canonicalizeLeasePayload,
  type CapabilityLease,
  type CapabilityLeasePayload,
} from "@agenticvaradhi/capability-contracts";
import {
  generateNonceHex,
  generateSigningKeyPair,
  signCanonicalPayload,
} from "@agenticvaradhi/crypto";

export async function createSignedTestLease(
  overrides: Partial<CapabilityLeasePayload> = {}
): Promise<{ lease: CapabilityLease; keyPair: CryptoKeyPair; publicJwk: JsonWebKey }> {
  const { keyPair, keyId, publicJwk } = await generateSigningKeyPair();
  const now = Date.now();
  const payload: CapabilityLeasePayload = {
    schemaVersion: CAPABILITY_LEASE_SCHEMA_VERSION,
    leaseId: `lease_${generateNonceHex(12).slice(0, 12)}`,
    issuer: {
      id: "urn:attestlease:agent:workbench-coordinator",
      origin: "http://127.0.0.1:4173",
      keyId,
    },
    subject: {
      id: "urn:attestlease:agent:service-verifier",
      origin: "http://localhost:4174",
    },
    audience: "http://localhost:4174",
    capability: "attestlease:resource:records",
    allowedOperations: ["read_record", "verify_lease"],
    resourceConstraints: {
      resources: ["records/public/*"],
      maxInvocations: 2,
    },
    issuedAt: new Date(now).toISOString(),
    notBefore: new Date(now).toISOString(),
    expiresAt: new Date(now + 120_000).toISOString(),
    nonce: generateNonceHex(16),
    parentLeaseId: null,
    delegationDepth: 0,
    revocationRef: {
      mode: "local-ledger",
      epoch: "epoch-0001",
    },
    ...overrides,
  };

  const canonical = canonicalizeLeasePayload(payload);
  const { signature, payloadDigestSha256 } = await signCanonicalPayload(keyPair.privateKey, canonical);

  const lease: CapabilityLease = {
    ...payload,
    signature: {
      algorithm: "ECDSA-P256-SHA256",
      keyId,
      signature,
      payloadDigestSha256,
    },
  };

  return { lease, keyPair, publicJwk };
}
