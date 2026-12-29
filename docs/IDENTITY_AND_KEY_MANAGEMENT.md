# Cryptographic Agent Identity, Trust Bootstrap & Key Management

## 1. Identity Model
Every AttestLease agent principal is bound to an exact web origin and a Web Crypto **ECDSA P-256** keypair (`extractable: false` for private keys):
- **Key Identifier (`keyId`):** First 16 hex characters of `SHA-256(canonicalJWK({ crv, kty, x, y }))`.
- **Full Fingerprint:** Full 64-char SHA-256 hex digest of the canonical public JWK.
- **Trust Model Disclosure:** Browser-generated keys carry `trustModel: "self-signed-browser-local"`. They are **never** treated as CA-verified real-world organizational identities.
- **Private Key Storage:** Private `CryptoKey` handles reside strictly in memory as non-extractable Web Crypto objects. Plaintext private keys are never written to `localStorage`, `sessionStorage`, logs, URLs, or source files.

## 2. Agent Identity & Key Lifecycle Diagram

```mermaid
stateDiagram-v2
    [*] --> Generated: createIdentity() [ECDSA P-256, extractable=false]
    Generated --> Active: Key status = active (validFrom..validUntil)
    Active --> Retired: rotateKey() or retireKey(revoke=false)
    Active --> Revoked: retireKey(revoke=true) [private handle deleted]
    Retired --> Revoked: retireKey(revoke=true)
    Retired --> [*]: Rejected by default verifier
    Revoked --> [*]: Permanently rejected
```

## 3. Trust Bootstrap Process & Browser-Local Limitations
1. **Explicit Pinning (Deny-by-Default):** Verifiers start with an empty `TrustedIssuerRegistry`. Unknown issuers return `UNKNOWN_ISSUER`; unregistered keys return `UNTRUSTED_KEY`.
2. **Demo Bootstrap:** In local dual-origin operation, Origin A explicitly exports its public `AgentIdentityRecord` (public JWKs only) to Origin B over origin-validated `postMessage` (`register-trusted-issuer`), where Origin B recomputes and verifies every public key fingerprint before pinning.
3. **Production Limitation:** Real-world distributed deployments must bootstrap issuer public keys via HTTPS-hosted JWKS/DID documents or out-of-band pinning rather than interactive `postMessage` registration.
