import { useMemo, useState } from "react";
import {
  Briefcase,
  Cpu,
  HeartPulse,
  Factory,
  Truck,
  ShieldCheck,
  Headphones,
  Building2,
  Star,
  LayoutGrid,
  List,
  ArrowRight,
} from "lucide-react";
import {
  Button,
  CategoryBadge,
  FeatureIcon,
  PageHeader,
  StatusIndicator,
  type FeatureAccentKey,
} from "@agenticvaradhi/ui";
import { INDUSTRY_CONTEXT_PACKS } from "@agenticvaradhi/industry-packs";
import {
  createItOpsStarterGraph,
  createProcurementStarterGraph,
  type WorkflowGraphModel,
} from "@agenticvaradhi/workflow-studio";

const FAV_KEY = "agenticvaradhi.templateFavorites.v1";

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function getPackVisual(packId: string): {
  accent: FeatureAccentKey;
  icon: typeof Briefcase;
} {
  if (packId.includes("procurement") || packId.includes("ecommerce")) {
    return { accent: "workflows", icon: Briefcase };
  }
  if (packId.includes("it-operations") || packId.includes("telecom")) {
    return { accent: "integrations", icon: Cpu };
  }
  if (packId.includes("healthcare")) {
    return { accent: "evaluation", icon: HeartPulse };
  }
  if (packId.includes("manufacturing") || packId.includes("construction")) {
    return { accent: "simulation", icon: Factory };
  }
  if (packId.includes("logistics") || packId.includes("supply")) {
    return { accent: "knowledge", icon: Truck };
  }
  if (packId.includes("customer")) {
    return { accent: "aiAssistants", icon: Headphones };
  }
  if (packId.includes("government") || packId.includes("finance") || packId.includes("legal")) {
    return { accent: "governance", icon: ShieldCheck };
  }
  return { accent: "analytics", icon: Building2 };
}

