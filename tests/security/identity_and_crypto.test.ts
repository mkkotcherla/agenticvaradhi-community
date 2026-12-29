import { describe, expect, it } from "vitest";
import {
  AgentIdentityManager,
  TrustedIssuerRegistry,
  exportPublicKeyJwk,
  exportPublicKeySpkiBase64Url,
  generateSigningKeyPair,
  importPublicKeyJwk,
  importPublicKeySpkiBase64Url,
  signCanonicalPayload,
  verifyCanonicalPayload,
} from "@agenticvaradhi/crypto";

describe("Cryptographic Agent Identity & Web Crypto Lifecycle", () => {
  it("generates non-extractable ECDSA P-256 private keys and supports JWK/SPKI public export & import", async () => {
    const generated = await generateSigningKeyPair();
    expect(generated.privateKeyExtractable).toBe(false);
    expect(generated.keyPair.privateKey.extractable).toBe(false);
    expect(generated.fingerprintSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(generated.keyId).toBe(generated.fingerprintSha256.slice(0, 16));

    const jwk = await exportPublicKeyJwk(generated.keyPair.publicKey);
    const spki = await exportPublicKeySpkiBase64Url(generated.keyPair.publicKey);
    const importedFromJwk = await importPublicKeyJwk(jwk);
    const importedFromSpki = await importPublicKeySpkiBase64Url(spki);

    const payload = '{"hello":"attestlease"}';
    const { signature, payloadDigestSha256 } = await signCanonicalPayload(generated.keyPair.privateKey, payload);

    expect(await verifyCanonicalPayload(importedFromJwk, payload, signature, payloadDigestSha256)).toBe(true);
    expect(await verifyCanonicalPayload(importedFromSpki, payload, signature, payloadDigestSha256)).toBe(true);
  });

  it("rejects invalid public key JWK and unknown issuers", async () => {
    await expect(importPublicKeyJwk({ kty: "RSA" })).rejects.toThrow(/Invalid EC P-256 JWK/);

    const registry = new TrustedIssuerRegistry();
    const unknown = await registry.resolveAndVerifyIssuerKey({
      issuerId: "urn:attestlease:agent:unknown",
      issuerOrigin: "http://127.0.0.1:4173",
      keyId: "0000000000000000",
    });
    expect(unknown.trusted).toBe(false);
    expect(unknown.code).toBe("UNKNOWN_ISSUER");
  });

  it("supports key rotation, retired key rejection, and revoked key rejection", async () => {
    const mgr = new AgentIdentityManager();
    const registry = new TrustedIssuerRegistry();

    const id = await mgr.createIdentity({
      agentId: "urn:attestlease:agent:rotator",
      displayName: "Key Rotation Agent",
      origin: "http://127.0.0.1:4173",
    });
    await registry.registerTrustedIssuer(id);

    const activeCheck = await registry.resolveAndVerifyIssuerKey({
      issuerId: id.agentId,
      issuerOrigin: id.origin,
      keyId: id.activeKeyId,
    });
    expect(activeCheck.trusted).toBe(true);

    // Rotate key
    const rotated = await mgr.rotateKey(id.agentId);
    expect(rotated.newKeyId).not.toBe(rotated.previousKeyId);
    await registry.registerTrustedIssuer(rotated.identity);

    // Old key is retired and rejected by default
    const retiredCheck = await registry.resolveAndVerifyIssuerKey({
      issuerId: id.agentId,
      issuerOrigin: id.origin,
      keyId: rotated.previousKeyId,
    });
    expect(retiredCheck.trusted).toBe(false);
    expect(retiredCheck.code).toBe("KEY_RETIRED");

    // New key is trusted
    const newCheck = await registry.resolveAndVerifyIssuerKey({
      issuerId: id.agentId,
      issuerOrigin: id.origin,
      keyId: rotated.newKeyId,
    });
    expect(newCheck.trusted).toBe(true);

    // Revoke active key
    const afterRevoke = mgr.retireKey(id.agentId, rotated.newKeyId, true);
    await registry.registerTrustedIssuer(afterRevoke);
    const revokedCheck = await registry.resolveAndVerifyIssuerKey({
      issuerId: id.agentId,
      issuerOrigin: id.origin,
      keyId: rotated.newKeyId,
    });
    expect(revokedCheck.trusted).toBe(false);
    expect(revokedCheck.code).toBe("KEY_REVOKED");
  });
});
