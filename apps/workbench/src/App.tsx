import { useEffect, useRef, useState } from "react";
import {
  AGENTICVARADHI_NAV_ITEMS,
  AppShell,
  BarChart,
  Button,
  Card,
  CodeBlock,
  DataTable,
  DesignSystemCatalogue,
  EmptyState,
  ErrorBanner,
  LEGACY_ROUTE_REDIRECTS,
  MetricCard,
  PageHeader,
  ResourceCard,
  SectionHeader,
  StatusIndicator,
  type ExperienceMode,
  type NavSectionId,
  type OperationalStatus,
} from "@agenticvaradhi/ui";
import {
  createProcurementStarterGraph,
  type WorkflowExecutionReport,
  type WorkflowGraphModel,
} from "@agenticvaradhi/workflow-studio";
import {
  CROSS_ORIGIN_PROTOCOL_VERSION,
  OAW_SPEC_COMMIT,
  OAW_SPEC_VERSION,
  SUPPORTED_PROVIDER_PRESETS,
  resolveRuntimeOrigins,
  sendCrossOriginRequest,
  type CrossOriginResponse,
  type RuntimeStatus,
} from "@agenticvaradhi/agent-runtime";
import {
  CAPABILITY_LEASE_SCHEMA_VERSION,
  CapabilityRegistry,
  type CapabilityDefinition,
  type CapabilityLease,
} from "@agenticvaradhi/capability-contracts";
import {
  AgentIdentityManager,
  TrustedIssuerRegistry,
  generateNonceHex,
  type AgentIdentityRecord,
} from "@agenticvaradhi/crypto";
import {
  CapabilityLeaseAuthority,
  type LeaseIssueRequest,
} from "@agenticvaradhi/lease-authority";
import {
  LeaseVerificationEngine,
  type LeaseVerificationReport,
} from "@agenticvaradhi/policy-engine";
import { IdentityPanel } from "./components/IdentityPanel";
import { CapabilityRegistryPanel } from "./components/CapabilityRegistryPanel";
import { LeaseWorkbenchPanel } from "./components/LeaseWorkbenchPanel";
import { VerificationWorkbenchPanel } from "./components/VerificationWorkbenchPanel";
import { DelegationAndProcurementPanel, EnterpriseGovernancePanel } from "./components/EnterpriseControlPanel";
import { AiTaskStudioPanel } from "./components/AiTaskStudioPanel";
import { OperationsIntelligencePanel } from "./components/OperationsIntelligencePanel";
import { EcosystemHubPanel } from "./components/EcosystemHubPanel";
import { DevStudioPanel } from "./components/DevStudioPanel";
import { ContextAndRoleStudioPanel } from "./components/ContextAndRoleStudioPanel";
import { MobileFieldOpsPanel } from "./components/MobileFieldOpsPanel";
import { BusinessHomePanel } from "./components/BusinessHomePanel";
import { VisualWorkflowStudioPanel } from "./components/VisualWorkflowStudioPanel";
import { TemplateMarketplacePanel } from "./components/TemplateMarketplacePanel";
import { AgentTopologyPanel } from "./components/AgentTopologyPanel";
import { LearningCenterPanel } from "./components/LearningCenterPanel";
import { BuilderDashboardPanel } from "./components/BuilderDashboardPanel";
import { EvaluationStudioPanel } from "./components/EvaluationStudioPanel";
import { ScenarioLabPanel } from "./components/ScenarioLabPanel";
import { ImprovementStudioPanel } from "./components/ImprovementStudioPanel";
import { BusinessIntelligencePanel } from "./components/BusinessIntelligencePanel";
import { InteropShowcasePanel } from "./components/InteropShowcasePanel";
import { createScenarioFromExecutionTrace, type SimulationScenario } from "@agenticvaradhi/simulation";
import { runEnterpriseProcurementDemo, type ProcurementDemoResult } from "./enterpriseCoordinator";
import { DelegationEngine } from "@agenticvaradhi/delegation";
import { BusinessPolicyEngine, type PolicySet } from "@agenticvaradhi/business-policy";
import { ContextualRiskEngine } from "@agenticvaradhi/risk-intelligence";
import { ConsentApprovalEngine } from "@agenticvaradhi/consent";
import { AgentControlCenter } from "@agenticvaradhi/agent-control";
import { PolicyAutomationEngine } from "@agenticvaradhi/automation";
import { NotificationCenter } from "@agenticvaradhi/notifications";
import { ExecutionEvidenceLedger } from "@agenticvaradhi/execution-evidence";

const PEER_ORIGIN = resolveRuntimeOrigins().serviceAgentOrigin;
const VALID_SECTION_IDS = new Set<string>(AGENTICVARADHI_NAV_ITEMS.map((i) => i.id));
const VIEW_PREF_STORAGE_KEY = "agenticvaradhi.workspaceView.v1";

function loadSavedWorkspaceView(): ExperienceMode {
  try {
    const raw = localStorage.getItem(VIEW_PREF_STORAGE_KEY);
    if (raw === "business" || raw === "builder" || raw === "developer") return raw;
  } catch {
    // ignore
  }
  return "business";
}

