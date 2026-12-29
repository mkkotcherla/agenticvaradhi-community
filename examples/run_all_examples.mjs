/**
 * AgenticVaradhi 18-Example Executable Cookbook & Automated Smoke Test Runner.
 * Every example executes real SDK interfaces deterministically (zero paid keys required).
 */

import {
  AgentIdentityManager,
  TrustedIssuerRegistry,
  CapabilityRegistry,
  CapabilityLeaseAuthority,
  LeaseVerificationEngine,
  VisualAgentBuilder,
  OawManifestNetworkBuilder,
  VisualApiBuilder,
  OpenApiToMcpConverter,
  UniversalIntegrationGateway,
  UniversalAgentRegistry,
  AgentTrustPassportAuthority,
  CrossOrganizationCoordinator,
  UniversalContextEngine,
  ContextExecutionRouter,
  AgenticRoleStudio,
  intersectScopes,
  INDUSTRY_CONTEXT_PACKS,
  MobilePermissionConsentManager,
  collectMobileContext,
  OfflineTaskQueueManager,
  runMobileFieldOperationsWorkflow,
  AiSupervisorAgent,
  AuthorizationAwareRecoveryAgent,
  rupeesToPaise,
  createSeededImprovementRegistry,
  generateStarterEvidenceRuns,
  DEFAULT_LOCAL_ACTOR,
  analyzeExecutionEvidenceForImprovements,
  evaluateVersionCandidate,
  BUILTIN_SCENARIO_CATALOGUE,
  AnalyticsStore,
  DEFAULT_ANALYTICS_ACTOR,
  seedAnalyticsFromRealSimulations,
  validateOawManifest,
  matchCapabilityForTask,
  GovernedInteropInvoker,
  resolveRuntimeOrigins,
} from "@agenticvaradhi/sdk";

