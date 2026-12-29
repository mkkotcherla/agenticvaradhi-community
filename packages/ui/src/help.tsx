import React, { useEffect, useState } from "react";
import {
  Briefcase,
  Check,
  ChevronDown,
  Code2,
  HelpCircle,
  Info,
  ShieldCheck,
  Workflow,
  X,
} from "lucide-react";
import type { ExperienceMode } from "./AppShell";

export interface WorkspaceViewMeta {
  id: ExperienceMode;
  label: string;
  tierLabel: string;
  audience: string;
  shortDescription: string;
  capabilities: string[];
  icon: React.ComponentType<{ className?: string }>;
}

export const WORKSPACE_VIEW_METADATA: Record<ExperienceMode, WorkspaceViewMeta> = {
  business: {
    id: "business",
    label: "Business",
    tierLabel: "No-Code",
    audience: "Business users & beginners",
    shortDescription:
      "Describe tasks in plain language, use ready-made templates, review approvals, and see clear business outcomes.",
    capabilities: [
      "Natural-language task creator",
      "Guided onboarding & templates",
      "Manager approvals & plain-language results",
    ],
    icon: Briefcase,
  },
  builder: {
    id: "builder",
    label: "Builder",
    tierLabel: "Low-Code",
    audience: "Workflow designers & app builders",
    shortDescription:
      "Design visual workflows, connect AI assistants and tools, configure rules, and test individual nodes.",
    capabilities: [
      "Visual drag-and-drop Workflow Studio",
      "API, MCP & Connector setup",
      "Context layers, roles & workflow testing",
    ],
    icon: Workflow,
  },
  developer: {
    id: "developer",
    label: "Developer",
    tierLabel: "Pro-Code",
    audience: "Software engineers & architects",
    shortDescription:
      "Inspect raw JSON schemas, cryptographic capability leases, protocol diagnostics, SDKs, CLI, and audit traces.",
    capabilities: [
      "Raw JSON, schemas & protocol manifests",
      "ECDSA P-256 identities & capability leases",
      "CLI, SDKs, conformance & technical traces",
    ],
    icon: Code2,
  },
};

