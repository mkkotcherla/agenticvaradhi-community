import React, { useEffect, useState } from "react";
import {
  Activity,
  Ban,
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronRight,
  Code2,
  Compass,
  Cpu,
  FileCheck2,
  FlaskConical,
  GitBranch,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  Network,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Terminal,
  Workflow,
  X,
} from "lucide-react";
import { PRODUCT_BRAND } from "./branding";
import { CommandPalette } from "./components";
import { ContextualHelpDrawer, WorkspaceViewSelector } from "./help";

export type ExperienceMode = "business" | "builder" | "developer";

export type NavSectionId =
  | "overview"
  | "templates"
  | "workbench-runtime"
  | "workflow-studio"
  | "ai-studio"
  | "dev-studio"
  | "ecosystem"
  | "interop-hub"
  | "context-studio"
  | "delegation"
  | "capabilities"
  | "consent"
  | "operations"
  | "agent-topology"
  | "mobile-ops"
  | "agent-explorer"
  | "capability-leases"
  | "security-workbench"
  | "revocation"
  | "execution-traces"
  | "eval-studio"
  | "scenario-lab"
  | "improvement-studio"
  | "intelligence-center"
  | "compliance-lab"
  | "learning-center"
  | "design-system"
  | "developer-docs"
  | "settings";

export type NavGroupName =
  | "Workspace"
  | "Build"
  | "Operate"
  | "Govern"
  | "Observe"
  | "Developer"
  | "Administration";

export interface NavItem {
  id: NavSectionId;
  label: string;
  businessLabel: string;
  group: NavGroupName;
  description: string;
  modes: ExperienceMode[];
}

