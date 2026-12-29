import { useState } from "react";
import { Radar } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import type {
  CapabilityDefinition,
  CapabilityRiskLevel,
  OperationEffect,
} from "@agenticvaradhi/capability-contracts";

export function CapabilityRegistryPanel({
  capabilities,
  onToggleActive,
  onDiscoverOriginB,
  discoveryStatus,
}: {
  capabilities: CapabilityDefinition[];
  onToggleActive: (id: string, active: boolean) => void;
  onDiscoverOriginB: () => Promise<void>;
  discoveryStatus: string | null;
}) {
  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState<CapabilityRiskLevel | "all">("all");
  const [effectFilter, setEffectFilter] = useState<OperationEffect | "all">("all");

  const filtered = capabilities.filter((cap) => {
    if (riskFilter !== "all" && cap.risk !== riskFilter) return false;
    if (effectFilter !== "all" && !cap.operations.some((o) => o.effect === effectFilter)) return false;
    if (query.trim()) {
      const hay = `${cap.id} ${cap.title} ${cap.description} ${cap.operations.map((o) => o.name).join(" ")}`.toLowerCase();
      if (!hay.includes(query.trim().toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <Card ariaLabel="Capability search and discovery">
        <SectionHeader
          title="Filter & Cross-Origin Discovery"
          subtitle="Executable synthetic capabilities with explicit operation schemas, risk tiers, and origin restrictions."
          action={
            <Button variant="primary" size="sm" onClick={onDiscoverOriginB}>
              <Radar className="h-3.5 w-3.5" /> Discover on Origin B
            </Button>
          }
        />
        {discoveryStatus && (
          <p className="mt-2 text-[12px] font-medium text-[#15803D]">{discoveryStatus}</p>
        )}

        <div className="mt-4 grid max-w-4xl gap-3 sm:grid-cols-3">
          <input
            aria-label="Search capabilities"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ID, title, or operation..."
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          />
          <select
            aria-label="Filter by risk"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as CapabilityRiskLevel | "all")}
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Risk Levels</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <select
            aria-label="Filter by operation effect"
            value={effectFilter}
            onChange={(e) => setEffectFilter(e.target.value as OperationEffect | "all")}
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="all">All Effects</option>
            <option value="read">Read-Only</option>
            <option value="write">State-Changing (Write)</option>
            <option value="irreversible">Irreversible</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching capabilities"
          description="Adjust your search or filter criteria."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((cap) => (
            <Card key={cap.id} ariaLabel={cap.title}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold text-[#0F172A]">{cap.title}</h3>
                  <p className="font-mono text-[12px] text-[#1D4ED8]">
                    {cap.id} · v{cap.version}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusIndicator
                    status={
                      cap.risk === "critical" || cap.risk === "high"
                        ? "failed"
                        : cap.risk === "medium"
                          ? "degraded"
                          : "active"
                    }
                    label={cap.risk}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onToggleActive(cap.id, !cap.active)}
                  >
                    {cap.active ? "Active" : "Inactive"}
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-[13px] text-[#475569]">{cap.description}</p>
              <dl className="mt-3 space-y-1 text-[12px] text-[#64748B]">
                <div>
                  Owner Origin: <span className="font-mono text-[#0F172A]">{cap.ownerOrigin}</span>
                </div>
                <div>
                  Allowed Resources:{" "}
                  <span className="font-mono text-[#0F172A]">
                    {cap.allowedResourcePrefixes.join(", ")}
                  </span>
                </div>
                <div>
                  Max TTL: <span className="font-mono text-[#0F172A]">{cap.maxTtlSeconds}s</span> ·
                  Max Invocations:{" "}
                  <span className="font-mono text-[#0F172A]">{cap.maxInvocationsCap}</span>
                </div>
              </dl>
              <div className="mt-4 border-t border-[#F1F5F9] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Operations
                </p>
                <ul className="mt-2 divide-y divide-[#F1F5F9]">
                  {cap.operations.map((op) => (
                    <li key={op.name} className="flex items-center justify-between py-1.5 text-[12px]">
                      <span className="font-mono text-[#0F172A]">{op.name}</span>
                      <StatusIndicator
                        status={
                          op.effect === "read"
                            ? "active"
                            : op.effect === "write"
                              ? "configured"
                              : "failed"
                        }
                        label={op.effect}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
