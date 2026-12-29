import { useMemo } from "react";
import {
  BarChart,
  Button,
  DataTable,
  LifecycleStepper,
  MetricCard,
  PageHeader,
  QuickActionCard,
  type NavSectionId,
} from "@agenticvaradhi/ui";
import {
  NODE_REGISTRY,
  ProjectWorkspaceStore,
  createBlankWorkflowGraph,
  createSixIndependentWorkflows,
  type WorkflowGraphModel,
} from "@agenticvaradhi/workflow-studio";
import { INDUSTRY_CONTEXT_PACKS } from "@agenticvaradhi/industry-packs";
import { ArrowRight, FilePlus2, FlaskConical, Sliders, Sparkles, Workflow } from "lucide-react";

export function BuilderDashboardPanel({
  capabilitiesCount,
  onOpenWorkflow,
  onNavigate,
}: {
  capabilitiesCount: number;
  onOpenWorkflow: (graph: WorkflowGraphModel) => void;
  onNavigate: (section: NavSectionId) => void;
}) {
  const store = useMemo(() => new ProjectWorkspaceStore(), []);
  const projects = store.listProjects();
  const savedWorkflows = store.listWorkflows();
  const independentWorkflows = useMemo(() => createSixIndependentWorkflows(), []);
  const executableNodes = NODE_REGISTRY.filter((n) => n.executionStatus === "executable").length;

  const workflowRows = [
    ...savedWorkflows.map((w) => ({
      id: `saved-${w.id}`,
      name: w.graph.name,
      source: `Saved draft · v${w.version}`,
      industry: w.graph.industry,
      nodes: w.graph.nodes.length,
      stateLabel: "Saved",
      graph: w.graph,
    })),
    ...independentWorkflows.map((w) => ({
      id: w.id,
      name: w.name,
      source: "Starter workflow",
      industry: w.industry,
      nodes: w.nodes.length,
      stateLabel: "Ready",
      graph: w,
    })),
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Builder Workspace"
        description="Design visual workflows, configure integrations, and test executable nodes across your projects."
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onOpenWorkflow(createBlankWorkflowGraph("Untitled Workflow"))}
            >
              <FilePlus2 className="h-3.5 w-3.5" /> Blank canvas
            </Button>
            <Button size="sm" variant="primary" onClick={() => onNavigate("workflow-studio")}>
              <Workflow className="h-3.5 w-3.5" /> Open Studio
            </Button>
          </>
        }
      />

      {/* Interactive 8-Stage Agent Lifecycle */}
      <LifecycleStepper activeStageId="design" onSelectStage={onNavigate} />

      {/* Colorful Quick-Action Grid */}
      <section aria-label="Quick actions" className="space-y-3">
        <h2 className="text-[14px] font-semibold text-[#0F172A]">What would you like to build today?</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <QuickActionCard
            accent="workflows"
            icon={Workflow}
            title="Build a workflow"
            description="Compose 36 executable nodes on the visual drag-and-drop canvas."
            actionLabel="Open Studio"
            onClick={() => onNavigate("workflow-studio")}
          />
          <QuickActionCard
            accent="aiAssistants"
            icon={Sparkles}
            title="Create an AI assistant"
            description="Generate declarative agents and governed MCP tools."
            actionLabel="Open API & MCP"
            onClick={() => onNavigate("dev-studio")}
          />
          <QuickActionCard
            accent="evaluation"
            icon={FlaskConical}
            title="Evaluate an agent"
            description="Run deterministic datasets, trace spans, and regression gates."
            actionLabel="Evaluation Studio"
            onClick={() => onNavigate("eval-studio")}
          />
          <QuickActionCard
            accent="simulation"
            icon={Sliders}
            title="Test in Scenario Lab"
            description="Simulate delays, outages, and budget caps with zero live calls."
            actionLabel="Open Scenario Lab"
            onClick={() => onNavigate("scenario-lab")}
          />
        </div>
      </section>

      {/* 4 Clean Compact KPI Cards (Zero badge noise) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Projects"
          value={projects.length}
          sublabel={`${savedWorkflows.length} saved workflow draft(s)`}
        />
        <MetricCard
          label="Executable nodes"
          value={`${executableNodes} / ${NODE_REGISTRY.length}`}
          sublabel="7 future nodes marked planned"
        />
        <MetricCard
          label="Industry packs"
          value={INDUSTRY_CONTEXT_PACKS.length}
          sublabel="3 functional · 17 starter packs"
        />
        <MetricCard
          label="Capabilities"
          value={capabilitiesCount}
          sublabel="Verified local & cross-origin ops"
        />
      </div>

      {/* Balanced 8 / 4 Operational Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-8">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[#0F172A]">Workflows</h2>
              <p className="text-[12px] text-[#64748B]">
                Open any saved project workflow or independent starter in the visual editor
              </p>
            </div>
          </div>
          <DataTable
            rows={workflowRows}
            pageSize={6}
            searchPlaceholder="Filter workflows..."
            columns={[
              {
                key: "name",
                header: "Workflow",
                sortable: true,
                sortValue: (r) => r.name,
                render: (r) => (
                  <div className="py-0.5">
                    <p className="text-[13px] font-medium text-[#0F172A]">{r.name}</p>
                    <p className="text-[11px] text-[#64748B]">{r.source}</p>
                  </div>
                ),
              },
              {
                key: "industry",
                header: "Domain",
                sortable: true,
                sortValue: (r) => r.industry,
                render: (r) => <span className="text-[13px] text-[#475569]">{r.industry}</span>,
              },
              {
                key: "nodes",
                header: "Steps",
                sortable: true,
                sortValue: (r) => r.nodes,
                render: (r) => <span className="font-mono text-[12px] text-[#0F172A]">{r.nodes}</span>,
              },
              {
                key: "state",
                header: "Status",
                render: (r) => (
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#15803D]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />
                    {r.stateLabel}
                  </span>
                ),
              },
              {
                key: "action",
                header: "",
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => onOpenWorkflow(r.graph)}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    Open <ArrowRight className="h-3 w-3" />
                  </button>
                ),
              },
            ]}
          />
        </div>

        <aside className="space-y-5 lg:col-span-4">
          <BarChart
            title="Studio readiness"
            unit="items"
            items={[
              { label: "Executable nodes", value: executableNodes },
              { label: "Industry packs", value: INDUSTRY_CONTEXT_PACKS.length },
              { label: "Context layers", value: 15 },
              { label: "Planned future nodes", value: NODE_REGISTRY.length - executableNodes },
            ]}
          />

          <div className="rounded-lg border border-[#E2E8F0] bg-white">
            <div className="border-b border-[#F1F5F9] px-4 py-3">
              <h3 className="text-[13px] font-semibold text-[#0F172A]">Build tools</h3>
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {[
                { label: "API & MCP Studio", hint: "Import OpenAPI 3.1 → governed MCP tools", route: "dev-studio" as NavSectionId },
                { label: "Context & Role Studio", hint: "15 context layers & role permissions", route: "context-studio" as NavSectionId },
                { label: "Agent Relationship Map", hint: "Inspect assistant & tool boundaries", route: "agent-topology" as NavSectionId },
              ].map((item) => (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-[#F8FAFC]"
                >
                  <div>
                    <p className="text-[13px] font-medium text-[#0F172A]">{item.label}</p>
                    <p className="text-[11px] text-[#64748B]">{item.hint}</p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
