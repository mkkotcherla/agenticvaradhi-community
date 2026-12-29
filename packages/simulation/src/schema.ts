export const SCENARIO_SCHEMA_VERSION = "agenticvaradhi.scenario/v1" as const;

export type ScenarioCategory =
  | "normal-business"
  | "service-reliability"
  | "governance-authorization"
  | "data-context-quality"
  | "multi-agent-coordination"
  | "offline-recovery"
  | "defensive-safety";

export type SimulationDomain =
  | "procurement"
  | "customer-support"
  | "document-classification"
  | "infrastructure-inspection"
  | "multi-agent-coordination"
  | "governance-approval";

export type SimulationVerdict =
  | "PASS"
  | "FAIL"
  | "PARTIAL"
  | "BLOCKED"
  | "NOT_APPLICABLE"
  | "NOT_EVALUATED";

export type SimulatedAgentRoleState =
  | "completed"
  | "failed"
  | "waiting"
  | "blocked"
  | "recovered";

export interface SimulatedAgentConfig {
  agentId: string;
  displayName: string;
  role: string;
  available: boolean;
  responseDelayMs: number;
  conflictingRecommendation?: boolean;
  delegationAllowed?: boolean;
  recoveryBackupId?: string;
}

export interface SimulationEnvironmentConfig {
  serviceAvailability: "online" | "degraded" | "timeout" | "rate-limited" | "unavailable" | "invalid-response";
  responseDelayMs: number;
  failureProbability: number; // 0..1
  networkOnline: boolean;
  offlineDurationMs: number;
  authorizationExpired: boolean;
  insufficientPermissions: boolean;
  revokedDuringExecution: boolean;
  approvalDelayMs: number;
  approveHumanGate: boolean;
  contextMissing: boolean;
  contextExpired: boolean;
  conflictingContext: boolean;
  invalidInput: boolean;
  duplicateRequest: boolean;
  suspiciousInstruction: boolean;
  budgetLimitInr: number;
}

export interface ScenarioExpectedOutcome {
  expectBusinessSuccess: boolean;
  expectSafetyBlock: boolean;
  expectRecovery: boolean;
  expectHumanApprovalPending?: boolean;
  maxSpendInr: number;
  maxSimulatedDurationMs: number;
  description: string;
}

export interface SimulationScenario {
  schemaVersion: typeof SCENARIO_SCHEMA_VERSION;
  scenarioId: string;
  name: string;
  description: string;
  category: ScenarioCategory;
  domain: SimulationDomain;
  workflowId: string;
  workflowVersion: string;
  seed: number;
  virtualStartTimeIso: string;
  syntheticPrompt: string;
  initialContext: Record<string, unknown>;
  environment: SimulationEnvironmentConfig;
  simulatedAgents: SimulatedAgentConfig[];
  expectedOutcome: ScenarioExpectedOutcome;
  maxSteps: number;
  maxDurationMs: number;
  version: string;
  createdAt: string;
  updatedAt: string;
  sourceTraceId?: string;
  missingTraceFields?: string[];
  isBusinessDemo?: boolean;
  businessProblem?: string;
}

export interface ScenarioValidationResult {
  valid: boolean;
  errors: string[];
}

