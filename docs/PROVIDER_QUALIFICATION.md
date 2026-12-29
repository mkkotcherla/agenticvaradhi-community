# Critical LLM Provider Qualification (Zero-Cost & Judge Accessibility)

## 1. Mandatory Specification Requirement (Verified)
- **Open Agentic Web MVP Profile 0.3 (§4, §6) + Official Stage 1 Conformance (`conformance/README.md`):**
  - `N7 network.model`, `M4 manifest.router`, `P1 page.runs`, and `P2 page.model` require the browser to send OpenAI-compatible Chat Completions requests (`POST <router>/chat/completions`) carrying published agent instructions to an external HTTPS router.
  - Purely deterministic-only apps or browser-local-only models (WebLLM/Ollama alone) **FAIL `P1 page.runs`**.
  - **Judges Supply Their Own Keys:** Explicitly confirmed in `conformance/README.md` (`Keys`) and `conformance/judging.md`. Judges inject their own `CONFORMANCE_OTARI_API_KEY`, `CONFORMANCE_OPENROUTER_API_KEY`, `CONFORMANCE_OPENAI_API_KEY`, etc. into `check_site.mjs` (never into the page's storage). The site host **does not pay for LLM calls**.

## 2. Zero-Cost Provider Comparison

| Provider | OpenAI-Compat Endpoint | Direct Browser CORS? | Free Tier Available? | Payment Card Required? | Free-Tier Limits | India Availability | Verdict |
|---|---|---|---|---|---|---|---|
| **OpenRouter (`:free`)** | `https://openrouter.ai/api/v1` | **Yes** (`*`) + OAuth PKCE `Connect with OpenRouter` | **Yes** (`google/gemma-4-31b-it:free`, `openrouter/free`) | **No** | 20 RPM, 50 RPD (1,000 RPD if \$10 ever purchased) | **Yes** | **Primary Zero-Cost Choice** |
| **Mozilla Otari (Hosted)** | `https://api.otari.ai/api/v1` | **Yes** (`*`) + OAuth `Connect with Otari` | Voucher only (first 100 hackathon registrants) | May require card if voucher exhausted | Bound by voucher/workspace budget | Yes (note RBI e-mandate friction if card needed) | **Default Reference Router** (supported out-of-the-box) |
| **GroqCloud** | `https://api.groq.com/openai/v1` | **No** (blocked by CORS from static browser) | Yes | No | Per-model RPM/RPD | Yes | **Unsuitable** for static BYOK (needs backend proxy) |
| **Google Gemini (AI Studio)** | `https://generativelanguage.googleapis.com/v1beta/openai/` | **No** (CORS-blocked for static browser) | Yes | No | Per-model RPM/RPD | Yes | **Unsuitable** for static BYOK (needs backend proxy) |
| **Local Ollama** | `http://127.0.0.1:11434/v1` | Loopback only | Yes (local) | No | Local hardware | Yes | **Dev-only optional** (cannot satisfy remote `P1`/`P2`) |

## 3. Judge Execution & Zero-Key Demonstration Strategy
1. **Stage 1 Automated Judging (`check_site.mjs`):**
   - `agent-manifest.json` configures `llm_router.base_url` and `byok_router` to `https://api.otari.ai/api/v1` (with `mock: false`), matching the official reference examples and `CONFORMANCE_OTARI_API_KEY` / `CONFORMANCE_OPENROUTER_API_KEY`.
   - The official browser runtime's `⚙ AI model settings` panel provides one-click **Connect with OpenRouter** (auto-filling `google/gemma-4-31b-it:free` at \$0) and **Connect with Otari**, plus manual BYOK entry for any OpenAI-compatible CORS router.
2. **Stage 2 Human Judge Exploration (Zero-Key Workbench):**
   - Every core AttestLease workflow (inspecting manifests/agents, validating capability leases, simulating replay/revocation in OAW-02+) works **immediately in the browser with zero API keys** via deterministic Web Crypto execution, while the live multi-agent chat works with any visitor/judge BYOK key.
3. **Strict Secret Hygiene:**
   - Zero shared keys in frontend bundles, Git commits, manifests, URLs, or console logs. Verified automatically by `tests/security/secret_scan.mjs` and `check_site.mjs` (`F1`, `P6`).
