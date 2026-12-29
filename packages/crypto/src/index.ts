/**
 * Standard Web Crypto API primitives for AttestLease.
 * Uses only W3C Web Crypto (ECDSA P-256, SHA-256, CSPRNG) — no custom crypto.
 * Private keys default to non-extractable (extractable: false).
 */

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateNonceHex(byteLength = 16): string {
  if (byteLength < 12) {
    throw new Error("Nonce must be at least 12 bytes (96 bits).");
  }
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64url.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function computePublicKeyFingerprint(publicJwk: JsonWebKey): Promise<{
  keyId: string;
  fingerprintSha256: string;
}> {
  if (publicJwk.kty !== "EC" || publicJwk.crv !== "P-256" || !publicJwk.x || !publicJwk.y) {
    throw new Error("Unsupported public JWK: expected EC P-256 with x and y coordinates.");
  }
  const canonicalJwk = JSON.stringify({
    crv: publicJwk.crv,
    kty: publicJwk.kty,
    x: publicJwk.x,
    y: publicJwk.y,
  });
  const fingerprintSha256 = await sha256Hex(canonicalJwk);
  return { keyId: fingerprintSha256.slice(0, 16), fingerprintSha256 };
}

/**
 * Generates an ECDSA P-256 keypair.
 * Private key is non-extractable (extractable: false) so plaintext private key bytes
 * cannot be exported into JS memory, localStorage, or logs.
 */
export async function generateSigningKeyPair(): Promise<{
  keyPair: CryptoKeyPair;
  keyId: string;
  fingerprintSha256: string;
  publicJwk: JsonWebKey;
  privateKeyExtractable: boolean;
}> {
  const keyPair = await globalThis.crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"]
  );
  const publicJwk = await globalThis.crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const { keyId, fingerprintSha256 } = await computePublicKeyFingerprint(publicJwk);
  return {
    keyPair,
    keyId,
    fingerprintSha256,
    publicJwk,
    privateKeyExtractable: keyPair.privateKey.extractable,
  };
}

export async function exportPublicKeyJwk(publicKey: CryptoKey): Promise<JsonWebKey> {
  return globalThis.crypto.subtle.exportKey("jwk", publicKey);
}

export async function exportPublicKeySpkiBase64Url(publicKey: CryptoKey): Promise<string> {
  const spki = await globalThis.crypto.subtle.exportKey("spki", publicKey);
  return bytesToBase64Url(new Uint8Array(spki));
}

export async function importPublicKeyJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  if (!jwk || jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.x || !jwk.y) {
    throw new Error("Invalid EC P-256 JWK.");
  }
  // Strip any private key material ("d") defensively during public key import
  const safeJwk: JsonWebKey = {
    kty: "EC",
    crv: "P-256",
    x: jwk.x,
    y: jwk.y,
    ext: true,
    key_ops: ["verify"],
  };
  return globalThis.crypto.subtle.importKey(
    "jwk",
    safeJwk,
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"]
  );
}

export async function importPublicKeySpkiBase64Url(spkiB64Url: string): Promise<CryptoKey> {
  const bytes = base64UrlToBytes(spkiB64Url);
  return globalThis.crypto.subtle.importKey(
    "spki",
    bytes as BufferSource,
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"]
  );
}

export async function signCanonicalPayload(
  privateKey: CryptoKey,
  canonicalPayload: string
): Promise<{ signature: string; payloadDigestSha256: string }> {
  const payloadDigestSha256 = await sha256Hex(canonicalPayload);
  const data = new TextEncoder().encode(canonicalPayload);
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    data
  );
  return {
    signature: bytesToBase64Url(new Uint8Array(sigBuf)),
    payloadDigestSha256,
  };
}

export async function verifyCanonicalPayload(
  publicKey: CryptoKey,
  canonicalPayload: string,
  signatureBase64Url: string,
  expectedDigestSha256: string
): Promise<boolean> {
  try {
    const actualDigest = await sha256Hex(canonicalPayload);
    if (actualDigest !== expectedDigestSha256) {
      return false;
    }
    const data = new TextEncoder().encode(canonicalPayload);
    const sigBytes = base64UrlToBytes(signatureBase64Url);
    if (sigBytes.length === 0) {
      return false;
    }
    return await globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      sigBytes as BufferSource,
      data
    );
  } catch {
    return false;
  }
}

export * from "./identity";