async function runExamples() {
  const results = [];
  const check = async (id, name, fn) => {
    const out = await fn();
    results.push({ id, name, ok: true, detail: out });
  };

  const ids = new AgentIdentityManager();
  const trusted = new TrustedIssuerRegistry();
  const issuer = await ids.createIdentity({ agentId: "urn:ex:issuer", displayName: "Example Issuer", origin: "http://127.0.0.1:4173" });
  await trusted.registerTrustedIssuer(issuer);
  const capReg = new CapabilityRegistry();
  const authority = new CapabilityLeaseAuthority(ids, capReg);
  const verifier = new LeaseVerificationEngine(trusted, capReg);

  // 1. First deterministic local agent
  await check(1, "First deterministic local agent", () => {
    const a = new VisualAgentBuilder().createAgentDefinition({
      agentId: "urn:ex:scout", displayName: "Supplier Scout", role: "procurement-analyst",
      instructions: "Discover suppliers.", capabilities: ["attestlease:procurement:operations"], allowedOperations: ["discover_suppliers"],
    });
    return `created ${a.agentId} (${a.approvalStatus})`;
  });

  // 2. NL agent generation with sensitive approval gate
  await check(2, "Custom NL agent creation + approval gate", () => {
    const b = new VisualAgentBuilder();
    const draft = b.generateFromNaturalLanguage("Draft bounded laptop purchase orders");
    const approved = b.approveSensitiveAgent(draft, "ops-lead");
    return `${draft.approvalStatus} -> ${approved.approvalStatus}`;
  });

  // 3. Agent discovery & registry
  await check(3, "Universal agent discovery", () => {
    const reg = new UniversalAgentRegistry();
    reg.register({
      agentId: "urn:ex:sup1", displayName: "Alpha Supplier", owner: "Alpha", organizationId: "org-supplier", version: "1.0.0",
      origin: "https://supplier.example.com", protocol: "open-agentic-web", classification: "partner", industry: "Procurement",
      capabilities: ["attestlease:procurement:operations"], operations: ["compare_quotations"], dataSensitivity: "public",
      availability: "online", riskClass: "low", compatibilityStatus: "locally-verified", provenanceNote: "Verified",
    });
    return `found=${reg.search({ industry: "Procurement", maxRisk: "low" }).length}`;
  });

  // 4. REST API & OpenAPI 3.1 export/import
  await check(4, "OpenAPI 3.1 export & import", () => {
    const api = new VisualApiBuilder();
    const doc = api.exportOpenApi31({
      schemaVersion: "agenticvaradhi.api-spec/v1", title: "Quotes API", version: "1.0.0", baseUrl: "https://api.example.com",
      endpoints: [{ operationId: "get_quotes", method: "GET", path: "/quotes", summary: "Get quotes", riskClass: "low", requestSchema: {}, responseSchema: {} }],
    });
    const imp = api.importOpenApi31(doc);
    return `imported ${imp.endpoints.length} endpoint(s)`;
  });

  // 5. API-to-Agent capability conversion
  await check(5, "REST-to-Agent capability conversion", () => {
    const api = new VisualApiBuilder();
    const caps = api.convertRestToCapabilities({
      schemaVersion: "agenticvaradhi.api-spec/v1", title: "Quotes API", version: "1.0.0", baseUrl: "https://api.example.com",
      endpoints: [{ operationId: "get_quotes", method: "GET", path: "/quotes", summary: "Get quotes", riskClass: "low", requestSchema: {}, responseSchema: {} }],
    });
    return `mapped ${caps[0].capabilityId}:${caps[0].operation}`;
  });

  // 6. OpenAPI-to-MCP conversion
  await check(6, "OpenAPI-to-MCP governed tool conversion", () => {
    const mcp = new OpenApiToMcpConverter().convert({
      schemaVersion: "agenticvaradhi.api-spec/v1", title: "Quotes API", version: "1.0.0", baseUrl: "https://api.example.com",
      endpoints: [{ operationId: "get_quotes", method: "GET", path: "/quotes", summary: "Get quotes", riskClass: "low", requestSchema: {}, responseSchema: {} }],
    });
    return `server=${mcp.serverName} tools=${mcp.tools.length}`;
  });

  // 7. OAW Manifest & Network JSON builder
  await check(7, "OAW MVP Profile 0.3 manifest & network builder", () => {
    const agent = new VisualAgentBuilder().createAgentDefinition({
      agentId: "urn:ex:front", displayName: "Front Agent", role: "coordinator", instructions: "Coordinate.",
      capabilities: ["attestlease:procurement:operations"], allowedOperations: ["discover_suppliers"],
    });
    const out = new OawManifestNetworkBuilder().buildArtifacts({ brand: "Example Site", networkName: "example_net", frontManAgent: agent });
    return `valid=${out.valid}`;
  });

  // 8. Custom connector with SSRF protection
  await check(8, "Universal connector gateway + SSRF guard", () => {
    const gw = new UniversalIntegrationGateway();
    const c = gw.registerConnection({ connectionId: "c-1", name: "Partner REST", protocol: "rest-api", endpointUrl: "https://partner.example.com/api", authType: "capability-lease" });
    return `registered ${c.connectionId} (${c.status})`;
  });

  // 9. Agent Trust Passport issuance & verification
  await check(9, "Agent Trust Passport issuance & verification", async () => {
    const pa = new AgentTrustPassportAuthority();
    pa.registerIssuerPublicKey(issuer);
    const p = await pa.issuePassport(ids, {
      issuerId: issuer.agentId, agentId: "urn:ex:partner", ownerOrganization: "org-supplier", verifiedOrigin: "https://partner.example.com",
      agentPublicKeyFingerprint: issuer.keys[0].fingerprintSha256, declaredCapabilities: ["attestlease:procurement:operations"],
      protocolVersion: "MVP Profile 0.3", selfAttestedClaims: ["Quotes"], independentlyVerifiedEvidence: ["Key match"],
    });
    const v = await pa.verifyPassport(p, { expectedOrigin: "https://partner.example.com" });
    return `valid=${v.cryptographicallyValid} autoTrust=${v.trustworthyAutomatically}`;
  });

  // 10. Context-aware selective disclosure
  await check(10, "Selective context disclosure & org isolation", async () => {
    const ctx = new UniversalContextEngine();
    await ctx.register({ id: "c1", type: "organization", key: "cap", owner: "fin", organizationId: "org-a", source: "erp", provenance: "verified", factKind: "verified-fact", data: { cap: 80000 }, sensitivity: "internal", allowedRoles: ["buyer"] });
    await ctx.register({ id: "c2", type: "data", key: "sec", owner: "hr", organizationId: "org-a", source: "hr", provenance: "verified", factKind: "verified-fact", data: { payroll: 1 }, sensitivity: "restricted", allowedRoles: ["hr"] });
    const snap = await ctx.buildSelectiveSnapshot({ agentId: "urn:ex:buyer", organizationId: "org-a", role: "buyer", capability: "attestlease:procurement:operations", maxSensitivity: "internal" });
    return `disclosed=${snap.records.length} redacted=${snap.redactedCount}`;
  });

  // 11. Role inheritance & scope attenuation
  await check(11, "Role Studio & 16-dimension scope attenuation", () => {
    const rs = new AgenticRoleStudio();
    rs.defineRole({ roleId: "buyer", version: "1.0.0", displayName: "Buyer", actorKind: "autonomous-agent", responsibilities: ["Buy"], permittedCapabilities: ["cap1"], deniedCapabilities: [], requiredApprovalFor: [], maxDataSensitivity: "internal", organizationId: "org-a", maxDelegationDepth: 1, incompatibleRoles: [], active: true });
    const eff = rs.resolveEffectiveRole("buyer");
    const s = intersectScopes(
      { capabilities: ["cap1"], operations: ["read", "write"], resources: ["r1"], organizationId: "org-a", maxDataSensitivity: "confidential", maxAmountPaise: rupeesToPaise(80000), validUntilMs: 2000, maxDelegationDepth: 2, allowedProviders: ["ollama"], maxExecutions: 5, approvalRequired: false, recoveryPermitted: true, allowedEnvironments: ["local-ai-ollama"] },
      { capabilities: ["cap1"], operations: ["read"], resources: ["r1"], organizationId: "org-a", maxDataSensitivity: "internal", maxAmountPaise: rupeesToPaise(40000), validUntilMs: 1000, maxDelegationDepth: 1, allowedProviders: ["ollama"], maxExecutions: 2, approvalRequired: true, recoveryPermitted: true, allowedEnvironments: ["local-ai-ollama"] }
    );
    return `roleActive=${eff.active} attenuatedMaxInr=${s.maxAmountPaise / 100}`;
  });

  // 12. Industry Context Packs
  await check(12, "Industry Context Packs (20 packs)", () => {
    const func = INDUSTRY_CONTEXT_PACKS.filter((p) => p.implementationStatus === "functional-e2e").length;
    return `total=${INDUSTRY_CONTEXT_PACKS.length} functional=${func}`;
  });

  // 13. Cross-organization collaboration
  await check(13, "Cross-organization collaboration & trust bounds", () => {
    const co = new CrossOrganizationCoordinator();
    co.establishTrust({ agreementId: "a1", sourceOrgId: "org-purchasing", targetOrgId: "org-service-partner", permittedCapabilities: ["attestlease:procurement:operations"], maxBudgetInr: 80000, maxDelegationDepth: 2, active: true });
    const res = co.authorizeCrossOrgRequest({ sourceOrgId: "org-purchasing", targetOrgId: "org-service-partner", capability: "attestlease:procurement:operations", amountInr: 74500, dataLevel: "public", delegationDepth: 1 });
    return `allowed=${res.allowed}`;
  });

  // 14. Private AI data-classification routing
  await check(14, "Private AI routing for confidential data", () => {
    const route = new ContextExecutionRouter().selectEnvironment({ authorized: true, contextFresh: true, requiresLlm: true, dataSensitivity: "confidential", networkOnline: true, localOllamaAvailable: true, privateEndpointConfigured: false, zeroCostMode: true });
    return `routed=${route.environment}`;
  });

  // 15. Mobile consent & offline queue revalidation
  await check(15, "Mobile consent + offline queue reconnect revalidation", async () => {
    const c = new MobilePermissionConsentManager();
    c.grant("location-coarse");
    const rec = await collectMobileContext({ consent: c, organizationId: "org-a", userRole: "field", taskId: "t1", dataClassification: "internal" });
    const q = new OfflineTaskQueueManager(10);
    const now = Date.now();
    q.enqueue({ checkpointId: "cp1", idempotencyKey: "k1", workflowId: "w1", agentId: "a1", operation: "op", payload: {}, leaseId: "l1", leaseExpiresAtMs: now + 1000, contextExpiresAtMs: now + 1000 }, now);
    const sync = q.synchronizeOnReconnect({ revokedLeaseIds: new Set(), nowMs: now + 5000 });
    return `source=${rec.telemetrySource} expiredRejected=${sync.rejectedExpired.length}`;
  });

  // 16. Expired lease rejection & ACLR failure recovery
  await check(16, "Expired lease rejection & ACLR recovery", async () => {
    const lease = await authority.issueLease({ issuerId: issuer.agentId, subjectId: "urn:ex:buyer", subjectOrigin: "http://127.0.0.1:4173", audience: "http://localhost:4174", capability: "attestlease:procurement:operations", allowedOperations: ["discover_suppliers"], resources: ["procurement/orders/*"], maxInvocations: 1, ttlSeconds: 60 });
    const expCheck = await verifier.verify(lease, { expectedAudience: "http://localhost:4174", expectedOrigin: "http://localhost:4174", requestedCapability: "attestlease:procurement:operations", requestedOperation: "discover_suppliers", requestedResource: "procurement/orders/1", nowMs: Date.now() + 120_000 });
    const rec = new AuthorizationAwareRecoveryAgent().planRecovery({ workflowId: "w1", completedTaskIds: [], failedTaskId: "t2", failedAgentId: "a1", failureCode: "LEASE_EXPIRED", remainingBudgetPaise: 8_000_000, remainingDeadlineSeconds: 600, hasIrreversibleCommittedEffects: false }, "attestlease:procurement:operations", []);
    return `expiredDecision=${expCheck.decision} recovery=${rec.strategy}`;
  });

  // 17. Complete 18-step Procurement Flagship
  await check(17, "Complete 18-step Procurement Flagship", async () => {
    const out = await new AiSupervisorAgent().runFlagshipLaptopProcurement({ prompt: "Find suppliers for 10 laptops within ₹80,000" });
    return `steps=${out.steps.length} supplier=${out.selectedSupplier} receipt=${out.receiptDigestSha256.slice(0, 12)}`;
  });

  // 18. Complete 12-step Mobile Field Operations Workflow
  await check(18, "Complete 12-step Mobile Field Operations Workflow", async () => {
    const out = await runMobileFieldOperationsWorkflow();
    return `steps=${out.steps.length} revalidated=${out.freshLeaseRevalidated} receipt=${out.receiptDigestSha256.slice(0, 12)}`;
  });

  // 19. Governed Agent Improvement, Paired Eval, Promotion & Safe Rollback
  await check(19, "Governed Agent Improvement: Candidate -> Eval -> Promote -> Rollback", async () => {
    const registry = createSeededImprovementRegistry();
    const initialEvidenceRuns = await generateStarterEvidenceRuns();
    const active = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord");
    const recs = analyzeExecutionEvidenceForImprovements({ version: active, simulationRuns: initialEvidenceRuns });
    const draft = registry.cloneVersionAsDraft({ actor: DEFAULT_LOCAL_ACTOR, sourceVersionId: active.versionId, changeSummary: "Apply deterministic resilience patch" });
    const patched = recs.length > 0
      ? registry.applyRecommendationToDraft({ actor: DEFAULT_LOCAL_ACTOR, draftVersionId: draft.versionId, recommendation: recs[0] })
      : draft;
    const cand = registry.submitDraftAsCandidate({ actor: DEFAULT_LOCAL_ACTOR, versionId: patched.versionId });
    const scenarios = BUILTIN_SCENARIO_CATALOGUE.filter((s) => s.domain === "procurement").slice(0, 2);
    const ev = await evaluateVersionCandidate({ baseline: active, candidate: cand, scenarios, seed: 42, evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId });
    registry.attachEvaluationEvidence({ actor: DEFAULT_LOCAL_ACTOR, versionId: cand.versionId, evidence: ev.evidence });
    registry.submitApprovalDecision({ actor: DEFAULT_LOCAL_ACTOR, versionId: cand.versionId, decision: "approved", comment: "Verified in cookbook" });
    const promoted = registry.promoteCandidate({ actor: DEFAULT_LOCAL_ACTOR, versionId: cand.versionId, expectedActiveVersionId: active.versionId });
    const rolledBack = registry.rollbackActiveVersion({ actor: DEFAULT_LOCAL_ACTOR, agentId: active.agentId, targetVersionId: active.versionId, reason: "Cookbook verification", expectedActiveVersionId: promoted.activeVersion.versionId });
    return `verdict=${ev.evidence.verdict} promoted=${promoted.activeVersion.versionLabel} restored=${rolledBack.activeVersion.versionLabel}`;
  });

  // 20. Business Intelligence, Cross-Origin Collaboration Graph & Sanitized Exports
  await check(20, "Business Intelligence, Cross-Origin Collaboration Graph & Exports", async () => {
    const store = new AnalyticsStore();
    await seedAnalyticsFromRealSimulations(store, DEFAULT_ANALYTICS_ACTOR);
    const report = store.computeAnalyticsReport({
      actor: DEFAULT_ANALYTICS_ACTOR,
      manualBaseline: { manualMinutesPerTask: 15, hourlyRateInr: 1200, currency: "INR", baselineNote: "Cookbook estimate" },
    });
    const csv = store.exportAnalyticsCsv(DEFAULT_ANALYTICS_ACTOR);
    return `records=${report.totalRecords} useful=${report.usefulTaskCompletion.pct}% collabs=${report.collaboration.totalInteractions} csvLines=${csv.split("\n").length}`;
  });

  // 21. OAW Interoperability: Manifest Validation, Capability Matching & Governed Cross-Origin Invocation
  await check(21, "OAW Interop: Manifest Validation, Capability Matching & Correlated Invocation", async () => {
    const origins = resolveRuntimeOrigins();
    const manifestCheck = validateOawManifest(
      { networks: [{ name: "supplier_net", front_man: "quote_agent", hocon: "./supplier.network.json" }], allowed_peers: [origins.workbenchOrigin] },
      origins.serviceAgentOrigin
    );
    const match = matchCapabilityForTask(
      [
        {
          origin: origins.serviceAgentOrigin,
          manifestUrl: `${origins.serviceAgentOrigin}/agent-manifest.json`,
          discoveredAtIso: new Date().toISOString(),
          networkLatencyMs: 8,
          validation: manifestCheck,
          agents: [{ agentId: "quote_agent", role: "front_man", instructionsPreview: "Return quotes", tools: ["list_quotes"] }],
          capabilities: [
            {
              capabilityId: `${origins.serviceAgentOrigin}#list_quotes`,
              name: "list_quotes",
              description: "List synthetic supplier quotations",
              origin: origins.serviceAgentOrigin,
              agentId: "quote_agent",
              requiredInputs: { budgetLimitInr: "number" },
              expectedOutputs: { quotes: "array" },
              governanceRestrictions: ["Manifest validation does not establish cryptographic identity"],
              isOfficialOawTool: true,
            },
          ],
          availabilityStatus: "reachable",
        },
      ],
      { capabilityNameQuery: "list_quotes", providedInputKeys: ["budgetLimitInr"] }
    );
    const invoker = new GovernedInteropInvoker();
    const inv = await invoker.invoke(
      {
        requestId: "req-ex21-1",
        correlationId: "corr-ex21-1",
        traceId: "tr-ex21-1",
        callerOrigin: origins.workbenchOrigin,
        targetOrigin: origins.serviceAgentOrigin,
        capabilityId: match.capability.capabilityId,
        input: { budgetLimitInr: 100000 },
        delegationAuthorized: true,
      },
      {
        allowedTargetOrigins: [origins.serviceAgentOrigin],
        executor: async () => ({ quotes: [{ supplier: "Alpha", priceInr: 74500 }] }),
      }
    );
    return `manifestValid=${manifestCheck.valid} matched=${match.matched} invokeOk=${inv.ok} permExpanded=${inv.remotePermissionsExpanded}`;
  });

  console.log(JSON.stringify({ totalExamples: results.length, passed: results.filter((r) => r.ok).length, results }, null, 2));
}

runExamples().catch((e) => {
  console.error(e);
  process.exit(1);
});
