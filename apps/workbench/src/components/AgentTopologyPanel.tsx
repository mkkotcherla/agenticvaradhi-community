import { useState } from "react";
import {
  Card,
  PageHeader,
  SectionHeader,
  StatusIndicator,
  type OperationalStatus,
} from "@agenticvaradhi/ui";

interface TopologyNode {
  id: string;
  name: string;
  role: "Supervisor" | "Specialist" | "External Partner" | "Connected Tool" | "Context Source";
  status: OperationalStatus;
  boundary: string;
  description: string;
  x: number;
  y: number;
}

interface TopologyLink {
  from: string;
  to: string;
  label: string;
  kind: "configured" | "observed" | "blocked" | "simulated";
}

const TOPOLOGY_NODES: TopologyNode[] = [
  {
    id: "sup",
    name: "Task Coordinator",
    role: "Supervisor",
    status: "active",
    boundary: "Origin A · Workspace",
    description: "Plans workflow steps, resolves scoped context, and delegates least-privilege leases.",
    x: 40,
    y: 120,
  },
  {
    id: "ctx",
    name: "15-Layer Context Engine",
    role: "Context Source",
    status: "active",
    boundary: "Origin A · Internal",
    description: "Enforces selective disclosure so private organizational fields never cross origin boundaries.",
    x: 40,
    y: 260,
  },
  {
    id: "pol",
    name: "Safety & Budget Guard",
    role: "Specialist",
    status: "active",
    boundary: "Origin A · Deterministic",
    description: "Evaluates 19-dimension business policies, spending limits, and prompt-injection checks.",
    x: 310,
    y: 48,
  },
  {
    id: "mcp",
    name: "Governed MCP Server",
    role: "Connected Tool",
    status: "active",
    boundary: "Local Synthetic API",
    description: "Executes OpenAPI 3.1 endpoints converted to JSON-RPC 2.0 MCP tools with lease verification.",
    x: 310,
    y: 185,
  },
  {
    id: "tvs",
    name: "Trust Verification Service",
    role: "External Partner",
    status: "connected",
    boundary: "Origin B · Verifier",
    description: "Independently verifies ECDSA P-256 signatures, audience bindings, and single-use nonces.",
    x: 595,
    y: 72,
  },
  {
    id: "pfn",
    name: "Partner Fulfillment Network",
    role: "External Partner",
    status: "configured",
    boundary: "Origin C · SDK Partner",
    description: "Configured fallback fulfillment partner activated during ACLR recovery.",
    x: 595,
    y: 192,
  },
  {
    id: "rogue",
    name: "Rogue Deals (Synthetic)",
    role: "External Partner",
    status: "blocked",
    boundary: "Quarantined External",
    description: "Simulated adversarial supplier blocked and quarantined after attempting a ₹250,000 injection.",
    x: 595,
    y: 306,
  },
];

const TOPOLOGY_LINKS: TopologyLink[] = [
  { from: "sup", to: "ctx", label: "Selective context (private hidden)", kind: "observed" },
  { from: "sup", to: "pol", label: "Spending limit & safety rules", kind: "observed" },
  { from: "sup", to: "mcp", label: "Signed capability lease", kind: "observed" },
  { from: "pol", to: "tvs", label: "Cross-origin verification", kind: "configured" },
  { from: "mcp", to: "pfn", label: "ACLR recovery fallback", kind: "configured" },
  { from: "pol", to: "rogue", label: "Blocked ₹250k injection", kind: "blocked" },
];