export function TemplateMarketplacePanel({
  onSelectTemplateGraph,
}: {
  onSelectTemplateGraph: (graph: WorkflowGraphModel) => void;
}) {
  const [query, setQuery] = useState("");
  const [maturityFilter, setMaturityFilter] = useState<
    "all" | "functional-e2e" | "template-only" | "favorites"
  >("all");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);

  function toggleFavorite(packId: string) {
    setFavorites((prev) => {
      const next = prev.includes(packId) ? prev.filter((id) => id !== packId) : [...prev, packId];
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INDUSTRY_CONTEXT_PACKS.filter((pack) => {
      if (maturityFilter === "favorites" && !favorites.includes(pack.packId)) return false;
      if (
        (maturityFilter === "functional-e2e" || maturityFilter === "template-only") &&
        pack.implementationStatus !== maturityFilter
      ) {
        return false;
      }
      if (!q) return true;
      return `${pack.industry} ${pack.packId} ${pack.roles.join(" ")} ${pack.terminology.join(" ")} ${pack.departments.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [query, maturityFilter, favorites]);

  function buildGraphForPack(packId: string, industry: string): WorkflowGraphModel {
    if (packId === "pack-it-operations") return createItOpsStarterGraph();
    const base = createProcurementStarterGraph(
      `Run ${industry} workflow with safety rules and manager approval.`,
      80000
    );
    return {
      ...base,
      id: `wf-${packId}`,
      name: `${industry} Workflow`,
      industry,
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Industry Template Marketplace"
        description="Browse 20 reusable industry context packs and starter workflows. Executable synthetic demonstrations are explicitly separated from starter templates."
        status={<StatusIndicator status="active" label={`${INDUSTRY_CONTEXT_PACKS.length} Packs`} />}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          aria-label="Search industry templates"
          placeholder="Search procurement, IT operations, healthcare, logistics..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 w-full max-w-md rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5">
            {(["all", "functional-e2e", "template-only", "favorites"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setMaturityFilter(f)}
                className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  maturityFilter === f
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {f === "all"
                  ? "All (20)"
                  : f === "functional-e2e"
                    ? "Ready to Run (3)"
                    : f === "template-only"
                      ? "Starters (17)"
                      : `Favorites (${favorites.length})`}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setLayout("grid")}
              className={`rounded p-1.5 ${layout === "grid" ? "bg-[#EFF6FF] text-[#2563EB]" : "text-[#64748B]"}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="List view"
              onClick={() => setLayout("list")}
              className={`rounded p-1.5 ${layout === "list" ? "bg-[#EFF6FF] text-[#2563EB]" : "text-[#64748B]"}`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <p className="text-[12px] text-[#64748B]">
        Industry packs use synthetic business data and do not claim formal HIPAA, PCI-DSS, SOC 2, or regulatory certification.
      </p>

      <div
        className={
          layout === "grid"
            ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            : "divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white"
        }
      >
        {filtered.map((pack) => {
          const isFunctional = pack.implementationStatus === "functional-e2e";
          const isFav = favorites.includes(pack.packId);
          const vis = getPackVisual(pack.packId);

          if (layout === "list") {
            return (
              <div
                key={pack.packId}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#F8FAFC]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <FeatureIcon accent={vis.accent} icon={vis.icon} size="md" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-[#0F172A]">{pack.industry}</span>
                      <CategoryBadge
                        accent={isFunctional ? "evaluation" : "workflows"}
                        label={isFunctional ? "Ready · Synthetic" : "Template Only"}
                      />
                    </div>
                    <p className="mt-0.5 text-[12px] text-[#64748B]">
                      {pack.requiredContextTypes.length} context layers · Roles: {pack.roles.slice(0, 3).join(", ")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={isFav ? `Remove ${pack.industry} from favorites` : `Favorite ${pack.industry}`}
                    onClick={() => toggleFavorite(pack.packId)}
                    className="rounded p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
                  >
                    <Star className={`h-4 w-4 ${isFav ? "fill-[#F59E0B] text-[#F59E0B]" : ""}`} />
                  </button>
                  <Button
                    size="sm"
                    variant={isFunctional ? "primary" : "secondary"}
                    onClick={() =>
                      onSelectTemplateGraph(buildGraphForPack(pack.packId, pack.industry))
                    }
                  >
                    Use Template
                  </Button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={pack.packId}
              className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-4 transition-all duration-150 hover:border-[#CBD5E1] hover:shadow-[0_4px_12px_-2px_rgba(15,23,42,0.06)] motion-reduce:transition-none"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <FeatureIcon accent={vis.accent} icon={vis.icon} size="md" />
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#0F172A]">{pack.industry}</h3>
                      <p className="text-[11px] text-[#64748B]">
                        {pack.requiredContextTypes.length} context layers · Max {pack.maxDataSensitivity}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={isFav ? `Remove ${pack.industry} from favorites` : `Favorite ${pack.industry}`}
                    onClick={() => toggleFavorite(pack.packId)}
                    className="rounded p-1 text-[#94A3B8] hover:text-[#F59E0B]"
                  >
                    <Star className={`h-4 w-4 ${isFav ? "fill-[#F59E0B] text-[#F59E0B]" : ""}`} />
                  </button>
                </div>

                <p className="mt-3 text-[12px] leading-relaxed text-[#475569]">
                  Roles: {pack.roles.slice(0, 3).join(", ")}. Recovery: {pack.recoveryStrategy}.
                </p>

                {/* Mini visual workflow flow preview */}
                <div className="mt-3 flex items-center gap-1 text-[11px] text-[#64748B]">
                  <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 border border-[#E2E8F0]">Context</span>
                  <span>→</span>
                  <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 border border-[#E2E8F0]">Policy</span>
                  <span>→</span>
                  <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 border border-[#E2E8F0]">
                    {pack.approvalRequiredForSensitiveOps ? "Approval" : "Execute"}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
                <CategoryBadge
                  accent={isFunctional ? "evaluation" : "workflows"}
                  label={isFunctional ? "Ready · Synthetic" : "Template Only"}
                />
                <Button
                  size="sm"
                  variant={isFunctional ? "primary" : "secondary"}
                  onClick={() =>
                    onSelectTemplateGraph(buildGraphForPack(pack.packId, pack.industry))
                  }
                >
                  Use <ArrowRight className="h-3 w-3" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
