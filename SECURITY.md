# Security Policy

## Scope & Guarantees
- Deterministic authorization (ECDSA P-256 signatures, policy engine, atomic nonce & shared budget enforcement, SSRF guards) is the final enforcement boundary.
- Browser-local storage (IndexedDB / offline queues) is **not** represented as globally authoritative for cross-origin revocation or replay prevention; production deployments require an authoritative transactional service (e.g., PostgreSQL).
- Zero API keys or private keys may be committed to source or exposed via `VITE_` environment variables (`npm run test:security` scans all source and built `dist/` files).

## Reporting Vulnerabilities
Do not open public issues for undisclosed security vulnerabilities. Report privately to the project maintainer with reproduction steps and affected package versions.