export function AgentTopologyPanel({ hasObservedRun }: { hasObservedRun: boolean }) {
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string>("sup");
  const nodeMap = new Map(TOPOLOGY_NODES.map((n) => [n.id, n]));

  const visibleNodes = TOPOLOGY_NODES.filter(
    (n) => roleFilter === "all" || n.role === roleFilter
  );
  const selectedNode = nodeMap.get(selectedId) ?? TOPOLOGY_NODES[0];
  const relatedLinks = TOPOLOGY_LINKS.filter(
    (l) => l.from === selectedNode.id || l.to === selectedNode.id
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agent Relationship & Permission Map"
        description="Inspect how assistants, connected tools, context sources, and external partner services interact across explicit trust boundaries."
        status={
          <StatusIndicator
            status={hasObservedRun ? "active" : "configured"}
            label={hasObservedRun ? "Configured + Observed" : "Configured Topology"}
          />
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card ariaLabel="Agent topology diagram">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionHeader
                title="Communication & Trust Graph"
                subtitle="Select any node to inspect its permissions and connections"
              />
              <div className="flex flex-wrap gap-1.5">
                {["all", "Supervisor", "Specialist", "External Partner", "Connected Tool", "Context Source"].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      roleFilter === r
                        ? "bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#BFDBFE]"
                        : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    {r === "all" ? "All" : r}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-[12px] text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-[#2563EB]" /> Observed / Active
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#64748B]" /> Configured Backup
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-[#B91C1C]" /> Blocked / Simulated Threat
              </span>
            </div>

            <div className="mt-3 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <svg
                viewBox="0 0 830 380"
                className="h-auto w-full min-w-[640px]"
                role="img"
                aria-label="Multi-agent communication and permission boundary topology"
              >
                <defs>
                  <marker id="arrow-blue" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
                  </marker>
                  <marker id="arrow-slate" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
                  </marker>
                  <marker id="arrow-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#B91C1C" />
                  </marker>
                </defs>

                {TOPOLOGY_LINKS.map((l, idx) => {
                  const a = nodeMap.get(l.from)!;
                  const b = nodeMap.get(l.to)!;
                  const stroke =
                    l.kind === "blocked" ? "#B91C1C" : l.kind === "observed" ? "#2563EB" : "#64748B";
                  const marker =
                    l.kind === "blocked"
                      ? "url(#arrow-red)"
                      : l.kind === "observed"
                        ? "url(#arrow-blue)"
                        : "url(#arrow-slate)";
                  const dash = l.kind === "configured" ? "6 4" : undefined;
                  return (
                    <g key={idx}>
                      <line
                        x1={a.x + 190}
                        y1={a.y + 28}
                        x2={b.x - 4}
                        y2={b.y + 28}
                        stroke={stroke}
                        strokeWidth={1.75}
                        strokeDasharray={dash}
                        markerEnd={marker}
                      />
                      <text
                        x={(a.x + 190 + b.x) / 2}
                        y={(a.y + b.y) / 2 + 21}
                        textAnchor="middle"
                        fontSize="10"
                        fill={stroke}
                      >
                        {l.label}
                      </text>
                    </g>
                  );
                })}

                {visibleNodes.map((n) => {
                  const isSelected = n.id === selectedNode.id;
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x}, ${n.y})`}
                      onClick={() => setSelectedId(n.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        width={190}
                        height={56}
                        rx={8}
                        fill="#FFFFFF"
                        stroke={
                          isSelected
                            ? "#2563EB"
                            : n.status === "blocked"
                              ? "#FECACA"
                              : "#CBD5E1"
                        }
                        strokeWidth={isSelected ? 2 : 1.25}
                      />
                      <text x={12} y={22} fontSize="12" fontWeight="600" fill="#0F172A">
                        {n.name}
                      </text>
                      <text x={12} y={39} fontSize="10" fill="#64748B">
                        {n.role} · {n.boundary}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card ariaLabel="Selected entity inspector">
            <SectionHeader title={selectedNode.name} subtitle={selectedNode.boundary} />
            <div className="mt-3 space-y-4 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Role</span>
                <span className="font-medium text-[#0F172A]">{selectedNode.role}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Status</span>
                <StatusIndicator status={selectedNode.status} />
              </div>
              <p className="leading-relaxed text-[#475569]">{selectedNode.description}</p>

              <div className="border-t border-[#F1F5F9] pt-3">
                <p className="text-[12px] font-semibold text-[#0F172A]">
                  Relationships ({relatedLinks.length})
                </p>
                <ul className="mt-2 divide-y divide-[#F1F5F9] text-[12px]">
                  {relatedLinks.map((l, idx) => (
                    <li key={idx} className="py-2">
                      <p className="font-medium text-[#0F172A]">
                        {nodeMap.get(l.from)?.name} → {nodeMap.get(l.to)?.name}
                      </p>
                      <p className="text-[#64748B]">
                        {l.label} ({l.kind})
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Accessible Table View */}
      <Card ariaLabel="Entity relationship directory">
        <SectionHeader title="Trust Boundary Directory" subtitle="Complete list of registered entities" />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#E2E8F0] text-[12px] text-[#64748B]">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Entity</th>
                <th className="py-2.5 pr-4 font-medium">Role</th>
                <th className="py-2.5 pr-4 font-medium">Trust Boundary</th>
                <th className="py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {visibleNodes.map((n) => (
                <tr
                  key={n.id}
                  onClick={() => setSelectedId(n.id)}
                  className="cursor-pointer hover:bg-[#F8FAFC]"
                >
                  <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{n.name}</td>
                  <td className="py-2.5 pr-4 text-[#475569]">{n.role}</td>
                  <td className="py-2.5 pr-4 text-[#64748B]">{n.boundary}</td>
                  <td className="py-2.5">
                    <StatusIndicator status={n.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