export function WorkspaceViewSelector({
  value,
  onChange,
}: {
  value: ExperienceMode;
  onChange: (next: ExperienceMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const active = WORKSPACE_VIEW_METADATA[value];
  const ActiveIcon = active.icon;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setShowCompare(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ordered: WorkspaceViewMeta[] = [
    WORKSPACE_VIEW_METADATA.business,
    WORKSPACE_VIEW_METADATA.builder,
    WORKSPACE_VIEW_METADATA.developer,
  ];

  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Switch Workspace: ${active.label} (${active.tierLabel})`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-[#F8FAFC]"
      >
        <span className="hidden text-[11px] font-normal text-[#64748B] sm:inline">Switch Workspace:</span>
        <ActiveIcon className="h-3.5 w-3.5 text-[#2563EB]" />
        <span className="font-semibold">{active.label}</span>
        <span className="hidden rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8] md:inline">
          {active.tierLabel}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            aria-label="Switch Workspace"
            className="absolute right-0 z-50 mt-2 w-80 max-w-[92vw] rounded-lg border border-[#E2E8F0] bg-white p-2 shadow-lg"
          >
            <div className="border-b border-[#F1F5F9] px-2.5 pb-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#0F172A]">Switch Workspace</p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setShowCompare(true);
                  }}
                  className="text-[11px] font-medium text-[#2563EB] hover:underline"
                >
                  Compare all 3
                </button>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
                <span>Changes interface detail only — your project, workflows &amp; permissions stay identical.</span>
              </p>
            </div>

            <div className="mt-1.5 space-y-1">
              {ordered.map((opt) => {
                const Icon = opt.icon;
                const isSelected = opt.id === value;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-md border p-2.5 text-left transition-colors ${
                      isSelected
                        ? "border-[#BFDBFE] bg-[#EFF6FF]"
                        : "border-transparent hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                        isSelected ? "bg-[#2563EB] text-white" : "bg-[#F1F5F9] text-[#475569]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {opt.label}{" "}
                          <span className="font-normal text-[#64748B]">· {opt.tierLabel}</span>
                        </span>
                        {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />}
                      </div>
                      <p className="text-[11px] font-medium text-[#475569]">{opt.audience}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                        {opt.shortDescription}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Optional Comparison Modal */}
      {showCompare && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Compare Workspace Views"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
          onClick={() => setShowCompare(false)}
        >
          <div
            className="w-full max-w-3xl rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">Compare Workspace Views</h2>
                <p className="text-xs text-[#64748B]">
                  Switch anytime without losing your saved projects, workflows, or security policies.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close comparison dialog"
                onClick={() => setShowCompare(false)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {ordered.map((opt) => {
                const Icon = opt.icon;
                const isSelected = opt.id === value;
                return (
                  <div
                    key={opt.id}
                    className={`flex flex-col justify-between rounded-lg border p-4 ${
                      isSelected ? "border-[#2563EB] bg-[#EFF6FF]/40" : "border-[#E2E8F0] bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-[#2563EB]" />
                        <h3 className="text-sm font-semibold text-[#0F172A]">
                          {opt.label} ({opt.tierLabel})
                        </h3>
                      </div>
                      <p className="mt-1 text-xs font-medium text-[#475569]">{opt.audience}</p>
                      <p className="mt-2 text-xs text-[#64748B]">{opt.shortDescription}</p>
                      <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-[#334155]">
                        {opt.capabilities.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.id);
                        setShowCompare(false);
                      }}
                      className={`mt-4 w-full rounded-md px-3 py-1.5 text-xs font-semibold ${
                        isSelected
                          ? "bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]"
                          : "bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                      }`}
                    >
                      {isSelected ? "Current View" : `Switch to ${opt.label}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function HelpPopover({
  term,
  simple,
  practical,
  technical,
}: {
  term: string;
  simple: string;
  practical?: string;
  technical?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`What does ${term} mean?`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#2563EB]"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={`Help for ${term}`}
          className="absolute left-0 top-6 z-40 w-72 rounded-lg border border-[#E2E8F0] bg-white p-3 text-left text-xs shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#0F172A]">{term}</span>
            <button
              type="button"
              aria-label="Close help"
              onClick={() => setOpen(false)}
              className="text-[#64748B] hover:text-[#0F172A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1.5 text-[#334155]">{simple}</p>
          {practical && (
            <p className="mt-1.5 text-[11px] text-[#475569]">
              <strong>How to use it:</strong> {practical}
            </p>
          )}
          {technical && (
            <p className="mt-1.5 border-t border-[#F1F5F9] pt-1.5 font-mono text-[10px] text-[#64748B]">
              {technical}
            </p>
          )}
        </div>
      )}
    </span>
  );
}

export function ContextualHelpDrawer({
  open,
  onClose,
  activeView,
}: {
  open: boolean;
  onClose: () => void;
  activeView: ExperienceMode;
}) {
  if (!open) return null;
  const viewMeta = WORKSPACE_VIEW_METADATA[activeView];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Contextual help drawer"
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-96 max-w-[92vw] flex-col border-l border-[#E2E8F0] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#E2E8F0] px-5">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#2563EB]" />
            <h2 className="text-sm font-semibold text-[#0F172A]">Contextual Help &amp; Quick Guide</h2>
          </div>
          <button
            type="button"
            aria-label="Close help drawer"
            onClick={onClose}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3.5">
            <p className="font-semibold text-[#1D4ED8]">
              Current View: {viewMeta.label} ({viewMeta.tierLabel})
            </p>
            <p className="mt-1 text-[#334155]">{viewMeta.shortDescription}</p>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-[#0F172A]">Key Concepts at a Glance</p>
            <dl className="space-y-2 text-[#475569]">
              <div className="rounded-md border border-[#E2E8F0] p-2.5">
                <dt className="font-semibold text-[#0F172A]">Temporary Permission (Capability Lease)</dt>
                <dd className="mt-0.5">A short-lived, cryptographically signed pass limiting an AI assistant to one specific approved action.</dd>
              </div>
              <div className="rounded-md border border-[#E2E8F0] p-2.5">
                <dt className="font-semibold text-[#0F172A]">BYOK (Bring Your Own Key)</dt>
                <dd className="mt-0.5">Connect your own free OpenRouter, Mozilla Otari, or local Ollama model. Keys stay in your browser and are never stored in exported workflows.</dd>
              </div>
              <div className="rounded-md border border-[#E2E8F0] p-2.5">
                <dt className="font-semibold text-[#0F172A]">MCP (Model Context Protocol)</dt>
                <dd className="mt-0.5">Open standard for connecting AI assistants to structured tools, APIs, and data sources with explicit permission checks.</dd>
              </div>
              <div className="rounded-md border border-[#E2E8F0] p-2.5">
                <dt className="font-semibold text-[#0F172A]">Rule-Based Execution</dt>
                <dd className="mt-0.5">Runs workflows deterministically with zero paid API keys whenever an external cloud AI model is unavailable or rate limited.</dd>
              </div>
            </dl>
          </div>
        </div>
      </aside>
    </div>
  );
}