export const AGENTICVARADHI_NAV_ITEMS: NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    businessLabel: "Home & Task Creator",
    group: "Workspace",
    description: "Natural-language task automation, guided onboarding, and operational overview",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "templates",
    label: "Template Marketplace",
    businessLabel: "Business Templates",
    group: "Workspace",
    description: "Ready-to-use industry workflows with plain-language previews and local testing",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "workbench-runtime",
    label: "Agent Workbench",
    businessLabel: "Interactive Assistant",
    group: "Workspace",
    description: "Interactive Open Agentic Web browser runtime",
    modes: ["business", "builder", "developer"],
  },

  {
    id: "workflow-studio",
    label: "Workflow Studio",
    businessLabel: "Visual Workflow Editor",
    group: "Build",
    description: "Visual drag-and-drop node canvas, Business/Technical views, and live execution",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "ai-studio",
    label: "Agent & AI Studio",
    businessLabel: "AI Assistants",
    group: "Build",
    description: "AI Supervisor, model-assisted procurement, and BYOK inference",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "dev-studio",
    label: "API & MCP Studio",
    businessLabel: "Connected Tools (API/MCP)",
    group: "Build",
    description: "Visual Agent Builder, OpenAPI 3.1 import, and Governed MCP server",
    modes: ["builder", "developer"],
  },
  {
    id: "ecosystem",
    label: "Connector & Ecosystem",
    businessLabel: "Connected Services",
    group: "Build",
    description: "Universal Integration Gateway, Trust Passports, and Cross-Org Hub",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "interop-hub",
    label: "OAW Interop & Walkthrough",
    businessLabel: "Live Walkthrough",
    group: "Build",
    description: "Discover agentic websites by URL, match capabilities, and run end-to-end cross-origin procurement workflows",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "context-studio",
    label: "Context & Industry Packs",
    businessLabel: "Company Rules & Context",
    group: "Build",
    description: "15-layer Context Engine, Role Studio, and 20 Industry Packs",
    modes: ["builder", "developer"],
  },
  {
    id: "delegation",
    label: "Workflow & Delegation",
    businessLabel: "Team Delegation",
    group: "Build",
    description: "Multi-hop capability delegation chains and procurement workflow",
    modes: ["builder", "developer"],
  },

  {
    id: "agent-topology",
    label: "Agent Relationships",
    businessLabel: "Assistant Map",
    group: "Operate",
    description: "Visual map of assistants, partners, tools, permissions, and blocked services",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "consent",
    label: "Approvals & Policies",
    businessLabel: "Approvals & Safety Rules",
    group: "Operate",
    description: "Human approvals, spending limits, and company safety rules",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "capabilities",
    label: "Capabilities & Discovery",
    businessLabel: "Service Discovery",
    group: "Operate",
    description: "Capability registry and cross-origin Origin B discovery",
    modes: ["builder", "developer"],
  },
  {
    id: "operations",
    label: "Operations & Health",
    businessLabel: "System Health & Alerts",
    group: "Operate",
    description: "Agent health, proactive EWMA/MAD risk, and 45 automation rules",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "mobile-ops",
    label: "Mobile Field & Offline",
    businessLabel: "Mobile & Offline Tasks",
    group: "Operate",
    description: "Installable PWA context SDK, consent, and bounded offline queue",
    modes: ["business", "builder", "developer"],
  },

  {
    id: "agent-explorer",
    label: "Identities & Trust",
    businessLabel: "Verified Identities",
    group: "Govern",
    description: "Origin-bound ECDSA P-256 keys, rotation, and trusted issuers",
    modes: ["developer"],
  },
  {
    id: "capability-leases",
    label: "Capability Leases",
    businessLabel: "Temporary Permissions",
    group: "Govern",
    description: "Mint, inspect, import, and export signed capability leases",
    modes: ["developer"],
  },
  {
    id: "security-workbench",
    label: "Verification Lab",
    businessLabel: "Safety Verification Lab",
    group: "Govern",
    description: "Independent local & cross-origin Origin B tamper verification",
    modes: ["developer"],
  },
  {
    id: "revocation",
    label: "Revocation & Budgets",
    businessLabel: "Budgets & Blocked Services",
    group: "Govern",
    description: "Authoritative replay protection, shared budgets, and quarantine",
    modes: ["builder", "developer"],
  },

  {
    id: "execution-traces",
    label: "Execution Evidence",
    businessLabel: "Activity Records",
    group: "Observe",
    description: "SHA-256 hash-chained audit ledger and inspection",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "eval-studio",
    label: "Evaluation & Traces",
    businessLabel: "Quality & Traces",
    group: "Observe",
    description: "Deterministic evaluation datasets, hierarchical execution traces, safe dry-run replay, and regression gates",
    modes: ["builder", "developer"],
  },
  {
    id: "scenario-lab",
    label: "Scenario Lab",
    businessLabel: "Test a Workflow",
    group: "Observe",
    description: "Isolated what-if simulation, 32 scenarios, multi-agent coordination, virtual clock, and paired-seed comparison",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "improvement-studio",
    label: "Improvement Studio",
    businessLabel: "Improve & Approve",
    group: "Observe",
    description: "Immutable agent versions, evidence-based improvement recommendations, paired evaluation, governed promotion, and safe rollback",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "intelligence-center",
    label: "Intelligence & Analytics",
    businessLabel: "Business Impact",
    group: "Observe",
    description: "Business intelligence, cross-origin agent collaboration graph, operational latency, failure explorer, and version impact analytics",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "compliance-lab",
    label: "Compliance & Status",
    businessLabel: "Platform Status",
    group: "Observe",
    description: "OAW MVP Profile 0.3 conformance & live P2 qualification status",
    modes: ["builder", "developer"],
  },

  {
    id: "learning-center",
    label: "Learning & Help",
    businessLabel: "Guides & Glossary",
    group: "Developer",
    description: "Beginner tutorials, 3-level glossary, interactive walkthrough, and troubleshooting",
    modes: ["business", "builder", "developer"],
  },
  {
    id: "design-system",
    label: "Design System",
    businessLabel: "Design System",
    group: "Developer",
    description: "White-theme tokens, 21 operational statuses, and UI catalogue",
    modes: ["developer"],
  },
  {
    id: "developer-docs",
    label: "SDK, CLI & Docs",
    businessLabel: "Developer Docs",
    group: "Developer",
    description: "Developer CLI commands, SDK exports, and local documentation",
    modes: ["builder", "developer"],
  },

  {
    id: "settings",
    label: "Provider & Settings",
    businessLabel: "AI & Workspace Settings",
    group: "Administration",
    description: "BYOK provider presets, zero-cost policy, and workspace preferences",
    modes: ["business", "builder", "developer"],
  },
];

/** Legacy route compatibility aliases */
export const LEGACY_ROUTE_REDIRECTS: Record<string, NavSectionId> = {
  "developer-studio": "dev-studio",
  "agent-workbench": "workbench-runtime",
};

