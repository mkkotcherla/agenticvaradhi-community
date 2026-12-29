import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

interface DocPage {
  id: string;
  section: string;
  title: string;
  summary: string;
  codeExample: string;
  body: string;
}

const DOC_PAGES: DocPage[] = [
  {
    id: "getting-started",
    section: "Getting Started",
    title: "5-Minute No-Key Quickstart",
    summary: "Install dependencies, verify local readiness with the CLI, and run deterministic & real HTTP API-to-MCP tests.",
    codeExample: `npm install\nnpm run cli -- doctor --json\nnpm test\nnpm run examples:smoke`,
    body: "AgenticVaradhi runs locally with Node.js >= 20 and zero paid API keys. Optional live inference works with free OpenRouter (:free) models or local Ollama.",
  },
  {
    id: "design-system",
    section: "Design & UI",
    title: "Enterprise White-Theme Design System",
    summary: "WCAG 2.2 AA white-theme color tokens, 21 standardized operational status states, and reusable enterprise primitives.",
    codeExample: `import { DESIGN_TOKENS, StatusIndicator, DataTable, PageHeader } from "@agenticvaradhi/ui";\n// Primary Surface: #FFFFFF | App Background: #F8FAFC | Action: #2563EB`,
    body: "Every AgenticVaradhi surface defaults to the light white-theme palette (#FFFFFF / #F8FAFC / #0F172A / #2563EB) with accessible status symbols and zero color-only indicators.",
  },
  {
    id: "agent-development",
    section: "Agent Development",
    title: "Visual & NL Agent Builder + OAW Networks",
    summary: "Create declarative agent definitions, enforce approval on sensitive capabilities, and export OAW MVP Profile 0.3 manifests.",
    codeExample: `import { VisualAgentBuilder, OawManifestNetworkBuilder } from "@agenticvaradhi/sdk";\nconst agent = new VisualAgentBuilder().generateFromNaturalLanguage("Draft bounded laptop POs");`,
    body: "All agent definitions use versioned declarative schemas (agenticvaradhi.agent-def/v1) with zero arbitrary AI-generated code execution.",
  },
  {
    id: "api-and-mcp",
    section: "API & MCP Development",
    title: "OpenAPI 3.1 to Governed MCP Server",
    summary: "Import OpenAPI 3.1 specs with SSRF & prompt-injection guards, convert to MCP Tools/Resources/Prompts, and enforce ECDSA P-256 leases.",
    codeExample: `import { VisualApiBuilder, OpenApiToMcpConverter, GovernedMcpServer } from "@agenticvaradhi/sdk";\nconst spec = new VisualApiBuilder().importOpenApi31(rawOpenApi);\nconst mcp = new OpenApiToMcpConverter().convert(spec);`,
    body: "Every MCP tools/call invocation is verified against LeaseVerificationEngine before any upstream HTTP request is dispatched.",
  },
  {
    id: "context-engineering",
    section: "Context Engineering",
    title: "15-Layer Context Engine & Selective Disclosure",
    summary: "Register versioned context with provenance, expiry, conflict precedence, and cross-organization redaction.",
    codeExample: `import { UniversalContextEngine } from "@agenticvaradhi/sdk";\nconst engine = new UniversalContextEngine();\nconst snap = await engine.buildSelectiveSnapshot({ agentId: "urn:av:buyer", organizationId: "org-purchasing", role: "procurement-buyer", capability: "attestlease:procurement:operations", maxSensitivity: "internal" });`,
    body: "Verified facts always beat model interpretations. Snapshot SHA-256 digests prevent post-authorization context substitution.",
  },
  {
    id: "roles-and-scopes",
    section: "Context Engineering",
    title: "Agentic Role Studio & 16-Dimension Scope Attenuation",
    summary: "Enforce acyclic role inheritance, Separation of Duties (SoD), and monotonic scope intersection.",
    codeExample: `import { AgenticRoleStudio, intersectScopes } from "@agenticvaradhi/sdk";\nconst effective = intersectScopes(orgScope, taskScope);`,
    body: "Child roles can never escalate data sensitivity or delegation depth above parent roles; explicit denies always win.",
  },
  {
    id: "mobile-development",
    section: "Mobile Development",
    title: "Installable PWA, Mobile Context SDK & Offline Queue",
    summary: "Explicit consent & withdrawal, honest unavailable sensor reporting, bounded offline queues, and mandatory reconnect revalidation.",
    codeExample: `import { MobilePermissionConsentManager, OfflineTaskQueueManager, runMobileFieldOperationsWorkflow } from "@agenticvaradhi/sdk";\nconst result = await runMobileFieldOperationsWorkflow();`,
    body: "Browser-local offline queues never auto-execute expired or revoked leases on reconnect and do not claim globally consistent revocation.",
  },
  {
    id: "enterprise-industry",
    section: "Enterprise & Industry",
    title: "20 Industry Context Packs & Cross-Org Collaboration",
    summary: "3 functional E2E packs (Procurement, IT Ops, Healthcare Admin) + 17 template packs + 3-org synthetic collaboration.",
    codeExample: `import { INDUSTRY_CONTEXT_PACKS, CrossOrganizationCoordinator } from "@agenticvaradhi/sdk";\nconsole.log(INDUSTRY_CONTEXT_PACKS.length); // 20`,
    body: "Industry templates are synthetic and explicitly do not claim formal regulatory compliance certification.",
  },
  {
    id: "operations-trust",
    section: "Operations & Trust",
    title: "Capability Leases, ACID Replay/Budget, Risk & ACLR Recovery",
    summary: "ECDSA P-256 leases, ACID SQLite authority, EWMA/MAD anomaly detection, 8-stage incident response, and ACLR recovery.",
    codeExample: `npm run cli -- network validate apps/workbench/public/agent-manifest.json --json`,
    body: "Deterministic security enforcement is always the final authority independent of LLM availability.",
  },
  {
    id: "integration-catalogue",
    section: "Developer Reference",
    title: "Universal Integration Catalogue & CLI Reference",
    summary: "Honest maturity matrix across frameworks, mobile, protocols, databases, AI providers, and enterprise systems.",
    codeExample: `npm run cli -- --help\nnpm run cli -- templates --json`,
    body: "See docs/INTEGRATION_CATALOGUE.md for exact Verified, Experimental, Generic adapter compatible, Planned, and Unsupported classifications.",
  },
  {
    id: "academy",
    section: "Project Resources",
    title: "AgenticVaradhi Academy (Levels 1–7)",
    summary: "Structured learning pathways from Agentic AI Fundamentals to Distributed Agentic Architecture.",
    codeExample: `npm run examples:smoke`,
    body: "Levels 1–3 include runnable local exercises; Levels 4–7 are documented roadmaps. No accredited certification is claimed.",
  },
];