function resolveSectionFromHash(): NavSectionId {
  if (typeof window === "undefined") return "overview";
  const raw = window.location.hash.replace(/^#\/?/, "").trim();
  if (!raw) return "overview";
  if (raw in LEGACY_ROUTE_REDIRECTS) return LEGACY_ROUTE_REDIRECTS[raw];
  if (VALID_SECTION_IDS.has(raw)) return raw as NavSectionId;
  return "overview";
}

export function App() {
  const [activeSection, setActiveSectionState] = useState<NavSectionId>(resolveSectionFromHash);
  const [experienceMode, setExperienceModeState] = useState<ExperienceMode>(loadSavedWorkspaceView);
  const [viewSwitchNotice, setViewSwitchNotice] = useState<string | null>(null);
  const [workflowGraph, setWorkflowGraph] = useState<WorkflowGraphModel>(() =>
    createProcurementStarterGraph()
  );
  const [importedScenario, setImportedScenario] = useState<SimulationScenario | null>(null);

  function setExperienceMode(nextMode: ExperienceMode) {
    setExperienceModeState(nextMode);
    try {
      localStorage.setItem(VIEW_PREF_STORAGE_KEY, nextMode);
    } catch {
      // ignore
    }
    const currentNav = AGENTICVARADHI_NAV_ITEMS.find((i) => i.id === activeSection);
    if (currentNav && !currentNav.modes.includes(nextMode)) {
      setActiveSection("overview");
      setViewSwitchNotice(
        `Switched to ${nextMode === "business" ? "Business (No-Code)" : nextMode === "builder" ? "Builder (Low-Code)" : "Developer (Pro-Code)"} view and opened Overview. Your project, workflows, and security permissions remain unchanged.`
      );
    } else {
      setViewSwitchNotice(null);
    }
  }
  const [lastWorkflowReport, setLastWorkflowReport] = useState<WorkflowExecutionReport | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [originBVerified, setOriginBVerified] = useState(false);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>({
    state: "booting",
    origin: typeof window !== "undefined" ? window.location.origin : "",
    specVersion: OAW_SPEC_VERSION,
    networkName: "attestlease_workbench",
    providerUrl: "https://openrouter.ai/api/v1",
    message: "Initializing Open Agentic Web browser runtime...",
  });

  function setActiveSection(section: NavSectionId) {
    setActiveSectionState(section);
    if (typeof window !== "undefined" && window.location.hash !== `#/${section}`) {
      window.location.hash = `#/${section}`;
    }
  }

  // Browser Back / Forward navigation support
  useEffect(() => {
    function onHashChange() {
      setActiveSectionState(resolveSectionFromHash());
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Core security & governance engines (in-memory, non-extractable private keys)
  const identityMgrRef = useRef<AgentIdentityManager | null>(null);
  const trustedIssuersRef = useRef<TrustedIssuerRegistry | null>(null);
  const capRegistryRef = useRef<CapabilityRegistry | null>(null);
  const authorityRef = useRef<CapabilityLeaseAuthority | null>(null);
  const verifierRef = useRef<LeaseVerificationEngine | null>(null);
  const delegationRef = useRef<DelegationEngine | null>(null);
  const policyEngineRef = useRef<BusinessPolicyEngine | null>(null);
  const riskEngineRef = useRef<ContextualRiskEngine | null>(null);
  const consentRef = useRef<ConsentApprovalEngine | null>(null);
  const agentControlRef = useRef<AgentControlCenter | null>(null);
  const automationRef = useRef<PolicyAutomationEngine | null>(null);
  const notificationsRef = useRef<NotificationCenter | null>(null);
  const ledgerRef = useRef<ExecutionEvidenceLedger | null>(null);
  const peerFrameRef = useRef<HTMLIFrameElement | null>(null);
  const bootedRef = useRef(false);

  if (!identityMgrRef.current) {
    identityMgrRef.current = new AgentIdentityManager();
    trustedIssuersRef.current = new TrustedIssuerRegistry();
    capRegistryRef.current = new CapabilityRegistry();
    authorityRef.current = new CapabilityLeaseAuthority(
      identityMgrRef.current,
      capRegistryRef.current,
      { maxLeaseTtlSeconds: 3600 }
    );
    verifierRef.current = new LeaseVerificationEngine(
      trustedIssuersRef.current,
      capRegistryRef.current
    );
    delegationRef.current = new DelegationEngine(identityMgrRef.current, capRegistryRef.current);
    policyEngineRef.current = new BusinessPolicyEngine();
    riskEngineRef.current = new ContextualRiskEngine();
    consentRef.current = new ConsentApprovalEngine();
    agentControlRef.current = new AgentControlCenter();
    automationRef.current = new PolicyAutomationEngine();
    notificationsRef.current = new NotificationCenter();
    ledgerRef.current = new ExecutionEvidenceLedger();
  }

  const [identities, setIdentities] = useState<AgentIdentityRecord[]>([]);
  const [trustedIds, setTrustedIds] = useState<Set<string>>(new Set());
  const [capabilities, setCapabilities] = useState<CapabilityDefinition[]>(() =>
    capRegistryRef.current!.listCapabilities()
  );
  const [issuedLeases, setIssuedLeases] = useState<CapabilityLease[]>([]);
  const [selectedLease, setSelectedLease] = useState<CapabilityLease | null>(null);
  const [discoveryStatus, setDiscoveryStatus] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [demoResult, setDemoResult] = useState<ProcurementDemoResult | null>(null);
  const [, setGovTick] = useState(0);
  const refreshGov = () => setGovTick((t) => t + 1);

  // Initialize default Origin A issuer identity (non-extractable ECDSA P-256)
  useEffect(() => {
    let cancelled = false;
    async function initDefaultIdentity() {
      const mgr = identityMgrRef.current!;
      if (mgr.listIdentities().length > 0) return;
      const defaultId = await mgr.createIdentity({
        agentId: "urn:attestlease:agent:workbench-authority",
        displayName: "AgenticVaradhi Workbench Authority",
        origin: window.location.origin,
      });
      await trustedIssuersRef.current!.registerTrustedIssuer(defaultId);
      if (!cancelled) {
        setIdentities(mgr.listIdentities());
        setTrustedIds(new Set([defaultId.agentId]));
      }
    }
    initDefaultIdentity().catch((err: unknown) => {
      if (!cancelled) setManifestError(err instanceof Error ? err.message : String(err));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Boot unmodified upstream Open Agentic Web browser runtime
  useEffect(() => {
    let cancelled = false;
    if (!bootedRef.current) {
      bootedRef.current = true;
      const siteBase = new URL("./", window.location.href).href;
      const runtimeUrl = new URL("runtime/index.js", siteBase).href;
      const workerUrl = new URL("runtime/sandbox-worker.js", siteBase).href;

      import(/* @vite-ignore */ runtimeUrl)
        .then(
          async (mod: {
            boot: (
              selector: string,
              opts: Record<string, string>
            ) => Promise<{
              engine: {
                mockLLM?: boolean;
                publisherFundedLLM?: boolean;
                byokKey?: string;
                onActionConfirm: (
                  items: Array<{ action: string; arguments?: Record<string, unknown> }>
                ) => Promise<boolean>;
              };
            }>;
          }) => {
            const booted = await mod.boot("#agent-app", {
              originUrl: siteBase,
              sandboxWorkerUrl: workerUrl,
            });
            const defaultReview = booted.engine.onActionConfirm;
            booted.engine.onActionConfirm = async (items) => {
              if (items.length === 1 && items[0].action === "revoke_lease_record") {
                return new Promise<boolean>((resolve) => {
                  const dialog = document.createElement("dialog");
                  dialog.className =
                    "rounded-xl border border-[#E2E8F0] bg-white p-6 text-[#0F172A] shadow-xl max-w-md";
                  const leaseId = String(items[0].arguments?.leaseId ?? "(unspecified)");
                  const reason = String(items[0].arguments?.reason ?? "(unspecified)");
                  dialog.innerHTML = `
                    <h2 class="text-base font-semibold text-[#0F172A]">Revoke capability lease?</h2>
                    <p class="mt-2 text-sm text-[#475569]">This irreversible action marks lease <code class="font-mono text-xs bg-[#F1F5F9] px-1 py-0.5 rounded">${leaseId}</code> as revoked in the local profile ledger.</p>
                    <p class="mt-1 text-xs text-[#64748B]">Reason: ${reason}</p>
                    <div class="mt-4 flex justify-end gap-2">
                      <button type="button" value="decline" class="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0F172A]">Keep active</button>
                      <button type="button" value="confirm" class="rounded-md bg-[#B91C1C] px-3 py-1.5 text-sm font-semibold text-white">Revoke lease</button>
                    </div>
                  `;
                  dialog
                    .querySelector('button[value="confirm"]')
                    ?.addEventListener("click", () => dialog.close("confirm"));
                  dialog
                    .querySelector('button[value="decline"]')
                    ?.addEventListener("click", () => dialog.close("decline"));
                  dialog.addEventListener("close", () => {
                    dialog.remove();
                    resolve(dialog.returnValue === "confirm");
                  });
                  document.body.append(dialog);
                  dialog.showModal();
                });
              }
              return defaultReview(items);
            };

            const needsKey =
              !booted.engine.mockLLM &&
              !booted.engine.publisherFundedLLM &&
              (!booted.engine.byokKey || booted.engine.byokKey === "demo");

            if (!cancelled) {
              setRuntimeStatus({
                state: needsKey ? "needs-key" : "ready",
                origin: window.location.origin,
                specVersion: OAW_SPEC_VERSION,
                networkName: "attestlease_workbench",
                providerUrl: "https://openrouter.ai/api/v1",
                message: needsKey
                  ? "Browser runtime ready. Supply a free OpenRouter/Otari BYOK key or run deterministic workflows."
                  : "Browser runtime connected and ready.",
              });
            }
          }
        )
        .catch((err: unknown) => {
          if (!cancelled) {
            setRuntimeStatus((prev) => ({
              ...prev,
              state: "error",
              message: err instanceof Error ? err.message : "Failed to initialize runtime",
            }));
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  function applyTamperMode(
    lease: CapabilityLease | null,
    tamperMode: "none" | "tamper-op" | "wrong-audience" | "expired" | "missing"
  ): CapabilityLease | null {
    if (tamperMode === "missing" || !lease) return null;
    const copy = structuredClone(lease);
    if (tamperMode === "tamper-op") {
      copy.allowedOperations = [...copy.allowedOperations, "update_quota"];
    } else if (tamperMode === "wrong-audience") {
      copy.audience = "https://spoofed.example";
    } else if (tamperMode === "expired") {
      copy.expiresAt = "2020-01-01T00:00:00.000Z";
    }
    return copy;
  }

  async function handleCreateIdentity(agentId: string, displayName: string) {
    await identityMgrRef.current!.createIdentity({
      agentId,
      displayName,
      origin: window.location.origin,
    });
    setIdentities(identityMgrRef.current!.listIdentities());
  }

  async function handleRotateKey(agentId: string) {
    const res = await identityMgrRef.current!.rotateKey(agentId);
    if (trustedIds.has(agentId)) {
      await trustedIssuersRef.current!.registerTrustedIssuer(res.identity);
    }
    setIdentities(identityMgrRef.current!.listIdentities());
    setSyncNotice(`Rotated key for ${agentId}: ${res.previousKeyId} (retired) → ${res.newKeyId} (active).`);
  }

  function handleRetireKey(agentId: string, keyId: string, revoke: boolean) {
    const updated = identityMgrRef.current!.retireKey(agentId, keyId, revoke);
    if (trustedIds.has(agentId)) {
      void trustedIssuersRef.current!.registerTrustedIssuer(updated);
    }
    setIdentities(identityMgrRef.current!.listIdentities());
  }

  async function handleToggleTrust(identity: AgentIdentityRecord) {
    const next = new Set(trustedIds);
    if (next.has(identity.agentId)) {
      trustedIssuersRef.current!.removeTrustedIssuer(identity.agentId);
      next.delete(identity.agentId);
    } else {
      await trustedIssuersRef.current!.registerTrustedIssuer(identity);
      next.add(identity.agentId);
    }
    setTrustedIds(next);
  }

  async function handleSyncIssuerToOriginB(identity: AgentIdentityRecord) {
    const targetWin = peerFrameRef.current?.contentWindow;
    if (!targetWin) {
      throw new Error("Origin B exchange iframe is not mounted.");
    }
    const res = await sendCrossOriginRequest(targetWin, PEER_ORIGIN, {
      protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
      type: "register-trusted-issuer",
      correlationId: `corr_${generateNonceHex(12).slice(0, 10)}`,
      issuer: identity,
    });
    setOriginBVerified(res.ok);
    setSyncNotice(`Trust Verification Service (${res.responderOrigin}): ${res.message}`);
  }

  async function handleDiscoverOriginB() {
    const targetWin = peerFrameRef.current?.contentWindow;
    if (!targetWin) {
      setDiscoveryStatus("Trust Verification Service (Origin B) exchange frame unavailable.");
      return;
    }
    try {
      const res = await sendCrossOriginRequest(targetWin, PEER_ORIGIN, {
        protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
        type: "discover-capabilities",
        correlationId: `corr_${generateNonceHex(12).slice(0, 10)}`,
      });
      if (res.ok && res.capabilities) {
        setOriginBVerified(true);
        setDiscoveryStatus(
          `Discovered ${res.capabilities.length} live capabilities from Trust Verification Service (${res.responderOrigin}, ${res.correlationId}).`
        );
      } else {
        setDiscoveryStatus(`Discovery failed: ${res.message}`);
      }
    } catch (err: unknown) {
      setDiscoveryStatus(
        `Trust Verification Service unreachable (${err instanceof Error ? err.message : String(err)}). Ensure Origin B is running on ${PEER_ORIGIN}.`
      );
    }
  }

  async function handleIssueLease(req: LeaseIssueRequest): Promise<CapabilityLease> {
    const lease = await authorityRef.current!.issueLease(req);
    setIssuedLeases(authorityRef.current!.listIssuedLeases());
    setSelectedLease(lease);
    return lease;
  }

  function handleImportLease(rawJson: string): CapabilityLease {
    const lease = authorityRef.current!.importLease(rawJson);
    setIssuedLeases(authorityRef.current!.listIssuedLeases());
    setSelectedLease(lease);
    return lease;
  }

  async function handleVerifyLocal(
    lease: CapabilityLease | null,
    op: string,
    resource: string,
    tamperMode: "none" | "tamper-op" | "wrong-audience" | "expired" | "missing"
  ): Promise<LeaseVerificationReport> {
    const candidate = applyTamperMode(lease, tamperMode);
    return verifierRef.current!.verify(candidate, {
      expectedAudience: PEER_ORIGIN,
      expectedOrigin: PEER_ORIGIN,
      requestedCapability: lease?.capability ?? "attestlease:records:catalog",
      requestedOperation: op,
      requestedResource: resource,
    });
  }

  async function handleExecuteCrossOrigin(
    lease: CapabilityLease | null,
    op: string,
    resource: string,
    tamperMode: "none" | "tamper-op" | "wrong-audience" | "expired" | "missing"
  ): Promise<CrossOriginResponse> {
    const targetWin = peerFrameRef.current?.contentWindow;
    if (!targetWin) {
      throw new Error("Trust Verification Service (Origin B) exchange iframe is not ready.");
    }
    const candidate = applyTamperMode(lease, tamperMode);
    return sendCrossOriginRequest(targetWin, PEER_ORIGIN, {
      protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
      type: "invoke-protected-capability",
      correlationId: `corr_${generateNonceHex(12).slice(0, 10)}`,
      lease: candidate,
      capability: lease?.capability ?? "attestlease:records:catalog",
      operation: op,
      resource,
      args: { note: "Cross-origin verified synthetic note", label: "AgenticVaradhi Snapshot" },
    });
  }

  const headerOperationalStatus: OperationalStatus =
    runtimeStatus.state === "ready"
      ? "active"
      : runtimeStatus.state === "needs-key"
        ? "configured"
        : runtimeStatus.state === "error"
          ? "failed"
          : "running";

  const headerStatusLabel =
    runtimeStatus.state === "ready"
      ? "Runtime Active"
      : runtimeStatus.state === "needs-key"
        ? "BYOK Configured"
        : runtimeStatus.state === "error"
          ? "Runtime Error"
          : "Initializing";

  const pendingApprovalsCount = consentRef.current!
    .listRequests()
    .filter((r) => r.status === "pending").length;
  const ledgerEntries = ledgerRef.current!.listEntries();

  const serviceStatusRows: Array<{
    id: string;
    service: string;
    role: string;
    endpoint: string;
    status: OperationalStatus;
    detail: string;
  }> = [
    {
      id: "origin-a",
      service: "AgenticVaradhi Workbench",
      role: "Origin A · Coordinator",
      endpoint: runtimeStatus.origin || "http://127.0.0.1:4173",
      status: runtimeStatus.state === "error" ? "failed" : "active",
      detail: `OAW ${OAW_SPEC_VERSION} (${OAW_SPEC_COMMIT.slice(0, 10)}) · Protocol ID: attestlease_workbench`,
    },
    {
      id: "origin-b",
      service: "Trust Verification Service",
      role: "Origin B · Verifier",
      endpoint: PEER_ORIGIN,
      status: originBVerified ? "connected" : "configured",
      detail: originBVerified
        ? "Live cross-origin postMessage handshake verified · Protocol ID: attestlease_service"
        : "Configured on Origin B; run Discover Capabilities to verify live handshake",
    },
    {
      id: "origin-c",
      service: "Partner Fulfillment Network",
      role: "Origin C · SDK Partner",
      endpoint: resolveRuntimeOrigins().partnerDemoOrigin,
      status: "configured",
      detail: "Independent Origin C partner website built exclusively on the public AgenticVaradhi SDK",
    },
    {
      id: "p2-openrouter",
      service: "OpenRouter Official P2 Model",
      role: "Live Conformance (google/gemma-4-31b-it:free)",
      endpoint: "https://openrouter.ai/api/v1",
      status: "rate_limited",
      detail: "Upstream Google AI Studio shared free pool returned HTTP 429; retry off-peak or use Otari voucher",
    },
    {
      id: "alt-openrouter",
      service: "OpenRouter Live Qualified Model",
      role: "Live AI (particle-ai/particle-1:free)",
      endpoint: "https://openrouter.ai/api/v1",
      status: "completed",
      detail: "Verified live HTTP 200 ($0.00) structured JSON, tool calling, and 18-step procurement workflow",
    },
    {
      id: "local-ollama",
      service: "Local Ollama Runtime",
      role: "Private Local Inference",
      endpoint: "http://127.0.0.1:11434",
      status: "configured",
      detail: "Qualified locally with llama3.2:3b, gemma3:4b, and nomic-embed-text",
    },
  ];

  const showRuntimePanel =
    activeSection === "overview" || activeSection === "workbench-runtime";

  return (
    <AppShell
      appTitle="AgenticVaradhi"
      originRole={`Origin A · Authority & Coordinator (${runtimeStatus.origin || "local"})`}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      experienceMode={experienceMode}
      onChangeExperienceMode={setExperienceMode}
      runtimeBadge={
        <StatusIndicator
          status={headerOperationalStatus}
          label={headerStatusLabel}
          source="Origin A Browser Runtime"
        />
      }
    >
      {/* Hidden cross-origin exchange frame pinned to exact Origin B */}
      <iframe
        ref={peerFrameRef}
        src={`${PEER_ORIGIN}/`}
        title="AgenticVaradhi Trust Verification Service Cross-Origin Exchange"
        className="hidden"
        aria-hidden="true"
      />

      <div className="space-y-6">
        {manifestError && <ErrorBanner title="Initialization error" message={manifestError} />}
        {viewSwitchNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#1D4ED8]"
          >
            <span>{viewSwitchNotice}</span>
            <button
              type="button"
              onClick={() => setViewSwitchNotice(null)}
              className="font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}
        {syncNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs text-[#15803D]"
          >
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeSection === "overview" && experienceMode === "business" && (
          <BusinessHomePanel
            onOpenWorkflowInStudio={(nextGraph) => {
              setWorkflowGraph(nextGraph);
              setActiveSection("workflow-studio");
            }}
            onNavigate={setActiveSection}
            onChangeMode={setExperienceMode}
            lastReport={lastWorkflowReport}
            onExecutionComplete={setLastWorkflowReport}
          />
        )}

        {activeSection === "overview" && experienceMode === "builder" && (
          <BuilderDashboardPanel
            capabilitiesCount={capabilities.length}
            onOpenWorkflow={(nextGraph) => {
              setWorkflowGraph(nextGraph);
              setActiveSection("workflow-studio");
            }}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === "overview" && experienceMode === "developer" && (
          <div className="space-y-6">
            <PageHeader
              title="Operational Overview"
              description="Monitor cryptographic identities, governed capabilities, cross-origin trust verification, and runtime conformance across your AgenticVaradhi workspace."
              status={<StatusIndicator status="active" label="OAW MVP Profile 0.3" />}
              actions={
                <>
                  <Button variant="secondary" size="sm" onClick={() => setActiveSection("dev-studio")}>
                    API &amp; MCP Studio
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => setActiveSection("ai-studio")}>
                    Open AI Studio
                  </Button>
                </>
              }
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label="Active Identities"
                value={identities.length}
                sublabel="Non-extractable ECDSA P-256 keys"
              />
              <MetricCard
                label="Registered Capabilities"
                value={capabilities.length}
                sublabel="Read & state-changing synthetic ops"
              />
              <MetricCard
                label="Signed Leases Issued"
                value={issuedLeases.length}
                sublabel={CAPABILITY_LEASE_SCHEMA_VERSION}
              />
              <MetricCard
                label="Approvals / Ledger"
                value={`${pendingApprovalsCount} / ${ledgerEntries.length}`}
                sublabel="Pending review / hash-chained entries"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <Card ariaLabel="Connected services and verification status">
                  <SectionHeader
                    title="Connected Services & Verification Status"
                    subtitle="Live runtime origins, protocol endpoints, and honest external model qualification states"
                    action={
                      <Button size="sm" variant="secondary" onClick={handleDiscoverOriginB}>
                        Verify Origin B
                      </Button>
                    }
                  />
                  <div className="mt-4">
                    <DataTable
                      rows={serviceStatusRows}
                      pageSize={6}
                      searchPlaceholder="Filter services or origins..."
                      columns={[
                        {
                          key: "service",
                          header: "Service",
                          sortable: true,
                          sortValue: (r) => r.service,
                          render: (r) => (
                            <div>
                              <p className="font-semibold text-[#0F172A]">{r.service}</p>
                              <p className="text-[11px] text-[#64748B]">{r.role}</p>
                            </div>
                          ),
                        },
                        {
                          key: "endpoint",
                          header: "Origin / Endpoint",
                          render: (r) => (
                            <span className="font-mono text-[11px] text-[#475569]">{r.endpoint}</span>
                          ),
                        },
                        {
                          key: "status",
                          header: "Status",
                          sortable: true,
                          sortValue: (r) => r.status,
                          render: (r) => <StatusIndicator status={r.status} />,
                        },
                        {
                          key: "detail",
                          header: "Evidence & Notes",
                          render: (r) => <span className="text-xs text-[#475569]">{r.detail}</span>,
                        },
                      ]}
                    />
                  </div>
                </Card>
              </div>

              <div className="space-y-4">
                <BarChart
                  title="Platform Capability Inventory"
                  unit="items"
                  items={[
                    { label: "Automation Rules", value: 45 },
                    { label: "Notification Categories", value: 40 },
                    { label: "Industry Context Packs", value: 20 },
                    { label: "Specialized Agents", value: 16 },
                    { label: "Context Layers", value: 15 },
                    { label: "Registered Capabilities", value: capabilities.length },
                  ]}
                />
                <Card ariaLabel="Quick verification status">
                  <SectionHeader title="Governance Guardrails" />
                  <ul className="mt-3 space-y-2 text-xs text-[#475569]">
                    <li className="flex items-center justify-between">
                      <span>Deterministic Final Authority</span>
                      <StatusIndicator status="active" label="Enforced" />
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Zero-Cost Provider Policy</span>
                      <StatusIndicator status="active" label="$0 Only" />
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Official P2 Remote Model</span>
                      <StatusIndicator status="rate_limited" />
                    </li>
                  </ul>
                </Card>
              </div>
            </div>

            <Card ariaLabel="Core platform modules">
              <SectionHeader
                title="Core Platform Studios & Workflows"
                subtitle="Jump directly into agent authoring, API-to-MCP conversion, context engineering, or mobile field operations"
              />
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <ResourceCard
                  name="Agent & AI Task Studio"
                  type="Build · Live / Deterministic"
                  version="0.1.0"
                  status="active"
                  description="Coordinate multi-agent procurement workflows with AI Supervisor planning, prompt-injection validation, and ACLR recovery."
                  tags={["AI Supervisor", "ACLR", "BYOK"]}
                  primaryAction={
                    <Button size="sm" onClick={() => setActiveSection("ai-studio")}>
                      Open Studio
                    </Button>
                  }
                />
                <ResourceCard
                  name="API & MCP Studio"
                  type="Build · OpenAPI 3.1 → MCP"
                  version="0.1.0"
                  status="active"
                  description="Import OpenAPI 3.1 specifications with SSRF protection, convert to governed MCP tools, and test with ECDSA P-256 leases."
                  tags={["OpenAPI 3.1", "JSON-RPC 2.0", "MCP"]}
                  primaryAction={
                    <Button size="sm" onClick={() => setActiveSection("dev-studio")}>
                      Open Studio
                    </Button>
                  }
                />
                <ResourceCard
                  name="Context & Role Studio"
                  type="Build · 15-Layer Context"
                  version="0.1.0"
                  status="active"
                  description="Configure 15 versioned context layers, selective disclosure, 16-dimension role scopes, and 20 industry packs."
                  tags={["Selective Disclosure", "SoD", "20 Packs"]}
                  primaryAction={
                    <Button size="sm" onClick={() => setActiveSection("context-studio")}>
                      Open Studio
                    </Button>
                  }
                />
                <ResourceCard
                  name="Operations & Risk Center"
                  type="Operate · 45 Rules"
                  version="0.1.0"
                  status="active"
                  description="Monitor agent health, EWMA/MAD anomaly scores, 8-stage incident containment, and zero-cost resource governance."
                  tags={["EWMA/MAD", "45 Rules", "Incidents"]}
                  primaryAction={
                    <Button size="sm" onClick={() => setActiveSection("operations")}>
                      Monitor
                    </Button>
                  }
                />
                <ResourceCard
                  name="Mobile Field & Offline Ops"
                  type="Operate · Installable PWA"
                  version="0.1.0"
                  status="simulated"
                  description="Manage explicit device-sensor consent, bounded offline queues, and mandatory reconnect lease revalidation."
                  tags={["PWA", "Offline Queue", "Consent"]}
                  primaryAction={
                    <Button size="sm" onClick={() => setActiveSection("mobile-ops")}>
                      Inspect
                    </Button>
                  }
                />
                <ResourceCard
                  name="Design System Catalogue"
                  type="Developer · UI Tokens"
                  version="1.0.0"
                  status="active"
                  description="Inspect the centralized AgenticVaradhi white-theme palette, 21 standardized statuses, and reusable accessible components."
                  tags={["WCAG 2.2 AA", "White Theme", "Tokens"]}
                  primaryAction={
                    <Button size="sm" variant="secondary" onClick={() => setActiveSection("design-system")}>
                      View Catalogue
                    </Button>
                  }
                />
              </div>
            </Card>
          </div>
        )}

        {activeSection === "workflow-studio" && (
          <VisualWorkflowStudioPanel
            graph={workflowGraph}
            onChangeGraph={setWorkflowGraph}
            experienceMode={experienceMode}
            lastReport={lastWorkflowReport}
            onExecutionComplete={setLastWorkflowReport}
          />
        )}
        {activeSection === "templates" && (
          <TemplateMarketplacePanel
            onSelectTemplateGraph={(g) => {
              setWorkflowGraph(g);
              setActiveSection("workflow-studio");
            }}
          />
        )}
        {activeSection === "agent-topology" && (
          <AgentTopologyPanel hasObservedRun={lastWorkflowReport !== null} />
        )}
        {activeSection === "learning-center" && (
          <LearningCenterPanel onNavigate={setActiveSection} />
        )}
        {activeSection === "workbench-runtime" && (
          <PageHeader
            title="Interactive Agent Workbench"
            description="Chat directly with the local Open Agentic Web runtime, test grounded site actions, and verify cross-origin partner consent prompts."
            status={<StatusIndicator status={headerOperationalStatus} label={headerStatusLabel} />}
          />
        )}
        {activeSection === "ai-studio" && <AiTaskStudioPanel />}
        {activeSection === "operations" && (
          <div className="space-y-6">
            <PageHeader
              title="System Health & Operations Center"
              description="Monitor assistant health, proactive anomaly alerts, incident containment, and automated governance rules."
              status={<StatusIndicator status="active" label="45 Active Rules" />}
            />
            <OperationsIntelligencePanel />
          </div>
        )}
        {activeSection === "ecosystem" && (
          <div className="space-y-6">
            <PageHeader
              title="Connected Services & Ecosystem Hub"
              description="Manage external connectors, verify Agent Trust Passports, and coordinate cross-organization collaboration policies."
              status={<StatusIndicator status="active" label="SSRF Guard Active" />}
            />
            <EcosystemHubPanel />
          </div>
        )}
        {activeSection === "dev-studio" && (
          <div className="space-y-6">
            <PageHeader
              title="API, MCP & Agent Studio"
              description="Import OpenAPI 3.1 specifications, convert REST endpoints into governed MCP tools, and author declarative agent definitions."
              status={<StatusIndicator status="active" label="OpenAPI 3.1 · MCP" />}
            />
            <DevStudioPanel />
          </div>
        )}
        {activeSection === "context-studio" && (
          <div className="space-y-6">
            <PageHeader
              title="Context Engine, Roles & Industry Packs"
              description="Configure 15 versioned context layers, selective cross-organization disclosure, 16-dimension role scopes, and industry policies."
              status={<StatusIndicator status="active" label="15 Context Layers" />}
            />
            <ContextAndRoleStudioPanel />
          </div>
        )}
        {activeSection === "mobile-ops" && (
          <div className="space-y-6">
            <PageHeader
              title="Mobile Field Operations & Offline Sync"
              description="Manage explicit device-sensor consent, bounded offline task queues, and mandatory reconnect permission revalidation."
              status={<StatusIndicator status="active" label="PWA Ready" />}
            />
            <MobileFieldOpsPanel />
          </div>
        )}
        {activeSection === "design-system" && <DesignSystemCatalogue />}

        {activeSection === "agent-explorer" && (
          <div className="space-y-6">
            <PageHeader
              title="Cryptographic Identities & Trust"
              description="Create origin-bound ECDSA P-256 agent identities, rotate or retire keys, and synchronize trusted issuers with Origin B."
              status={<StatusIndicator status="active" label={`${identities.length} Active`} />}
            />
            <IdentityPanel
              identities={identities}
              trustedIssuerIds={trustedIds}
              onCreateIdentity={handleCreateIdentity}
              onRotateKey={handleRotateKey}
              onRetireKey={handleRetireKey}
              onToggleTrust={handleToggleTrust}
              onSyncIssuerToOriginB={handleSyncIssuerToOriginB}
            />
          </div>
        )}

        {activeSection === "capabilities" && (
          <div className="space-y-6">
            <PageHeader
              title="Capabilities & Cross-Origin Discovery"
              description="Inspect registered read and state-changing capabilities and run live cross-origin discovery against the Trust Verification Service."
              status={<StatusIndicator status="active" label={`${capabilities.length} Capabilities`} />}
            />
            <CapabilityRegistryPanel
              capabilities={capabilities}
              onToggleActive={(id, active) => {
                capRegistryRef.current!.setCapabilityActive(id, active);
                setCapabilities(capRegistryRef.current!.listCapabilities());
              }}
              onDiscoverOriginB={handleDiscoverOriginB}
              discoveryStatus={discoveryStatus}
            />
          </div>
        )}

        {activeSection === "capability-leases" && (
          <div className="space-y-6">
            <PageHeader
              title="Capability Leases (Temporary Permissions)"
              description="Issue short-lived, cryptographically signed capability leases with explicit operations, resource constraints, and single-use nonces."
              status={<StatusIndicator status="active" label={`${issuedLeases.length} Issued`} />}
            />
            <LeaseWorkbenchPanel
              identities={identities}
              capabilities={capabilities}
              issuedLeases={issuedLeases}
              onIssueLease={handleIssueLease}
              onImportLease={handleImportLease}
              onSelectForVerification={(lease) => {
                setSelectedLease(lease);
                setActiveSection("security-workbench");
              }}
            />
          </div>
        )}

        {activeSection === "security-workbench" && (
          <div className="space-y-6">
            <PageHeader
              title="Independent Verification & Tamper Lab"
              description="Test deny-by-default local verification and live cross-origin Origin B enforcement against tampered, expired, or wrong-audience leases."
              status={<StatusIndicator status="active" label="Deny-by-Default" />}
            />
            <VerificationWorkbenchPanel
              selectedLease={selectedLease}
              onVerifyLocal={handleVerifyLocal}
              onExecuteCrossOrigin={handleExecuteCrossOrigin}
            />
          </div>
        )}

        {activeSection === "delegation" && (
          <div className="space-y-6">
            <PageHeader
              title="Multi-Hop Delegation & Enterprise Workflows"
              description="Inspect parent-child capability delegation chains with monotonic permission attenuation and run governed multi-agent workflows."
              status={<StatusIndicator status="active" label="Attenuation Enforced" />}
            />
            <DelegationAndProcurementPanel
              graph={delegationRef.current!.getDelegationGraph()}
              demoResult={demoResult}
              onRunProcurementDemo={async () => {
                const res = await runEnterpriseProcurementDemo({
                  identityManager: identityMgrRef.current!,
                  trustedIssuers: trustedIssuersRef.current!,
                  capabilityRegistry: capRegistryRef.current!,
                  authority: authorityRef.current!,
                  delegation: delegationRef.current!,
                  policyEngine: policyEngineRef.current!,
                  riskEngine: riskEngineRef.current!,
                  consentEngine: consentRef.current!,
                  agentControl: agentControlRef.current!,
                  automation: automationRef.current!,
                  notifications: notificationsRef.current!,
                  ledger: ledgerRef.current!,
                  origin: window.location.origin,
                });
                setDemoResult(res);
                setIdentities(identityMgrRef.current!.listIdentities());
                setIssuedLeases(authorityRef.current!.listIssuedLeases());
                refreshGov();
              }}
            />
          </div>
        )}

        {activeSection === "consent" && (
          <div className="space-y-6">
            <PageHeader
              title="Approvals, Safety Policies & Agent Control"
              description="Configure deterministic business policies, review human approval requests, manage agent lifecycles, and inspect risk alerts."
              status={
                <StatusIndicator
                  status={pendingApprovalsCount > 0 ? "pending_approval" : "active"}
                  label={pendingApprovalsCount > 0 ? `${pendingApprovalsCount} Pending` : "Policies Active"}
                />
              }
            />
            <EnterpriseGovernancePanel
              activePolicy={policyEngineRef.current!.getActivePolicy()}
              onSelectTemplate={(tpl: PolicySet) => {
                policyEngineRef.current!.updatePolicy(tpl);
                refreshGov();
              }}
              onSimulatePolicy={(op, amount, approved) =>
                policyEngineRef.current!.evaluate({
                  agentId: "urn:attestlease:agent:simulator",
                  capability: "attestlease:procurement:operations",
                  operation: op,
                  resource: "procurement/orders/sim-001",
                  transactionAmount: amount,
                  hasValidApproval: approved,
                  agentLifecycleState: "active",
                })
              }
              approvals={consentRef.current!.listRequests()}
              onApprove={(id) => {
                consentRef.current!.decide({
                  approvalId: id,
                  approverId: "urn:attestlease:human:operator",
                  approverRole: "finance-controller",
                  decision: "approve",
                });
                refreshGov();
              }}
              onDeny={(id) => {
                consentRef.current!.decide({
                  approvalId: id,
                  approverId: "urn:attestlease:human:operator",
                  approverRole: "finance-controller",
                  decision: "deny",
                });
                refreshGov();
              }}
              onWithdraw={(id) => {
                consentRef.current!.withdrawApproval(id, "Operator local withdrawal");
                refreshGov();
              }}
              agents={agentControlRef.current!.listAgents()}
              onSetAgentState={(agentId, st) => {
                agentControlRef.current!.setLifecycleState(agentId, st, `Operator set state to ${st}`);
                refreshGov();
              }}
              automationRules={automationRef.current!.listRules()}
              automationHistory={automationRef.current!.getExecutionHistory()}
              onToggleRule={(ruleId, enabled) => {
                automationRef.current!.setRuleEnabled(ruleId, enabled);
                refreshGov();
              }}
              notifications={notificationsRef.current!.list()}
              onAcknowledgeNotification={(id) => {
                notificationsRef.current!.acknowledge(id);
                refreshGov();
              }}
              ledgerEntries={ledgerRef.current!.listEntries()}
            />
          </div>
        )}

        {activeSection === "revocation" && (
          <div className="space-y-4">
            <PageHeader
              title="Authoritative Revocation, Shared Budgets & Replay Protection"
              description="Backed by the ACID SQLite Authority Service (services/authority) with integer minor units (paise), single-use nonce consumption, cascading delegation invalidation, and fail-closed outage handling."
              status={<StatusIndicator status="active" label="Local ACID Authority" />}
            />
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <SectionHeader title="Shared Procurement Budget" />
                <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                  ₹80,000.00 (8,000,000 paise) enforced atomically across concurrent sibling agents
                  (₹35k + ₹30k + ₹25k → 3rd reservation atomically blocked).
                </p>
              </Card>
              <Card>
                <SectionHeader title="Atomic Replay & Idempotency" />
                <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                  SQLite UNIQUE nonce and idempotency keys distinguish legitimate retries (cached
                  receipt) from malicious replay attacks.
                </p>
              </Card>
              <Card>
                <SectionHeader title="Cascading Revocation & Quarantine" />
                <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                  Parent lease revocation atomically invalidates all descendant leases; quarantined
                  agents cannot self-restore without authorized human review.
                </p>
              </Card>
            </div>
          </div>
        )}

        {activeSection === "eval-studio" && (
          <EvaluationStudioPanel
            graph={workflowGraph}
            onCreateScenarioFromTrace={(trace) => {
              const draft = createScenarioFromExecutionTrace(trace);
              setImportedScenario(draft);
              setActiveSection("scenario-lab");
            }}
          />
        )}

        {activeSection === "scenario-lab" && (
          <ScenarioLabPanel
            graph={workflowGraph}
            experienceMode={experienceMode}
            importedScenario={importedScenario}
            onClearImportedScenario={() => setImportedScenario(null)}
          />
        )}

        {activeSection === "improvement-studio" && (
          <ImprovementStudioPanel
            experienceMode={experienceMode}
            activeWorkflowGraph={workflowGraph}
            onNavigate={(sec) => setActiveSection(sec)}
          />
        )}

        {activeSection === "intelligence-center" && (
          <BusinessIntelligencePanel
            experienceMode={experienceMode}
            onNavigate={(sec) => setActiveSection(sec)}
          />
        )}

        {activeSection === "interop-hub" && (
          <InteropShowcasePanel
            experienceMode={experienceMode}
            onNavigate={(sec) => setActiveSection(sec)}
          />
        )}

        {activeSection === "execution-traces" && (
          <div className="space-y-4">
            <PageHeader
              title="SHA-256 Hash-Chained Execution Evidence"
              description="Tamper-evident local audit ledger recording capability verifications, policy decisions, approvals, and workflow receipts."
              status={<StatusIndicator status="active" label={`${ledgerEntries.length} entries`} />}
            />
            {ledgerEntries.length === 0 ? (
              <EmptyState
                title="No execution evidence recorded yet"
                description="Run the 12-step enterprise procurement workflow or verify a capability lease to populate the SHA-256 hash-chained ledger."
                action={
                  <Button size="sm" onClick={() => setActiveSection("delegation")}>
                    Go to Workflow &amp; Delegation
                  </Button>
                }
              />
            ) : (
              <CodeBlock label="Execution Evidence Ledger (JSON)" code={ledgerRef.current!.exportJson()} />
            )}
          </div>
        )}

        {activeSection === "compliance-lab" && (
          <div className="space-y-4">
            <PageHeader
              title="Open Agentic Web Conformance & Scope Boundaries"
              description="Honest verification matrix against Cognizant Open Agentic Web MVP Profile 0.3."
              status={<StatusIndicator status="rate_limited" label="P1, P3–P6 Pass · P2 Rate Limited" />}
            />
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <SectionHeader title="Verified & Active Controls" />
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-[#475569]">
                  <li>Dual-origin scripted conformance (P1, P3–P6) and official partner verification PASS</li>
                  <li>Non-extractable ECDSA P-256 identity, key rotation, and Trust Passports</li>
                  <li>ACID SQLite replay protection, cascading revocation, and shared budget atomicity</li>
                  <li>Real local HTTP OpenAPI 3.1 → Governed MCP → Agent execution</li>
                  <li>Live OpenRouter ($0.00) qualification via <code className="font-mono">particle-ai/particle-1:free</code></li>
                </ul>
              </Card>
              <Card>
                <SectionHeader title="Explicitly Unresolved / External Boundaries" />
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-[#475569]">
                  <li>Official unmodified P2 check (<code className="font-mono">google/gemma-4-31b-it:free</code>) currently HTTP 429 rate-limited upstream</li>
                  <li>Serverless public hosting requires Neon Postgres Free Tier for durable authority state (not ephemeral local SQLite)</li>
                  <li>Browser-local offline queues do not provide globally consistent cross-device revocation</li>
                </ul>
              </Card>
            </div>
          </div>
        )}

        {activeSection === "developer-docs" && (
          <div className="space-y-4">
            <PageHeader
              title="Developer SDK, CLI & Local Documentation"
              description="Build, validate, and integrate AgenticVaradhi using the public SDK, 9-command CLI, and local documentation site."
              actions={
                <a
                  href="http://127.0.0.1:4176/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
                >
                  Open Docs Site (Port 4176)
                </a>
              }
            />
            <CodeBlock
              label="5-Minute Local Developer Quickstart"
              code={`npm install\nnpm run cli -- doctor --json\nnpm run cli -- network validate apps/workbench/public/agent-manifest.json --json\nnpm test\nnpm run examples:smoke`}
            />
          </div>
        )}

        {activeSection === "settings" && (
          <div className="space-y-4">
            <PageHeader
              title="Provider Configuration & Zero-Cost Qualification"
              description="AgenticVaradhi uses Bring-Your-Own-Key (BYOK) inference per MVP Profile 0.3 §4. Keys remain in your browser or gitignored local environment and are never bundled into frontend assets."
              status={<StatusIndicator status="configured" label="Zero-Cost Mode Active" />}
            />
            <Card>
              <DataTable
                rows={SUPPORTED_PROVIDER_PRESETS.map((p) => ({ ...p }))}
                searchPlaceholder="Filter AI providers..."
                columns={[
                  {
                    key: "name",
                    header: "Provider",
                    sortable: true,
                    sortValue: (r) => r.name,
                    render: (r) => <span className="font-semibold text-[#0F172A]">{r.name}</span>,
                  },
                  {
                    key: "baseUrl",
                    header: "Base URL",
                    render: (r) => <span className="font-mono text-[#2563EB]">{r.baseUrl}</span>,
                  },
                  {
                    key: "defaultModel",
                    header: "Default Model",
                    render: (r) => <span className="font-mono text-[#475569]">{r.defaultModel}</span>,
                  },
                  {
                    key: "zeroCostPath",
                    header: "Zero-Cost Qualification Path",
                    render: (r) => <span className="text-[#475569]">{r.zeroCostPath}</span>,
                  },
                ]}
              />
            </Card>
          </div>
        )}

        {/* Always-mounted Open Agentic Web Browser Runtime (required for official conformance) */}
        <section
          aria-label="Open Agentic Web Browser Runtime"
          className={
            showRuntimePanel
              ? "rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              : "hidden"
          }
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Interactive Open Agentic Web Runtime (Origin A)
              </h2>
              <p className="text-xs text-[#64748B]">{runtimeStatus.message}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#475569]">
                Protocol ID: {runtimeStatus.networkName}
              </span>
              <StatusIndicator status={headerOperationalStatus} label={headerStatusLabel} />
            </div>
          </div>
          <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white p-2 text-[#0F172A]">
            <div id="agent-app" />
          </div>
        </section>
      </div>
    </AppShell>
  );
}