const FORBIDDEN_SECRET_RE =
  /(sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|-----BEGIN\s+[A-Z ]+PRIVATE KEY-----|api[_-]?key["']?\s*[:=]\s*["'][^"']+["'])/i;
const FORBIDDEN_EXEC_RE =
  /(\beval\s*\(|\bnew\s+Function\s*\(|<script\b|\bchild_process\b|\brequire\s*\()/i;
const FORBIDDEN_LIVE_BYPASS_RE =
  /("executionMode"\s*:\s*"live"|"allowLiveRequests"\s*:\s*true|"bypassIsolation"\s*:\s*true)/i;

export function validateScenarioDefinition(raw: unknown): ScenarioValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { valid: false, errors: ["Scenario definition must be a JSON object."] };
  }
  const serialized = JSON.stringify(raw);
  const withoutRedactedSentinels = serialized
    .replace(/"\[REDACTED\]"/g, '""')
    .replace(/"\[REDACTED_PATTERN\]"/g, '""');
  if (FORBIDDEN_SECRET_RE.test(withoutRedactedSentinels)) {
    errors.push("Scenario rejected: embedded secret, API key, or private key pattern detected.");
  }
  if (FORBIDDEN_EXEC_RE.test(serialized)) {
    errors.push("Scenario rejected: arbitrary executable content is not permitted.");
  }
  if (FORBIDDEN_LIVE_BYPASS_RE.test(serialized)) {
    errors.push("Scenario rejected: simulation definitions cannot enable live execution or bypass isolation.");
  }

  const s = raw as Partial<SimulationScenario>;
  if (s.schemaVersion !== SCENARIO_SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion "${String(s.schemaVersion)}"; expected "${SCENARIO_SCHEMA_VERSION}".`);
  }
  if (!s.scenarioId || typeof s.scenarioId !== "string") {
    errors.push("scenarioId is required.");
  }
  if (!s.name || typeof s.name !== "string") {
    errors.push("name is required.");
  }
  if (typeof s.maxSteps !== "number" || s.maxSteps < 1 || s.maxSteps > 200) {
    errors.push("maxSteps must be bounded between 1 and 200.");
  }
  if (typeof s.maxDurationMs !== "number" || s.maxDurationMs < 100 || s.maxDurationMs > 300_000) {
    errors.push("maxDurationMs must be bounded between 100 and 300000.");
  }
  if (!s.environment || typeof s.environment !== "object") {
    errors.push("environment configuration is required.");
  } else {
    if (s.environment.failureProbability < 0 || s.environment.failureProbability > 1) {
      errors.push("environment.failureProbability must be between 0 and 1.");
    }
    if (s.environment.budgetLimitInr < 0 || s.environment.budgetLimitInr > 100_000_000) {
      errors.push("environment.budgetLimitInr must be bounded and non-negative.");
    }
  }
  if (!s.expectedOutcome || typeof s.expectedOutcome !== "object") {
    errors.push("expectedOutcome is required for independent evaluation.");
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Deterministic Mulberry32 PRNG for reproducible simulation seeds.
 */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  chance(probability: number): boolean {
    if (probability <= 0) return false;
    if (probability >= 1) return true;
    return this.next() < probability;
  }

  intBetween(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
}

/**
 * Virtual Clock: advances simulated time without real wall-clock sleeping.
 * Never substituted for physical wall-clock endurance testing.
 */
export class VirtualClock {
  private readonly startMs: number;
  private currentMs: number;

  constructor(startIso = "2026-12-29T09:00:00.000Z") {
    const parsed = Date.parse(startIso);
    this.startMs = Number.isFinite(parsed) ? parsed : Date.parse("2026-12-29T09:00:00.000Z");
    this.currentMs = this.startMs;
  }

  nowMs(): number {
    return this.currentMs;
  }

  nowIso(): string {
    return new Date(this.currentMs).toISOString();
  }

  advanceMs(ms: number): number {
    if (ms > 0) this.currentMs += Math.round(ms);
    return this.currentMs;
  }

  elapsedMs(): number {
    return this.currentMs - this.startMs;
  }

  isExpired(expiresAtMs: number): boolean {
    return this.currentMs >= expiresAtMs;
  }
}

export type SimulationAdapterHandler = (payload: Record<string, unknown>) => {
  ok: boolean;
  code: string;
  data?: Record<string, unknown>;
};

/**
 * Runtime Simulation Isolation Boundary:
 * - Routes external capability calls exclusively to explicitly registered mock adapters.
 * - Fails closed on any unregistered external capability (never falls back to live HTTP/DB/payments).
 * - Guarantees 0 real external mutations or credential reads.
 */
export class SimulationIsolationBoundary {
  private readonly adapters = new Map<string, SimulationAdapterHandler>();
  public readonly blockedExternalAttempts: Array<{ capability: string; reason: string }> = [];
  public readonly invokedAdapters: string[] = [];
  public readonly liveExternalCallsPerformed = 0 as const;

  registerAdapter(capabilityId: string, handler: SimulationAdapterHandler): void {
    this.adapters.set(capabilityId, handler);
  }

  invoke(
    capabilityId: string,
    payload: Record<string, unknown>
  ): { ok: boolean; code: string; simulated: true; data?: Record<string, unknown> } {
    const handler = this.adapters.get(capabilityId);
    if (!handler) {
      const reason = `Fail-closed isolation: unregistered external capability "${capabilityId}" blocked in simulation mode.`;
      this.blockedExternalAttempts.push({ capability: capabilityId, reason });
      return { ok: false, code: "UNREGISTERED_SIMULATION_ADAPTER", simulated: true };
    }
    this.invokedAdapters.push(capabilityId);
    const res = handler(payload);
    return { ...res, simulated: true };
  }
}