function DocsApp() {
  // White/light theme is the canonical default across AgenticVaradhi
  const [dark, setDark] = useState(false);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState(DOC_PAGES[0].id);
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_PAGES;
    return DOC_PAGES.filter((p) =>
      `${p.section} ${p.title} ${p.summary} ${p.body}`.toLowerCase().includes(q)
    );
  }, [query]);

  const idx = DOC_PAGES.findIndex((p) => p.id === activeId);
  const page = DOC_PAGES[idx] ?? DOC_PAGES[0];
  const prev = idx > 0 ? DOC_PAGES[idx - 1] : null;
  const next = idx < DOC_PAGES.length - 1 ? DOC_PAGES[idx + 1] : null;

  const bg = dark ? "#0F172A" : "#F8FAFC";
  const fg = dark ? "#F1F5F9" : "#0F172A";
  const muted = dark ? "#94A3B8" : "#64748B";
  const card = dark ? "#1E293B" : "#FFFFFF";
  const secondarySurface = dark ? "#0F172A" : "#F1F5F9";
  const border = dark ? "#334155" : "#E2E8F0";

  return (
    <div style={{ minHeight: "100vh", background: bg, color: fg, display: "flex", flexDirection: "column" }}>
      <header
        style={{
          borderBottom: `1px solid ${border}`,
          background: card,
          padding: "0.75rem 1.25rem",
          display: "flex",
          flexWrap: "wrap",
          gap: "0.75rem",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 28,
              height: 28,
              borderRadius: 6,
              background: "#2563EB",
              color: "#FFFFFF",
              fontSize: "0.75rem",
              fontWeight: 700,
            }}
          >
            AV
          </span>
          <div>
            <strong style={{ fontSize: "0.95rem" }}>AgenticVaradhi Documentation</strong>{" "}
            <span style={{ fontSize: "0.75rem", color: muted }}>v0.1.0-rc.1 · OAW MVP Profile 0.3</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <input
            aria-label="Search documentation"
            type="search"
            placeholder="Search docs..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              padding: "0.4rem 0.65rem",
              borderRadius: 6,
              border: `1px solid ${border}`,
              background: secondarySurface,
              color: fg,
              fontSize: "0.82rem",
              minWidth: 180,
            }}
          />
          <button
            type="button"
            onClick={() => setDark(!dark)}
            style={{
              padding: "0.4rem 0.7rem",
              borderRadius: 6,
              border: `1px solid ${border}`,
              background: card,
              color: fg,
              cursor: "pointer",
              fontSize: "0.78rem",
              fontWeight: 500,
            }}
          >
            {dark ? "Light Theme" : "Dark Theme"}
          </button>
        </div>
      </header>

      <div style={{ display: "flex", flex: 1, flexWrap: "wrap" }}>
        <nav
          aria-label="Documentation sidebar"
          style={{
            width: 268,
            maxWidth: "100%",
            borderRight: `1px solid ${border}`,
            background: card,
            padding: "1rem",
            flexShrink: 0,
          }}
        >
          {filtered.map((p) => {
            const active = p.id === page.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setActiveId(p.id)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "0.5rem 0.65rem",
                  marginBottom: "0.25rem",
                  borderRadius: 6,
                  border: active ? "1px solid #BFDBFE" : "1px solid transparent",
                  cursor: "pointer",
                  background: active ? "#EFF6FF" : "transparent",
                  color: active ? "#1D4ED8" : fg,
                  fontSize: "0.83rem",
                  fontWeight: active ? 600 : 400,
                }}
              >
                <div style={{ fontSize: "0.68rem", color: active ? "#2563EB" : muted }}>{p.section}</div>
                <div>{p.title}</div>
              </button>
            );
          })}
        </nav>

        <main style={{ flex: 1, minWidth: 280, padding: "1.75rem", maxWidth: 840 }}>
          <div style={{ fontSize: "0.76rem", color: muted, marginBottom: "0.5rem" }}>
            Docs / {page.section} / <span style={{ color: fg, fontWeight: 500 }}>{page.title}</span>
          </div>
          <h1 style={{ marginTop: 0, fontSize: "1.5rem", fontWeight: 700, letterSpacing: "-0.01em" }}>
            {page.title}
          </h1>
          <p style={{ fontSize: "0.95rem", lineHeight: 1.6, color: muted }}>{page.summary}</p>
          <p style={{ fontSize: "0.9rem", lineHeight: 1.65 }}>{page.body}</p>

          <div
            style={{
              marginTop: "1.25rem",
              borderRadius: 8,
              border: `1px solid ${border}`,
              background: card,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "0.45rem 0.85rem",
                background: secondarySurface,
                borderBottom: `1px solid ${border}`,
              }}
            >
              <span style={{ fontSize: "0.74rem", fontWeight: 600, color: muted }}>
                Verified Command / SDK Example
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(page.codeExample).catch(() => undefined);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                style={{
                  padding: "0.22rem 0.6rem",
                  borderRadius: 5,
                  border: `1px solid ${border}`,
                  background: card,
                  color: fg,
                  cursor: "pointer",
                  fontSize: "0.74rem",
                  fontWeight: 500,
                }}
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                padding: "0.9rem",
                overflowX: "auto",
                fontSize: "0.82rem",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              }}
            >
              {page.codeExample}
            </pre>
          </div>

          <div style={{ marginTop: "2rem", display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
            {prev ? (
              <button
                type="button"
                onClick={() => setActiveId(prev.id)}
                style={{
                  padding: "0.5rem 0.85rem",
                  borderRadius: 6,
                  border: `1px solid ${border}`,
                  background: card,
                  color: fg,
                  cursor: "pointer",
                  fontSize: "0.82rem",
                }}
              >
                ← {prev.title}
              </button>
            ) : (
              <span />
            )}
            {next ? (
              <button
                type="button"
                onClick={() => setActiveId(next.id)}
                style={{
                  padding: "0.5rem 0.85rem",
                  borderRadius: 6,
                  border: `1px solid ${border}`,
                  background: card,
                  color: fg,
                  cursor: "pointer",
                  fontSize: "0.82rem",
                }}
              >
                {next.title} →
              </button>
            ) : (
              <span />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DocsApp />
  </React.StrictMode>
);
