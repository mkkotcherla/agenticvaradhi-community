# Third-Party Open-Source Notices

This competition edition distribution of **AgenticVaradhi** (`v0.1.0-rc.4`) incorporates the following third-party open-source components. All third-party copyright notices and license texts are preserved intact.

## 1. Vendored Open Agentic Web Browser Reference Runtime (Unmodified)
- **Component:** Cognizant AI Lab — Open Agentic Web Reference Browser Runtime
- **Location:** `apps/workbench/public/runtime/`, `apps/service-agent/public/runtime/` (72 files)
- **Upstream Repository:** `https://github.com/cognizant-ai-labs/agentic-web`
- **Pinned Commit:** `a5efcf59148eebb7f37a97874532f9f6d03637df`
- **License:** Apache License, Version 2.0 (`LICENSE.txt` preserved unmodified in each runtime directory)
- **Local Modifications:** None (verified via Git history; single vendoring commit `9e805bc`).

## 2. Installed npm Dependencies Summary (212 Third-Party Packages — Zero GPL/AGPL/LGPL)
- **MIT (171 packages):** React (`19.0.0`), React DOM (`19.0.0`), Vite (`6.2.0`), Vitest (`3.0.9`), Tailwind CSS (`4.3.5`), ESLint (`9.22.0`), and transitive utilities.
- **Apache-2.0 (15 packages):** TypeScript (`5.7.2`), `@humanfs/types`, and supporting build libraries.
- **ISC (12 packages):** Lucide React (`0.469.0`), CLI/glob utilities.
- **BSD-2-Clause (6 packages) & BSD-3-Clause (2 packages):** Parser/AST and crypto utilities.
- **BlueOak-1.0.0 (2 packages):** `@isaacs/nonrecursive-glob-match`, `graceful-fs` (dev-only).
- **Python-2.0 (1 package):** `argparse` (dev-only).
- **MPL-2.0 (2 packages):** `lightningcss@1.33.0`, `lightningcss-darwin-x64@1.33.0` (`https://github.com/parcel-bundler/lightningcss`). Build-time CSS parser/minifier only; **not distributed in browser bundles** and not modified.
- **CC-BY-4.0 (1 package):** `caniuse-lite@1.0.30001835` (`https://github.com/browserslist/caniuse-lite`). Build-time browser-support database only; **not distributed in browser bundles**.

## 3. Transitive Development Packages Without Embedded npm Tarball LICENSE Files
The following eight transitive development dependencies omit a standalone `LICENSE` file in their published npm tarball. All eight are **build/lint/test-only** and were verified absent (`0` references) from all four compiled browser bundles (`apps/*/dist/`):

| Package | Version | Declared SPDX | Upstream Repository | Bundled in Browser? | Attribution / Disposition |
| :--- | :---: | :---: | :--- | :---: | :--- |
| `@esbuild/darwin-x64` | `0.25.12` | `MIT` | `https://github.com/evanw/esbuild` | No | Build binary only; MIT copyright Evan Wallace. |
| `@humanfs/types` | `0.15.0` | `Apache-2.0` | `https://github.com/humanwhocodes/humanfs` | No | TypeScript dev types only; Apache-2.0 copyright Nicholas C. Zakas. |
| `@tailwindcss/oxide-wasm32-wasi` | `4.3.5` | `MIT` | `https://github.com/tailwindlabs/tailwindcss` | No | Build-time CSS scanner only; MIT copyright Tailwind Labs. |
| `esrecurse` | `4.3.0` | `BSD-2-Clause` | `https://github.com/estools/esrecurse` | No | ESLint AST dev dep only; BSD-2-Clause copyright Yusuke Suzuki. |
| `imurmurhash` | `0.1.4` | `MIT` | `https://github.com/jensyt/imurmurhash-js` | No | ESLint hash dev dep only; MIT copyright Jens Taylor. |
| `keyv` | `4.5.4` | `MIT` | `https://github.com/jaredwray/keyv` | No | ESLint cache dev dep only; MIT copyright Jared Wray. |
| `natural-compare` | `1.4.0` | `MIT` | `https://github.com/litejs/natural-compare-lite` | No | ESLint sort dev dep only; MIT copyright Lauri Rooden. |
| `stackback` | `0.0.2` | `MIT` | `https://github.com/shtylman/node-stackback` | No | Vitest stack dev dep only; MIT copyright Roman Shtylman. |

Complete machine-readable Software Bill of Materials: `SBOM.json` (CycloneDX 1.5).