const NAV_ICONS: Record<NavSectionId, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  templates: LayoutGrid,
  "workbench-runtime": Terminal,
  "workflow-studio": Workflow,
  "ai-studio": Sparkles,
  "dev-studio": Code2,
  ecosystem: Boxes,
  "interop-hub": Compass,
  "context-studio": Layers,
  delegation: GitBranch,
  "agent-topology": Network,
  capabilities: Sliders,
  consent: ShieldCheck,
  operations: Cpu,
  "mobile-ops": Smartphone,
  "agent-explorer": Compass,
  "capability-leases": KeyRound,
  "security-workbench": ShieldAlert,
  revocation: Ban,
  "execution-traces": Activity,
  "eval-studio": FlaskConical,
  "scenario-lab": Sliders,
  "improvement-studio": GitBranch,
  "intelligence-center": Activity,
  "compliance-lab": FileCheck2,
  "learning-center": GraduationCap,
  "design-system": Palette,
  "developer-docs": BookOpen,
  settings: Settings,
};

const NAV_GROUPS: NavGroupName[] = [
  "Workspace",
  "Build",
  "Operate",
  "Govern",
  "Observe",
  "Developer",
  "Administration",
];

export function AppShell({
  appTitle,
  originRole,
  activeSection,
  onSelectSection,
  experienceMode = "business",
  onChangeExperienceMode,
  runtimeBadge,
  children,
}: {
  appTitle: string;
  originRole: string;
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  experienceMode?: ExperienceMode;
  onChangeExperienceMode?: (mode: ExperienceMode) => void;
  runtimeBadge: React.ReactNode;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<NavGroupName>>(new Set());

  const activeItem =
    AGENTICVARADHI_NAV_ITEMS.find((i) => i.id === activeSection) ?? AGENTICVARADHI_NAV_ITEMS[0];

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setDrawerOpen(false);
        setLegalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function toggleGroup(group: NavGroupName) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  }

  const renderNavList = (closeAfterClick: boolean, compact: boolean) => (
    <nav aria-label="Primary navigation" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
      {NAV_GROUPS.map((group) => {
        const items = AGENTICVARADHI_NAV_ITEMS.filter(
          (i) => i.group === group && i.modes.includes(experienceMode)
        );
        if (items.length === 0) return null;
        const isGroupCollapsed = !compact && collapsedGroups.has(group);
        return (
          <div key={group}>
            {!compact && (
              <button
                type="button"
                aria-expanded={!isGroupCollapsed}
                onClick={() => toggleGroup(group)}
                className="flex w-full items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] hover:text-[#0F172A]"
              >
                <span>{group}</span>
                {isGroupCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            {!isGroupCollapsed && (
              <ul className="mt-1 space-y-0.5">
                {items.map((item) => {
                  const Icon = NAV_ICONS[item.id];
                  const isActive = activeSection === item.id;
                  const displayLabel =
                    experienceMode === "business" ? item.businessLabel : item.label;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        title={compact ? displayLabel : undefined}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          onSelectSection(item.id);
                          if (closeAfterClick) setDrawerOpen(false);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                          isActive
                            ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                            : "text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                        } ${compact ? "justify-center px-2" : ""}`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!compact && <span className="truncate">{displayLabel}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );

  const sidebarWidthClass = sidebarCollapsed ? "lg:w-16" : "lg:w-[248px]";
  const contentOffsetClass = sidebarCollapsed ? "lg:pl-16" : "lg:pl-[248px]";

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[#2563EB] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Desktop Fixed Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-[#E2E8F0] bg-white transition-all lg:flex ${sidebarWidthClass}`}
      >
        <div className="flex h-[60px] items-center justify-between border-b border-[#E2E8F0] px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#2563EB] text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-[#0F172A]">
                  {PRODUCT_BRAND.displayName}
                </p>
                <p className="truncate text-[11px] text-[#64748B]">
                  {experienceMode === "business"
                    ? "Business Mode · No-Code"
                    : experienceMode === "builder"
                      ? "Builder Mode · Low-Code"
                      : "Developer Mode · Pro-Code"}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>
        {renderNavList(false, sidebarCollapsed)}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-[#E2E8F0] px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#2563EB] text-white">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-[#0F172A]">
                  {PRODUCT_BRAND.displayName}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setDrawerOpen(false)}
                className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(true, false)}
          </aside>
        </div>
      )}

      {/* Top Header Bar */}
      <header
        className={`sticky top-0 z-30 flex h-[60px] w-full items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur sm:px-6 ${contentOffsetClass}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
            className="inline-flex shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-[#F1F5F9] lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="hidden truncate font-medium text-[#64748B] sm:inline">{appTitle}</span>
            <span className="hidden text-[#CBD5E1] sm:inline">/</span>
            <span className="truncate font-semibold text-[#0F172A]">
              {experienceMode === "business" ? activeItem.businessLabel : activeItem.label}
            </span>
          </nav>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* Clearly labeled Workspace View Selector with descriptions & comparison */}
          {onChangeExperienceMode && (
            <WorkspaceViewSelector value={experienceMode} onChange={onChangeExperienceMode} />
          )}

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette"
            className="hidden h-9 items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#64748B] hover:border-[#CBD5E1] hover:text-[#0F172A] md:inline-flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Search...</span>
            <kbd className="rounded border border-[#E2E8F0] bg-white px-1 py-0.5 font-mono text-[10px] text-[#64748B]">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Open contextual help"
            title="Open contextual help and concept glossary"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#2563EB]" />
            <span className="hidden sm:inline">Help</span>
          </button>

          <span title={originRole} className="hidden xl:inline">
            {runtimeBadge}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className={`w-full transition-all ${contentOffsetClass}`}>
        <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
        <footer
          aria-label="Legal and attribution notices"
          className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-4 text-xs text-[#64748B] sm:px-6 lg:px-8"
        >
          <span>
            AgenticVaradhi · Copyright (c) 2026 Kotcherla Murali Krishna · Apache License 2.0
          </span>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="font-medium text-[#2563EB] underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
          >
            Legal &amp; Third-Party Notices
          </button>
        </footer>
      </main>

      {legalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-notices-title"
          onClick={() => setLegalOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 id="legal-notices-title" className="text-base font-bold text-[#0F172A]">
                  Legal Notices &amp; Third-Party Attribution
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  AgenticVaradhi — The Trusted Bridge for the Open Agentic Web (v0.1.0-rc.4)
                </p>
              </div>
              <button
                type="button"
                aria-label="Close legal notices"
                onClick={() => setLegalOpen(false)}
                className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#334155]">
              <section>
                <h3 className="font-semibold text-[#0F172A]">Copyright &amp; Main License</h3>
                <p className="mt-1">
                  Copyright (c) 2026 Kotcherla Murali Krishna. Original AgenticVaradhi source code,
                  documentation, SDKs, CLI, and platform modules are licensed under the{" "}
                  <strong>Apache License, Version 2.0</strong>.
                </p>
              </section>
              <section>
                <h3 className="font-semibold text-[#0F172A]">
                  Vendored Open Agentic Web Reference Runtime
                </h3>
                <p className="mt-1">
                  Includes the unmodified Cognizant AI Lab Open Agentic Web MVP Profile 0.3 browser
                  reference runtime (<code>public/runtime/</code>, commit{" "}
                  <code>a5efcf59148eebb7f37a97874532f9f6d03637df</code>), Copyright Cognizant AI
                  Lab, licensed under the Apache License, Version 2.0.
                </p>
              </section>
              <section>
                <h3 className="font-semibold text-[#0F172A]">Third-Party Open-Source Components</h3>
                <p className="mt-1">
                  Built with permissive open-source libraries including React, React DOM, Lucide
                  Icons, Tailwind CSS, TypeScript, and Vite (MIT, Apache-2.0, ISC, BSD-2/3-Clause;
                  zero GPL/AGPL dependencies). Full machine-readable attribution is provided in{" "}
                  <code>THIRD_PARTY_NOTICES.md</code>, <code>NOTICE</code>, and{" "}
                  <code>SBOM.json</code>.
                </p>
              </section>
              <section>
                <h3 className="font-semibold text-[#0F172A]">Trademarks &amp; Non-Endorsement</h3>
                <p className="mt-1">
                  Independent open-source submission; not endorsed by or affiliated with Cognizant
                  or any third-party vendor. No registered trademark is claimed; AgenticVaradhi has
                  no affiliation with unrelated third-party projects sharing similar names.
                </p>
              </section>
            </div>
            <div className="mt-5 flex justify-end border-t border-[#E2E8F0] pt-3">
              <button
                type="button"
                onClick={() => setLegalOpen(false)}
                className="rounded-md bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={AGENTICVARADHI_NAV_ITEMS.map((i) => ({
          id: i.id,
          label: experienceMode === "business" ? `${i.businessLabel} (${i.label})` : i.label,
          group: i.group,
          description: i.description,
        }))}
        onSelect={(id) => onSelectSection(id as NavSectionId)}
      />

      <ContextualHelpDrawer
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        activeView={experienceMode}
      />
    </div>
  );
}
