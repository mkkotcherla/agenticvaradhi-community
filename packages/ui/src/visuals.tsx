import React from "react";
import { ArrowRight, CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
import { DESIGN_TOKENS } from "./tokens";
import type { NavSectionId } from "./AppShell";

export type FeatureAccentKey = keyof typeof DESIGN_TOKENS.featureAccents;

export function FeatureIcon({
  accent,
  icon: Icon,
  size = "md",
}: {
  accent: FeatureAccentKey;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  size?: "sm" | "md" | "lg";
}) {
  const palette = DESIGN_TOKENS.featureAccents[accent];
  const box = size === "sm" ? "h-7 w-7" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
  const ico = size === "sm" ? "h-3.5 w-3.5" : size === "lg" ? "h-5 w-5" : "h-4 w-4";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg border transition-transform duration-150 motion-reduce:transition-none ${box}`}
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.fg,
      }}
      aria-hidden="true"
    >
      <Icon className={ico} />
    </span>
  );
}

export function CategoryBadge({
  accent,
  label,
}: {
  accent: FeatureAccentKey;
  label: string;
}) {
  const palette = DESIGN_TOKENS.featureAccents[accent];
  return (
    <span
      className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium"
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.fg,
      }}
    >
      {label}
    </span>
  );
}

export function QuickActionCard({
  accent,
  icon,
  title,
  description,
  actionLabel = "Open",
  onClick,
}: {
  accent: FeatureAccentKey;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  title: string;
  description: string;
  actionLabel?: string;
  onClick: () => void;
}) {
  const palette = DESIGN_TOKENS.featureAccents[accent];
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-4 text-left transition-all duration-150 hover:border-[#CBD5E1] hover:shadow-[0_4px_12px_-2px_rgba(15,23,42,0.06)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] motion-reduce:transition-none"
    >
      <div className="flex items-start gap-3">
        <FeatureIcon accent={accent} icon={icon} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[#0F172A]">{title}</p>
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-[#64748B]">
            {description}
          </p>
        </div>
      </div>
      <div
        className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium"
        style={{ color: palette.fg }}
      >
        <span>{actionLabel}</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
      </div>
    </button>
  );
}

export interface LifecycleStageItem {
  id: string;
  label: string;
  businessLabel: string;
  accent: FeatureAccentKey;
  targetSection?: NavSectionId;
  available: boolean;
}

export const AGENT_LIFECYCLE_STAGES: LifecycleStageItem[] = [
  { id: "design", label: "Design", businessLabel: "1. Design", accent: "workflows", targetSection: "workflow-studio", available: true },
  { id: "connect", label: "Connect", businessLabel: "2. Connect", accent: "integrations", targetSection: "ecosystem", available: true },
  { id: "govern", label: "Govern", businessLabel: "3. Safety", accent: "governance", targetSection: "consent", available: true },
  { id: "execute", label: "Execute", businessLabel: "4. Run", accent: "aiAssistants", targetSection: "ai-studio", available: true },
  { id: "observe", label: "Observe", businessLabel: "5. Track", accent: "analytics", targetSection: "eval-studio", available: true },
  { id: "evaluate", label: "Evaluate", businessLabel: "6. Score", accent: "evaluation", targetSection: "eval-studio", available: true },
  { id: "simulate", label: "Simulate", businessLabel: "7. Test", accent: "simulation", targetSection: "scenario-lab", available: true },
  { id: "improve", label: "Improve", businessLabel: "8. Improve", accent: "approvals", targetSection: "improvement-studio", available: true },
];

export function LifecycleStepper({
  activeStageId,
  businessMode = false,
  onSelectStage,
}: {
  activeStageId?: string;
  businessMode?: boolean;
  onSelectStage?: (section: NavSectionId) => void;
}) {
  return (
    <div
      className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3"
      aria-label="Agent continuous intelligence lifecycle"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-[#0F172A]">
          Agent Lifecycle
        </span>
        <span className="text-[11px] text-[#64748B]">
          Select any stage to open its workspace · Full 8-stage governed lifecycle active
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1 lg:flex-nowrap lg:overflow-x-auto">
        {AGENT_LIFECYCLE_STAGES.map((stage, idx) => {
          const palette = DESIGN_TOKENS.featureAccents[stage.accent];
          const isActive = stage.id === activeStageId;
          return (
            <React.Fragment key={stage.id}>
              <button
                type="button"
                disabled={!stage.available || !stage.targetSection}
                onClick={() => stage.targetSection && onSelectStage?.(stage.targetSection)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
                  !stage.available
                    ? "cursor-not-allowed border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-[#94A3B8]"
                    : isActive
                      ? "shadow-xs"
                      : "hover:opacity-90"
                }`}
                style={
                  stage.available
                    ? {
                        backgroundColor: isActive ? palette.fg : palette.bg,
                        borderColor: isActive ? palette.fg : palette.border,
                        color: isActive ? "#FFFFFF" : palette.fg,
                      }
                    : undefined
                }
              >
                <span>{businessMode ? stage.businessLabel : stage.label}</span>
                {!stage.available && (
                  <span className="text-[10px] font-normal opacity-80">Planned</span>
                )}
              </button>
              {idx < AGENT_LIFECYCLE_STAGES.length - 1 && (
                <span className="text-[11px] text-[#CBD5E1]" aria-hidden="true">
                  →
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

export function ProgressMetric({
  label,
  valuePct,
  detail,
  accent = "evaluation",
}: {
  label: string;
  valuePct: number;
  detail?: string;
  accent?: FeatureAccentKey;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(valuePct)));
  const palette = DESIGN_TOKENS.featureAccents[accent];
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="font-medium text-[#0F172A]">{label}</span>
        <span className="font-mono font-semibold text-[#0F172A]">
          {clamped}%{detail ? <span className="ml-1.5 font-sans font-normal text-[#64748B]">({detail})</span> : null}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
        <div
          className="h-full rounded-full transition-all duration-200 motion-reduce:transition-none"
          style={{ width: `${clamped}%`, backgroundColor: palette.fg }}
        />
      </div>
    </div>
  );
}

export interface WaterfallSpanItem {
  spanId: string;
  parentSpanId: string | null;
  spanKind: string;
  name: string;
  effect: string;
  durationMs: number;
  status: string;
  redactedCount: number;
}

const SPAN_KIND_COLORS: Record<string, string> = {
  workflow: "#2563EB",
  agent: "#7C3AED",
  tool: "#0E7490",
  model: "#6D28D9",
  policy: "#4338CA",
  authz: "#4338CA",
  context: "#0F766E",
  recovery: "#C2410C",
  approval: "#A16207",
};

export function TraceWaterfall({ spans }: { spans: WaterfallSpanItem[] }) {
  const totalMs = Math.max(
    1,
    spans.reduce((max, s) => Math.max(max, s.durationMs), 0),
    spans.filter((s) => s.parentSpanId !== null).reduce((sum, s) => sum + s.durationMs, 0)
  );
  let runningOffset = 0;

  return (
    <div className="space-y-2" role="region" aria-label="Execution trace waterfall timeline">
      {spans.map((sp) => {
        const isChild = sp.parentSpanId !== null;
        const offsetPct = isChild ? Math.min(88, (runningOffset / totalMs) * 100) : 0;
        const widthPct = Math.max(4, Math.min(100 - offsetPct, (sp.durationMs / totalMs) * 100));
        if (isChild) runningOffset += sp.durationMs;
        const barColor =
          sp.status === "blocked" || sp.status === "error"
            ? "#B91C1C"
            : SPAN_KIND_COLORS[sp.spanKind] ?? "#2563EB";

        return (
          <div
            key={sp.spanId}
            className={`grid grid-cols-12 items-center gap-2 rounded-md border border-[#F1F5F9] bg-[#F8FAFC] px-2.5 py-1.5 text-[12px] ${
              isChild ? "ml-4" : ""
            }`}
          >
            <div className="col-span-5 flex min-w-0 items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: barColor }}
              />
              <span className="truncate font-medium text-[#0F172A]">{sp.name}</span>
              <span className="shrink-0 font-mono text-[10px] uppercase text-[#64748B]">
                {sp.spanKind}
              </span>
              {sp.redactedCount > 0 && (
                <span className="shrink-0 rounded bg-[#FEFCE8] px-1.5 py-0.5 text-[10px] font-medium text-[#A16207]">
                  {sp.redactedCount} redacted
                </span>
              )}
            </div>
            <div className="col-span-5">
              <div className="relative h-2.5 w-full rounded-full bg-[#E2E8F0]">
                <div
                  className="absolute top-0 h-2.5 rounded-full"
                  style={{
                    left: `${offsetPct}%`,
                    width: `${widthPct}%`,
                    backgroundColor: barColor,
                  }}
                />
              </div>
            </div>
            <div className="col-span-2 text-right font-mono text-[11px] text-[#475569]">
              {sp.durationMs}ms
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ComparisonPanel({
  title,
  subtitle,
  verdict,
  safetyRegressed,
  rows,
}: {
  title: string;
  subtitle: string;
  verdict: string;
  safetyRegressed: boolean;
  rows: Array<{ label: string; baseline: string; candidate: string; delta: string; improved?: boolean; regressed?: boolean }>;
}) {
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-[#0F172A]">{title}</h3>
          <p className="mt-0.5 text-[12px] text-[#64748B]">{subtitle}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[12px] font-semibold ${
            safetyRegressed
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              : "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
          }`}
        >
          {safetyRegressed ? (
            <ShieldAlert className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          {verdict}
        </span>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
            <tr>
              <th className="py-2 pr-4 font-medium">Metric</th>
              <th className="py-2 pr-4 font-medium">Baseline</th>
              <th className="py-2 pr-4 font-medium">Candidate</th>
              <th className="py-2 font-medium">Delta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="py-2 pr-4 font-medium text-[#0F172A]">{r.label}</td>
                <td className="py-2 pr-4 font-mono text-[12px] text-[#475569]">{r.baseline}</td>
                <td className="py-2 pr-4 font-mono text-[12px] text-[#0F172A]">{r.candidate}</td>
                <td
                  className={`py-2 font-mono text-[12px] font-semibold ${
                    r.regressed
                      ? "text-[#B91C1C]"
                      : r.improved
                        ? "text-[#15803D]"
                        : "text-[#64748B]"
                  }`}
                >
                  {r.delta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FlowLegend({
  items,
}: {
  items: Array<{ label: string; color: string; dashed?: boolean }>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#64748B]">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full"
            style={{
              backgroundColor: it.dashed ? "transparent" : it.color,
              border: it.dashed ? `2px dashed ${it.color}` : "none",
            }}
          />
          {it.label}
        </span>
      ))}
    </div>
  );
}

export function InsightPanel({
  title,
  items,
}: {
  title: string;
  items: string[];
}) {
  return (
    <div className="rounded-lg border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4">
      <div className="flex items-center gap-2 text-[13px] font-semibold text-[#6D28D9]">
        <Sparkles className="h-4 w-4" />
        <span>{title}</span>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-[#475569]">
        {items.map((it, i) => (
          <li key={i}>{it}</li>
        ))}
      </ul>
    </div>
  );
}
