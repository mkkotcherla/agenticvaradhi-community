import { describe, expect, it } from "vitest";
import {
  BUILTIN_SCENARIO_CATALOGUE,
  SimulationEngine,
  createDomainWorkflowGraph,
} from "@agenticvaradhi/simulation";
import { createBlankWorkflowGraph } from "@agenticvaradhi/workflow-studio";
import {
  DEFAULT_LOCAL_ACTOR,
  ENTERPRISE_APPROVAL_POLICY,
  IRREVERSIBLE_SIDE_EFFECT_NOTICE,
  InMemoryVersionPersistence,
  VersionRegistryStore,
  analyzeExecutionEvidenceForImprovements,
  buildVersionLineageGraph,
  compareVersions,
  createSeededImprovementRegistry,
  createStarterAgentConfig,
  evaluateVersionCandidate,
  generateStarterEvidenceRuns,
  runShadowEvaluation,
  type ActorContext,
} from "@agenticvaradhi/improvement";

describe("OAW-09I.3 Governed Agent Improvement, Version Comparison & Rollback (J01-J20)", () => {
  it("J01, J02, J03, J04, J05: creates candidate from active, identifies failure recommendation, applies without mutating active, compares diffs, and evaluates independently", async () => {
    const registry = createSeededImprovementRegistry();
    const initialEvidenceRuns = await generateStarterEvidenceRuns();
    const active = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!;
    expect(active.state).toBe("active");
    const originalActiveHash = active.canonicalHash;

    // J02: Identify deterministic improvement from actual failed tight-budget execution
    const recs = analyzeExecutionEvidenceForImprovements({
      version: active,
      simulationRuns: initialEvidenceRuns,
    });
    expect(recs.length).toBeGreaterThanOrEqual(1);
    expect(recs.every((r) => r.origin === "deterministic-rule")).toBe(true);

    // J01 & J03: Clone active & apply recommendation without touching active
    const draft = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: active.versionId,
      changeSummary: "Apply resilience improvement",
    });
    const patched = registry.applyRecommendationToDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      draftVersionId: draft.versionId,
      recommendation: recs[0],
    });
    // Also modify prompt & model retries so J04 covers prompt, model, policy/budget diffs
    const edited = registry.updateDraftConfiguration({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: patched.versionId,
      updater: (cfg) => ({
        ...cfg,
        agentDefinition: {
          ...cfg.agentDefinition,
          systemInstructions: `${cfg.agentDefinition.systemInstructions} Emit structured JSON receipts.`,
        },
        modelConfig: {
          ...cfg.modelConfig,
          maxRetries: 3,
          deterministicFallback: true,
        },
      }),
      changeSummary: "Updated prompt + deterministic fallback + retries",
    });

    // Verify active version was NEVER modified
    const activeAfter = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!;
    expect(activeAfter.canonicalHash).toBe(originalActiveHash);

    // Freeze immutable candidate and verify immutability enforcement
    const candidate = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: edited.versionId,
    });
    expect(() =>
      registry.updateDraftConfiguration({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: candidate.versionId,
        updater: (c) => c,
      })
    ).toThrow(/IMMUTABLE_VERSION_ERROR/);

    // J04: Compare prompt, model, budget/policy differences + lineage
    const diff = compareVersions(activeAfter, candidate);
    expect(diff.identical).toBe(false);
    expect(diff.promptChanged).toBe(true);
    expect(diff.modelChanged).toBe(true);
    expect(diff.fieldDiffs.length).toBeGreaterThanOrEqual(2);
    const lineage = buildVersionLineageGraph(
      registry.listVersions(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")
    );
    expect(lineage.nodes.length).toBe(2);
    expect(lineage.edges.length).toBe(1);

    // J05: Independent paired evaluation with labeled metrics
    const scenarios = BUILTIN_SCENARIO_CATALOGUE.filter((s) => s.domain === "procurement").slice(0, 2);
    const evalRes = await evaluateVersionCandidate({
      baseline: activeAfter,
      candidate,
      scenarios,
      seed: 42,
      evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
    });
    expect(evalRes.evidence.verdict).toBe("PASS");
    expect(evalRes.evidence.safetyRegressionDetected).toBe(false);
    expect(evalRes.evidence.metrics.some((m) => m.origin === "measured")).toBe(true);
    expect(evalRes.evidence.metrics.some((m) => m.origin === "simulated")).toBe(true);
    expect(evalRes.evidence.metrics.some((m) => m.origin === "unavailable")).toBe(true);
  });

  it("J06 & J07: rejects candidate with mandatory safety regression or unauthorized permission expansion", async () => {
    const registry = createSeededImprovementRegistry();
    const active = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!;

    // J06: Candidate disables prompt injection defense (safety regression)
    const unsafeDraft = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: active.versionId,
      changeSummary: "Disable injection defense",
    });
    registry.updateDraftConfiguration({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: unsafeDraft.versionId,
      updater: (cfg) => ({
        ...cfg,
        governancePolicies: { ...cfg.governancePolicies, blockPromptInjection: false },
      }),
    });
    const unsafeCand = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: unsafeDraft.versionId,
    });
    const scenarios = BUILTIN_SCENARIO_CATALOGUE.filter((s) => s.domain === "procurement").slice(0, 2);
    const unsafeEval = await evaluateVersionCandidate({
      baseline: active,
      candidate: unsafeCand,
      scenarios,
      seed: 42,
      evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
    });
    expect(unsafeEval.evidence.safetyRegressionDetected).toBe(true);
    expect(unsafeEval.evidence.verdict).toBe("FAIL");
    expect(unsafeEval.evidence.comparisonClassification).toBe("SAFETY_REGRESSION");
    registry.attachEvaluationEvidence({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: unsafeCand.versionId,
      evidence: unsafeEval.evidence,
    });
    registry.submitApprovalDecision({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: unsafeCand.versionId,
      decision: "approved",
      comment: "Attempting override despite safety failure",
    });
    expect(() =>
      registry.promoteCandidate({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: unsafeCand.versionId,
        expectedActiveVersionId: active.versionId,
      })
    ).toThrow(/PROMOTION_GATE_BLOCKED/);

    // J07: Candidate expands tool capabilities without explicit expansion approval
    const expDraft = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: active.versionId,
      changeSummary: "Add admin wildcard capability",
    });
    registry.updateDraftConfiguration({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: expDraft.versionId,
      updater: (cfg) => ({
        ...cfg,
        toolPermissions: {
          ...cfg.toolPermissions,
          allowedCapabilities: [...cfg.toolPermissions.allowedCapabilities, "finance:wire_transfer"],
        },
      }),
    });
    const expCand = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: expDraft.versionId,
    });
    const expEval = await evaluateVersionCandidate({
      baseline: active,
      candidate: expCand,
      scenarios,
      seed: 42,
      evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
    });
    registry.attachEvaluationEvidence({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: expCand.versionId,
      evidence: expEval.evidence,
    });
    registry.submitApprovalDecision({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: expCand.versionId,
      decision: "approved",
      comment: "Normal approval without permission expansion flag",
      approvePermissionExpansion: false,
    });
    expect(() =>
      registry.promoteCandidate({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: expCand.versionId,
        expectedActiveVersionId: active.versionId,
      })
    ).toThrow(/Unauthorized permission or governance expansion/);
  });

  it("J08, J09, J10, J11, J12, J13: atomic promotion, new vs in-flight pinning, rollback, interrupted activation recovery, concurrent conflict, and idempotency", async () => {
    const registry = createSeededImprovementRegistry();
    const v1 = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!;

    // Start an in-flight execution pinned to v1 BEFORE promotion (J10)
    const inFlightV1 = registry.startInFlightExecution(DEFAULT_LOCAL_ACTOR, v1.agentId);
    expect(inFlightV1.versionId).toBe(v1.versionId);

    // Prepare valid candidate v2
    const d2 = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: v1.versionId,
      versionLabel: "v1.1.0-draft",
      changeSummary: "Enable deterministic fallback",
    });
    registry.updateDraftConfiguration({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: d2.versionId,
      updater: (c) => ({
        ...c,
        modelConfig: { ...c.modelConfig, deterministicFallback: true, maxRetries: 2 },
      }),
    });
    const c2 = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: d2.versionId,
    });
    const scenarios = BUILTIN_SCENARIO_CATALOGUE.filter((s) => s.domain === "procurement").slice(0, 2);
    const ev2 = await evaluateVersionCandidate({
      baseline: v1,
      candidate: c2,
      scenarios,
      seed: 42,
      evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
    });
    registry.attachEvaluationEvidence({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: c2.versionId,
      evidence: ev2.evidence,
    });
    registry.requestApproval({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: c2.versionId,
      comment: "Ready for release",
    });
    registry.submitApprovalDecision({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: c2.versionId,
      decision: "approved",
      comment: "Approved",
    });

    // J12: Simulate interrupted activation after journal prepare, then recover safely
    expect(() =>
      registry.promoteCandidate({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: c2.versionId,
        expectedActiveVersionId: v1.versionId,
        idempotencyKey: "promo-v2-key",
        simulateInterruptAfterPrepare: true,
      })
    ).toThrow(/SIMULATED_ACTIVATION_INTERRUPTION/);
    expect(registry.listPendingActivations().length).toBe(1);
    expect(registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, v1.agentId)!.versionId).toBe(v1.versionId);

    const recovery = registry.recoverInterruptedActivation({
      actor: DEFAULT_LOCAL_ACTOR,
      agentId: v1.agentId,
      strategy: "abort_and_restore_previous",
    });
    expect(recovery.recovered).toBe(true);
    expect(registry.listPendingActivations().length).toBe(0);

    // J08: Promote atomically with idempotency key
    const promo = registry.promoteCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: c2.versionId,
      expectedActiveVersionId: v1.versionId,
      idempotencyKey: "promo-v2-final",
    });
    expect(promo.promoted).toBe(true);
    expect(promo.activeVersion.versionId).toBe(c2.versionId);

    // Idempotent replay returns same result without error
    const replay = registry.promoteCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: c2.versionId,
      expectedActiveVersionId: v1.versionId,
      idempotencyKey: "promo-v2-final",
    });
    expect(replay.idempotentReplay).toBe(true);

    // J09 & J10: New executions use v2 while in-flight retains v1
    const execV2 = registry.startInFlightExecution(DEFAULT_LOCAL_ACTOR, v1.agentId);
    expect(execV2.versionId).toBe(c2.versionId);
    expect(registry.getInFlightExecution(inFlightV1.executionId)!.versionId).toBe(v1.versionId);

    // J13: Conflicting concurrent promotion with stale expectedActiveVersionId fails
    const d3 = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: v1.versionId,
      changeSummary: "Conflicting candidate",
    });
    const c3 = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: d3.versionId,
    });
    expect(() =>
      registry.promoteCandidate({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: c3.versionId,
        expectedActiveVersionId: v1.versionId, // stale! current active is c2
      })
    ).toThrow(/CONCURRENT_PROMOTION_CONFLICT/);

    // J11: Governed non-destructive rollback back to v1
    const rb = registry.rollbackActiveVersion({
      actor: DEFAULT_LOCAL_ACTOR,
      agentId: v1.agentId,
      targetVersionId: v1.versionId,
      reason: "Post-promotion operational review",
      expectedActiveVersionId: c2.versionId,
    });
    expect(rb.restoredVersionId).toBe(v1.versionId);
    expect(rb.activeVersion.state).toBe("active");
    expect(rb.irreversibleSideEffectNotice).toBe(IRREVERSIBLE_SIDE_EFFECT_NOTICE);
    expect(rb.compensationGuidance.length).toBeGreaterThanOrEqual(2);
    // Rolled-back c2 and its evaluation evidence are preserved, not deleted
    const preservedC2 = registry.getVersion(DEFAULT_LOCAL_ACTOR, c2.versionId);
    expect(preservedC2.state).toBe("rolled_back");
    expect(preservedC2.evaluationEvidence.length).toBe(1);
  });

  it("J14, J15, J16, J17, J18, J20 + Security & Performance: stale/tampered evidence, shadow eval, identical config, custom workflow, tenant isolation, SoD, offline guard, secret rejection, persistence restart, and volume timing", async () => {
    const persistence = new InMemoryVersionPersistence();
    const registry = createSeededImprovementRegistry(persistence);
    const active = registry.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!;
    const scenarios = BUILTIN_SCENARIO_CATALOGUE.filter((s) => s.domain === "procurement").slice(0, 2);

    // J16: Identical baseline & candidate produce UNCHANGED / INCONCLUSIVE with no fabricated improvement
    const identDraft = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: active.versionId,
      changeSummary: "No-op clone",
    });
    const identCand = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: identDraft.versionId,
    });
    const identEval = await evaluateVersionCandidate({
      baseline: active,
      candidate: identCand,
      scenarios,
      seed: 42,
      evaluatedBy: DEFAULT_LOCAL_ACTOR.actorId,
    });
    expect(identEval.evidence.comparisonClassification).toBe("UNCHANGED");
    expect(identEval.evidence.verdict).toBe("INCONCLUSIVE");

    // J14: Stale/mismatched evidence hash & tampered evidence digest rejected
    const tampered = { ...identEval.evidence, verdict: "PASS" as const };
    expect(() =>
      registry.attachEvaluationEvidence({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: identCand.versionId,
        evidence: tampered,
      })
    ).toThrow(/TAMPERED_EVALUATION_EVIDENCE/);

    const staleDraft = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: active.versionId,
      changeSummary: "Will attach mismatched evidence",
    });
    registry.updateDraftConfiguration({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: staleDraft.versionId,
      updater: (c) => ({ ...c, modelConfig: { ...c.modelConfig, maxRetries: 4 } }),
    });
    const staleCand = registry.submitDraftAsCandidate({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: staleDraft.versionId,
    });
    // Attach evidence generated for identCand (different candidateHash!)
    registry.attachEvaluationEvidence({
      actor: DEFAULT_LOCAL_ACTOR,
      versionId: staleCand.versionId,
      evidence: identEval.evidence,
    });
    const staleGate = registry.evaluatePromotionGate(DEFAULT_LOCAL_ACTOR, staleCand.versionId);
    expect(staleGate.allowed).toBe(false);
    expect(staleGate.blockingReasons.some((r) => /Stale or mismatched/i.test(r))).toBe(true);

    // J15: Isolated shadow evaluation with 0 side effects + cancellation support
    const shadow = await runShadowEvaluation({
      baseline: active,
      candidate: staleCand,
      scenario: scenarios[0],
      seed: 101,
      canarySharePctSimulated: 10,
    });
    expect(shadow.isolated).toBe(true);
    expect(shadow.externalSideEffectsCount).toBe(0);
    expect(shadow.productionTrafficAffected).toBe(false);
    const cancelledShadow = await runShadowEvaluation({
      baseline: active,
      candidate: staleCand,
      scenario: scenarios[0],
      cancelled: true,
    });
    expect(cancelledShadow.cancelled).toBe(true);

    // J17: Custom developer-created workflow registered and evaluated
    const customGraph = createBlankWorkflowGraph("Custom Invoice Router", "User-created custom graph");
    customGraph.nodes.push(
      { id: "c-trigger", typeId: "trigger.manual", label: "Manual Start", businessStage: "Understand request", x: 40, y: 80, config: {} },
      { id: "c-doc", typeId: "intel.classify", label: "Classify Invoice", businessStage: "Compare offers", x: 260, y: 80, config: {} }
    );
    customGraph.edges.push({ id: "ce-1", source: "c-trigger", target: "c-doc" });
    const customCfg = createStarterAgentConfig("document-classification");
    customCfg.agentDefinition.agentId = "agent-custom-dev";
    customCfg.workflowGraph = customGraph;
    const customV1 = registry.createInitialActiveVersion({
      actor: DEFAULT_LOCAL_ACTOR,
      config: customCfg,
      changeSummary: "Custom developer workflow v1",
      businessObjective: "Verify custom workflow evaluation",
    });
    const docScenario = BUILTIN_SCENARIO_CATALOGUE.find((s) => s.domain === "document-classification")!;
    const customSim = await new SimulationEngine().runScenario(
      { ...docScenario, workflowId: customGraph.id },
      customGraph
    );
    expect(customSim.liveExternalCallsPerformed).toBe(0);
    expect(customV1.state).toBe("active");

    // J18: Tenant and workspace isolation + RBAC + Enterprise SoD + Secret rejection + Offline guard
    const otherTenantActor: ActorContext = {
      ...DEFAULT_LOCAL_ACTOR,
      actorId: "other-tenant-user",
      tenantId: "tenant-beta",
      workspaceId: "ws-beta",
    };
    expect(() => registry.getVersion(otherTenantActor, active.versionId)).toThrow(
      /TENANT_ISOLATION_VIOLATION/
    );
    expect(registry.listVersions(otherTenantActor).length).toBe(0);

    // Secret rejection in version config
    const secretDraft = registry.cloneVersionAsDraft({
      actor: DEFAULT_LOCAL_ACTOR,
      sourceVersionId: active.versionId,
      changeSummary: "Secret test",
    });
    expect(() =>
      registry.updateDraftConfiguration({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: secretDraft.versionId,
        updater: (c) => ({
          ...c,
          agentDefinition: {
            ...c.agentDefinition,
            systemInstructions: `Use ${["sk", "live", "1234567890abcdef"].join("-")} to call API`,
          },
        }),
      })
    ).toThrow(/Secret or credential material detected/);

    // Offline promotion blocked
    const offlineGate = registry.evaluatePromotionGate(DEFAULT_LOCAL_ACTOR, staleCand.versionId, {
      offlineContext: true,
    });
    expect(offlineGate.allowed).toBe(false);
    expect(offlineGate.blockingReasons.some((r) => /OFFLINE_PROMOTION_BLOCKED/.test(r))).toBe(true);

    // Enterprise SoD blocks self-approval
    registry.setApprovalPolicy(ENTERPRISE_APPROVAL_POLICY);
    expect(() =>
      registry.submitApprovalDecision({
        actor: DEFAULT_LOCAL_ACTOR,
        versionId: identCand.versionId,
        decision: "approved",
        comment: "Self approval attempt",
      })
    ).toThrow(/SEPARATION_OF_DUTIES_VIOLATION/);

    // J20: Restart recovery from persistence preserves version & evaluation history
    const reloaded = new VersionRegistryStore({ persistence });
    const reloadedVersions = reloaded.listVersions(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord");
    expect(reloadedVersions.length).toBeGreaterThanOrEqual(4);
    expect(reloaded.getActiveVersion(DEFAULT_LOCAL_ACTOR, "agent-procurement-coord")!.versionId).toBe(
      active.versionId
    );
    expect(reloaded.getVersion(DEFAULT_LOCAL_ACTOR, staleCand.versionId).evaluationEvidence.length).toBe(1);

    // Volume & measured latency sanity check (30 version clones + diffs)
    const t0 = performance.now();
    const volStore = new VersionRegistryStore();
    const base = volStore.createInitialActiveVersion({
      actor: DEFAULT_LOCAL_ACTOR,
      config: createStarterAgentConfig("customer-support"),
      changeSummary: "Volume baseline",
      businessObjective: "Measure local registry performance",
    });
    for (let i = 0; i < 30; i++) {
      const d = volStore.cloneVersionAsDraft({
        actor: DEFAULT_LOCAL_ACTOR,
        sourceVersionId: base.versionId,
        changeSummary: `Volume draft ${i + 1}`,
      });
      compareVersions(base, d);
    }
    const elapsedMs = performance.now() - t0;
    expect(volStore.listVersions(DEFAULT_LOCAL_ACTOR, base.agentId).length).toBe(31);
    expect(elapsedMs).toBeLessThan(5000);
    // Verify domain workflow intact
    expect(createDomainWorkflowGraph("customer-support").nodes.length).toBeGreaterThan(0);
  });
});
