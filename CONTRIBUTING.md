# Contributing to AgenticVaradhi

AgenticVaradhi is currently maintained by a single individual developer under the Apache License 2.0. Contributions that improve interoperability, security, documentation, or examples are welcome once the repository is published.

## Local Development Workflow
1. Ensure Node.js `>= 20` and `npm >= 10` are installed.
2. Run `npm install`.
3. Run the verification suite before opening a PR:
   ```bash
   npm run typecheck && npm run lint && npm test && npm run build && npm run test:security && npm run docs:check-links
   ```

## Adding Extensions
- **New Agent / Capability:** Declare schema-validated capabilities in `packages/capability-contracts` or `packages/studio-builder` (never execute arbitrary AI-generated code).
- **New Integration / Connector:** Register adapter maturity honestly (`fully-implemented`, `locally-qualified`, `experimental`, `planned`) in `packages/ecosystem` with SSRF validation.
- **New Industry Pack:** Add a versioned `agenticvaradhi.industry-pack/v1` pack in `packages/industry-packs` with synthetic data only.
- **New Example:** Add a runnable script in `examples/` and register it in `examples/run_all_examples.mjs`.
