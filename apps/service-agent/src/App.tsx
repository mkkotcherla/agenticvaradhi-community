import { useEffect, useRef, useState } from "react";
import {
  Card,
  DataTable,
  EmptyState,
  MetricCard,
  SectionHeader,
  StatusIndicator,
  type OperationalStatus,
} from "@agenticvaradhi/ui";
import {
  CROSS_ORIGIN_PROTOCOL_VERSION,
  OAW_SPEC_VERSION,
  isValidCrossOriginRequest,
  resolveRuntimeOrigins,
  type CrossOriginResponse,
  type RuntimeStatus,
} from "@agenticvaradhi/agent-runtime";
import { ProtectedServiceRuntime, type ProtectedExecutionResponse } from "./serviceRuntime";

export function App() {
  const serviceRef = useRef<ProtectedServiceRuntime | null>(null);
  if (!serviceRef.current) {
    const origins = resolveRuntimeOrigins();
    const origin = typeof window !== "undefined" ? window.location.origin : origins.serviceAgentOrigin;
    serviceRef.current = new ProtectedServiceRuntime({
      serviceOrigin: origin,
      allowedCallerOrigins: origins.allowedCallerOrigins,
    });
  }

  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>({
    state: "booting",
    origin: typeof window !== "undefined" ? window.location.origin : "",
    specVersion: OAW_SPEC_VERSION,
    networkName: "attestlease_service",
    providerUrl: "https://api.otari.ai/api/v1",
    message: "Initializing Origin B Trust Verification Service runtime...",
  });
  const [trustedCount, setTrustedCount] = useState(0);
  const [stateVersion, setStateVersion] = useState(1);
  const [recentEvents, setRecentEvents] = useState<ProtectedExecutionResponse[]>([]);
  const bootedRef = useRef(false);

  useEffect(() => {
    const service = serviceRef.current!;

    async function handleMessage(event: MessageEvent) {
      if (!isValidCrossOriginRequest(event.data)) return;
      const req = event.data;
      const responderOrigin = window.location.origin;

      // Strict exact-origin verification (no wildcard trust)
      if (!service.allowedCallerOrigins.has(event.origin)) {
        const denied: CrossOriginResponse = {
          protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
          correlationId: req.correlationId,
          responderOrigin,
          ok: false,
          decision: "DENY",
          errorCode: "UNTRUSTED_CALLER_ORIGIN",
          message: `Origin "${event.origin}" is not in allowedCallerOrigins.`,
          trace: [
            {
              timestamp: new Date().toISOString(),
              origin: responderOrigin,
              stage: "postMessage-origin-check",
              outcome: "DENY",
              detail: `Blocked message from untrusted origin "${event.origin}".`,
            },
          ],
        };
        if (event.source && "postMessage" in event.source) {
          (event.source as Window).postMessage(denied, event.origin);
        }
        return;
      }

      let response: CrossOriginResponse;
      if (req.type === "discover-capabilities") {
        response = {
          protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
          correlationId: req.correlationId,
          responderOrigin,
          ok: true,
          decision: "INFO",
          errorCode: null,
          message: "Returned active capabilities from Origin B Trust Verification Service.",
          capabilities: service.capabilityRegistry.listCapabilities(),
          stateVersion: service.getStateVersion(),
          trace: [
            {
              timestamp: new Date().toISOString(),
              origin: responderOrigin,
              stage: "discover-capabilities",
              outcome: "OK",
              detail: `Served ${service.capabilityRegistry.listCapabilities().length} capabilities to ${event.origin}.`,
            },
          ],
        };
      } else if (req.type === "register-trusted-issuer") {
        try {
          await service.registerTrustedIssuer(req.issuer);
          setTrustedCount(service.trustedIssuers.listTrustedIssuers().length);
          response = {
            protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
            correlationId: req.correlationId,
            responderOrigin,
            ok: true,
            decision: "INFO",
            errorCode: null,
            message: `Registered trusted issuer ${req.issuer.agentId} (key ${req.issuer.activeKeyId}).`,
            stateVersion: service.getStateVersion(),
            trace: [
              {
                timestamp: new Date().toISOString(),
                origin: responderOrigin,
                stage: "trust-bootstrap",
                outcome: "OK",
                detail: `Pinned public key ${req.issuer.activeKeyId} for ${req.issuer.agentId}.`,
              },
            ],
          };
        } catch (err: unknown) {
          response = {
            protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
            correlationId: req.correlationId,
            responderOrigin,
            ok: false,
            decision: "DENY",
            errorCode: "INVALID_ISSUER_REGISTRATION",
            message: err instanceof Error ? err.message : "Failed to register issuer.",
            trace: [],
          };
        }
      } else {
        const execRes = await service.executeProtectedCapability({
          correlationId: req.correlationId,
          callerOrigin: event.origin,
          lease: req.lease,
          capability: req.capability,
          operation: req.operation,
          resource: req.resource,
          args: req.args,
        });
        setStateVersion(execRes.stateVersion);
        setRecentEvents((prev) => [execRes, ...prev].slice(0, 12));
        response = {
          protocol: CROSS_ORIGIN_PROTOCOL_VERSION,
          correlationId: req.correlationId,
          responderOrigin,
          ok: execRes.ok,
          decision: execRes.decision,
          errorCode: execRes.errorCode,
          message: execRes.message,
          result: execRes.result,
          stateVersion: execRes.stateVersion,
          verification: execRes.verification,
          trace: execRes.trace,
        };
      }

      if (event.source && "postMessage" in event.source) {
        (event.source as Window).postMessage(response, event.origin);
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!bootedRef.current) {
      bootedRef.current = true;
      const siteBase = new URL("./", window.location.href).href;
      const runtimeUrl = new URL("runtime/index.js", siteBase).href;
      const workerUrl = new URL("runtime/sandbox-worker.js", siteBase).href;

      import(/* @vite-ignore */ runtimeUrl)
        .then(async (mod: { boot: (selector: string, opts: Record<string, string>) => Promise<{ engine: { mockLLM?: boolean; publisherFundedLLM?: boolean; byokKey?: string } }> }) => {
          const booted = await mod.boot("#agent-app", {
            originUrl: siteBase,
            sandboxWorkerUrl: workerUrl,
          });
          const needsKey =
            !booted.engine.mockLLM &&
            !booted.engine.publisherFundedLLM &&
            (!booted.engine.byokKey || booted.engine.byokKey === "demo");
          if (!cancelled) {
            setRuntimeStatus({
              state: needsKey ? "needs-key" : "ready",
              origin: window.location.origin,
              specVersion: OAW_SPEC_VERSION,
              networkName: "attestlease_service",
              providerUrl: "https://api.otari.ai/api/v1",
              message: needsKey
                ? "Origin B Trust Verification Service ready (BYOK mode). Independent capability enforcement & action bridge active."
                : "Origin B Trust Verification Service connected.",
            });
          }
        })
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

  const capabilities = serviceRef.current.capabilityRegistry.listCapabilities();
  const headerStatus: OperationalStatus =
    runtimeStatus.state === "error"
      ? "failed"
      : runtimeStatus.state === "booting"
        ? "running"
        : "active";

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased">
      <a
        href="#service-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[#2563EB] focus:px-3 py-2 text-xs font-semibold text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 px-4 py-3.5 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#2563EB] text-xs font-bold text-white">
                AV
              </span>
              <h1 className="truncate text-base font-bold tracking-tight text-[#0F172A]">
                AgenticVaradhi Trust Verification Service
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Origin B · Independent Protected Resource &amp; Capability Verifier ({runtimeStatus.origin || "local"})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#475569] sm:inline">
              Protocol ID: attestlease_service
            </span>
            <StatusIndicator
              status={headerStatus}
              label={headerStatus === "failed" ? "Runtime Error" : "Verifier & Bridge Active"}
              source="Origin B Runtime"
            />
          </div>
        </div>
      </header>

      <main id="service-main" className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Service metrics">
          <MetricCard
            label="Service Role"
            value="Origin B"
            sublabel="2 agents · deny-by-default verifier"
            status="active"
          />
          <MetricCard
            label="Trusted Issuers Pinned"
            value={trustedCount}
            sublabel="Explicit public-key trust bootstrap"
            status={trustedCount > 0 ? "connected" : "configured"}
          />
          <MetricCard
            label="Synthetic State Version"
            value={`v${stateVersion}`}
            sublabel="Unchanged on denied requests"
            status="active"
          />
          <MetricCard
            label="Enforcement Scope"
            value="Local Origin B"
            sublabel="Paired with ACID Authority Service for replay/budgets"
            status="configured"
          />
        </section>

        <Card ariaLabel="Protected synthetic capabilities">
          <SectionHeader
            title={`Protected Synthetic Capabilities (${capabilities.length})`}
            subtitle="All capabilities require valid ECDSA P-256 leases matching exact audience, operation, and resource scope"
          />
          <div className="mt-4">
            <DataTable
              rows={capabilities.map((c) => ({ ...c }))}
              searchPlaceholder="Filter capabilities or operations..."
              columns={[
                {
                  key: "id",
                  header: "Capability ID",
                  sortable: true,
                  sortValue: (c) => c.id,
                  render: (c) => <span className="font-mono font-semibold text-[#1D4ED8]">{c.id}</span>,
                },
                {
                  key: "description",
                  header: "Description",
                  render: (c) => <span className="text-[#475569]">{c.description}</span>,
                },
                {
                  key: "operations",
                  header: "Operations",
                  render: (c) => (
                    <span className="font-mono text-[11px] text-[#475569]">
                      {c.operations.map((o) => `${o.name} (${o.effect})`).join(", ")}
                    </span>
                  ),
                },
                {
                  key: "risk",
                  header: "Risk Level",
                  sortable: true,
                  sortValue: (c) => c.risk,
                  render: (c) => (
                    <StatusIndicator
                      status={c.risk === "high" || c.risk === "critical" ? "blocked" : c.risk === "medium" ? "degraded" : "active"}
                      label={c.risk.toUpperCase()}
                    />
                  ),
                },
              ]}
            />
          </div>
        </Card>

        <Card ariaLabel="Recent protected execution and denial log">
          <SectionHeader
            title="Recent Protected Execution &amp; Denial Log"
            subtitle="Live cross-origin postMessage verification decisions enforced by Origin B"
          />
          <div className="mt-4">
            {recentEvents.length === 0 ? (
              <EmptyState
                title="No cross-origin invocations yet"
                description="Invoke a protected capability from Origin A (AgenticVaradhi Workbench) to observe independent ECDSA P-256 verification and authorization decisions here."
              />
            ) : (
              <ul className="space-y-2">
                {recentEvents.map((ev) => (
                  <li
                    key={`${ev.correlationId}-${ev.stateVersion}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-[#64748B]">{ev.correlationId}</span>{" "}
                      <span className="text-[#0F172A]">{ev.message}</span>
                    </div>
                    <StatusIndicator
                      status={ev.decision === "ALLOW" ? "completed" : "unauthorized"}
                      label={`${ev.decision}${ev.errorCode ? ` · ${ev.errorCode}` : ""}`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card ariaLabel="Origin B Open Agentic Web Runtime">
          <SectionHeader
            title="Interactive Open Agentic Web Runtime (Origin B)"
            subtitle={runtimeStatus.message}
          />
          <div className="mt-3 overflow-x-auto rounded-md border border-[#E2E8F0] bg-white p-2 text-[#0F172A]">
            <div id="agent-app" />
          </div>
        </Card>
      </main>
    </div>
  );
}
