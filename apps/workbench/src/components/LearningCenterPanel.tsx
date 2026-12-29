import { useMemo, useState } from "react";
import {
  Button,
  Card,
  PageHeader,
  SectionHeader,
  StatusIndicator,
  type NavSectionId,
} from "@agenticvaradhi/ui";
import { BUSINESS_TERMINOLOGY_REGISTRY } from "@agenticvaradhi/workflow-studio";

export function LearningCenterPanel({
  onNavigate,
}: {
  onNavigate: (section: NavSectionId) => void;
}) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<"business" | "builder" | "technical">("business");

  const filteredTerms = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BUSINESS_TERMINOLOGY_REGISTRY;
    return BUSINESS_TERMINOLOGY_REGISTRY.filter((t) =>
      `${t.businessLabel} ${t.technicalTerm} ${t.businessExplanation} ${t.technicalExplanation}`
        .toLowerCase()
        .includes(q)
    );
  }, [query]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guided Learning & Interactive Glossary"
        description="Understand AgenticVaradhi concepts at your chosen depth — Business, Builder, or Technical — without leaving the workspace."
        status={<StatusIndicator status="active" label="3-Level Help" />}
        actions={
          <Button size="sm" variant="primary" onClick={() => onNavigate("overview")}>
            Try Task Creator
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <SectionHeader title="1. Business Quickstart" subtitle="3 minutes" />
          <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
            Start in Business mode, describe a task in plain English, confirm your spending limit, and run a safe synthetic test with zero API keys.
          </p>
        </Card>
        <Card>
          <SectionHeader title="2. Visual Workflow Studio" subtitle="5 minutes" />
          <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
            Switch to Builder mode to add executable nodes, inspect Canvas vs Stages views, validate rules, and export canonical JSON.
          </p>
        </Card>
        <Card>
          <SectionHeader title="3. Troubleshooting States" subtitle="Zero-cost safety" />
          <p className="mt-2 text-[13px] leading-relaxed text-[#475569]">
            Seeing <strong>Rate Limited</strong> on OpenRouter? Zero-cost mode refuses paid fallback — use Rule-Based Execution or local Ollama.
          </p>
        </Card>
      </div>

      <Card ariaLabel="Three-level interactive glossary">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionHeader
            title={`Plain-Language Glossary (${filteredTerms.length})`}
            subtitle="Switch explanation depth at any time"
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Search glossary terms"
              placeholder="Search terms..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 w-52 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
            />
            <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5">
              {(["business", "builder", "technical"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevel(lvl)}
                  className={`rounded px-2.5 py-1 text-[12px] font-medium capitalize transition-colors ${
                    level === lvl ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 divide-y divide-[#F1F5F9]">
          {filteredTerms.map((term) => (
            <div key={term.technicalTerm} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-[#0F172A]">{term.businessLabel}</span>
                <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#64748B]">
                  {term.technicalTerm}
                </span>
              </div>
              <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[#475569]">
                {level === "business"
                  ? term.businessExplanation
                  : level === "builder"
                    ? term.builderExplanation
                    : term.technicalExplanation}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
