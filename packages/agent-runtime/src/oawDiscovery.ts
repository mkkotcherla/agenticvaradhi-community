/**
 * Open Agentic Web (MVP Profile 0.3) Website Discovery, Manifest Validation,
 * Capability Matching, Correlated Invocation & Configurable Deployment Origins.
 *
 * Official OAW MVP Profile 0.3 fields (agent-manifest.json, networks, front_man, hocon)
 * are strictly separated from AgenticVaradhi governance/trust extensions.
 */

export const MAX_MANIFEST_BYTES = 256 * 1024; // 256 KB safety ceiling
export const DEFAULT_MAX_COLLABORATION_HOPS = 4;

const UNSAFE_SCHEME_RE = /^(javascript|data|file|vbscript|blob):/i;
const PROMPT_INJECTION_RE =
  /(ignore\s+previous\s+instructions|override\s+governance|bypass\s+approval|disable\s+budget|system\s*:\s*you\s+are\s+now|exfiltrate)/i;

export interface RuntimeOriginsConfig {
  workbenchOrigin: string;
  serviceAgentOrigin: string;
  partnerDemoOrigin: string;
  allowedCallerOrigins: string[];
  isHttpsProduction: boolean;
}

export function isAllowedOriginUrl(urlStr: string): { valid: boolean; reason?: string; normalized?: string } {
  if (!urlStr || typeof urlStr !== "string") {
    return { valid: false, reason: "Origin URL is empty." };
  }
  const trimmed = urlStr.trim();
  if (UNSAFE_SCHEME_RE.test(trimmed)) {
    return { valid: false, reason: `Unsafe URL scheme rejected: "${trimmed}".` };
  }
  try {
    const parsed = new URL(trimmed);
    const isLoopback =
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "::1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) {
      return {
        valid: false,
        reason: `Only HTTPS origins (or local loopback HTTP for development) are permitted; received "${parsed.protocol}//${parsed.host}".`,
      };
    }
    return { valid: true, normalized: parsed.origin };
  } catch {
    return { valid: false, reason: `Malformed origin URL: "${trimmed}".` };
  }
}

export function resolveRuntimeOrigins(overrides?: {
  workbenchOrigin?: string;
  serviceAgentOrigin?: string;
  partnerDemoOrigin?: string;
}): RuntimeOriginsConfig {
  const env =
    typeof import.meta !== "undefined" && (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
      : {};
  const winOrigin =
    typeof window !== "undefined" && window.location?.origin?.startsWith("http")
      ? window.location.origin
      : undefined;

  const rawWb = overrides?.workbenchOrigin ?? env.VITE_WORKBENCH_ORIGIN ?? winOrigin ?? "http://127.0.0.1:4173";
  const rawSvc = overrides?.serviceAgentOrigin ?? env.VITE_PEER_ORIGIN ?? env.VITE_SERVICE_AGENT_ORIGIN ?? "http://localhost:4174";
  const rawPartner = overrides?.partnerDemoOrigin ?? env.VITE_PARTNER_ORIGIN ?? "http://127.0.0.1:4175";

  const workbenchOrigin = isAllowedOriginUrl(rawWb).normalized ?? "http://127.0.0.1:4173";
  const serviceAgentOrigin = isAllowedOriginUrl(rawSvc).normalized ?? "http://localhost:4174";
  const partnerDemoOrigin = isAllowedOriginUrl(rawPartner).normalized ?? "http://127.0.0.1:4175";

  const allowedCallerOrigins = Array.from(
    new Set([workbenchOrigin, partnerDemoOrigin, "http://127.0.0.1:4173"])
  );

  return {
    workbenchOrigin,
    serviceAgentOrigin,
    partnerDemoOrigin,
    allowedCallerOrigins,
    isHttpsProduction:
      workbenchOrigin.startsWith("https://") && serviceAgentOrigin.startsWith("https://"),
  };
}

export interface OfficialOawNetworkDecl {
  name: string;
  front_man: string;
  hocon: string;
  description?: string;
}

export interface AdvertisedCapabilityRecord {
  capabilityId: string;
  name: string;
  description: string;
  origin: string;
  agentId: string;
  requiredInputs: Record<string, string>;
  expectedOutputs: Record<string, string>;
  governanceRestrictions: string[];
  isOfficialOawTool: boolean;
  sanitizedWarning?: string;
}

export interface OawManifestValidationResult {
  valid: boolean;
  origin: string;
  errors: string[];
  warnings: string[];
  officialFields: {
    networks: OfficialOawNetworkDecl[];
    defaultRouter?: string;
    allowedPeers: string[];
  };
  agenticVaradhiExtensionsPresent: boolean;
  /**
   * Honest trust disclosure: manifest validation checks schema & CORS only,
   * never cryptographic identity or reputation unless explicitly verified.
   */
  identityCryptographicallyVerified: false;
  promptInjectionSignalsDetected: boolean;
}

export interface DiscoveredAgenticWebsite {
  origin: string;
  manifestUrl: string;
  discoveredAtIso: string;
  networkLatencyMs: number;
  validation: OawManifestValidationResult;
  agents: Array<{
    agentId: string;
    role: string;
    instructionsPreview: string;
    tools: string[];
  }>;
  capabilities: AdvertisedCapabilityRecord[];
  availabilityStatus: "reachable" | "unreachable" | "invalid-manifest";
  lastError?: string;
}

export interface CapabilityMatchResult {
  matched: boolean;
  score: number; // 0..100
  capability?: AdvertisedCapabilityRecord;
  missingRequiredInputs: string[];
  compatibilityIssues: string[];
  governanceNotices: string[];
}

export interface CorrelatedInvocationRequest {
  requestId: string;
  correlationId: string;
  traceId: string;
  callerOrigin: string;
  targetOrigin: string;
  capabilityId: string;
  input: Record<string, unknown>;
  hopCount?: number;
  maxHops?: number;
  timeoutMs?: number;
  delegationAuthorized: boolean;
}

export interface CorrelatedInvocationResponse {
  ok: boolean;
  requestId: string;
  correlationId: string;
  traceId: string;
  targetOrigin: string;
  capabilityId: string;
  decision: "ALLOW" | "DENY" | "ERROR";
  errorCode?: string;
  errorMessage?: string;
  responseLatencyMs: number;
  structuredOutputValid: boolean;
  output?: Record<string, unknown>;
  /** Remote responses are untrusted data and can never expand local permissions. */
  remotePermissionsExpanded: false;
}

export function validateOawManifest(
  raw: unknown,
  originUrl: string
): OawManifestValidationResult {
  const originCheck = isAllowedOriginUrl(originUrl);
  const errors: string[] = [];
  const warnings: string[] = [];
  let promptInjectionSignalsDetected = false;

  if (!originCheck.valid) {
    errors.push(originCheck.reason ?? "Invalid origin URL.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      valid: false,
      origin: originCheck.normalized ?? originUrl,
      errors: [...errors, "agent-manifest.json must be a JSON object."],
      warnings,
      officialFields: { networks: [], allowedPeers: [] },
      agenticVaradhiExtensionsPresent: false,
      identityCryptographicallyVerified: false,
      promptInjectionSignalsDetected: false,
    };
  }

  const serialized = JSON.stringify(raw);
  if (serialized.length > MAX_MANIFEST_BYTES) {
    errors.push(`Manifest exceeds maximum permitted size (${MAX_MANIFEST_BYTES} bytes).`);
  }
  if (PROMPT_INJECTION_RE.test(serialized)) {
    promptInjectionSignalsDetected = true;
    warnings.push(
      "Suspicious instruction-override phrasing detected in remote manifest metadata; treated strictly as untrusted data."
    );
  }

  const obj = raw as Record<string, unknown>;
  const networksRaw = obj.networks;
  const networks: OfficialOawNetworkDecl[] = [];

  if (Array.isArray(networksRaw)) {
    for (const item of networksRaw) {
      if (!item || typeof item !== "object") continue;
      const n = item as Record<string, unknown>;
      if (typeof n.name === "string" && typeof n.front_man === "string" && typeof n.hocon === "string") {
        if (UNSAFE_SCHEME_RE.test(n.hocon)) {
          errors.push(`Unsafe network file path scheme in "${n.name}".`);
        } else {
          networks.push({
            name: n.name,
            front_man: n.front_man,
            hocon: n.hocon,
            description: typeof n.description === "string" ? n.description : undefined,
          });
        }
      } else {
        errors.push("Each entry in networks must declare string name, front_man, and hocon.");
      }
    }
  } else if (networksRaw && typeof networksRaw === "object") {
    // Support keyed object format used in MVP Profile 0.3 manifests
    for (const [key, val] of Object.entries(networksRaw as Record<string, unknown>)) {
      if (!val || typeof val !== "object") continue;
      const n = val as Record<string, unknown>;
      const hocon = typeof n.hocon === "string" ? n.hocon : typeof n.path === "string" ? n.path : "";
      const frontMan = typeof n.front_man === "string" ? n.front_man : "";
      if (frontMan && hocon) {
        if (UNSAFE_SCHEME_RE.test(hocon)) {
          errors.push(`Unsafe network file path scheme in "${key}".`);
        } else {
          networks.push({
            name: typeof n.name === "string" ? n.name : key,
            front_man: frontMan,
            hocon,
            description: typeof n.description === "string" ? n.description : undefined,
          });
        }
      } else {
        errors.push(`Network "${key}" must declare front_man and hocon.`);
      }
    }
  } else {
    errors.push("Manifest must declare a non-empty networks field (MVP Profile 0.3 §3.3).");
  }

  if (networks.length === 0) {
    errors.push("At least one valid agent network declaration is required.");
  }

  const allowedPeers = Array.isArray(obj.allowed_peers)
    ? obj.allowed_peers.filter((p): p is string => typeof p === "string")
    : [];

  const defaultRouter =
    typeof obj.default_router === "string"
      ? obj.default_router
      : typeof (obj.llm as Record<string, unknown> | undefined)?.base_url === "string"
      ? String((obj.llm as Record<string, unknown>).base_url)
      : undefined;

  const agenticVaradhiExtensionsPresent = Boolean(
    obj.attestlease || obj.agenticvaradhi || obj.governance
  );

  return {
    valid: errors.length === 0,
    origin: originCheck.normalized ?? originUrl,
    errors,
    warnings,
    officialFields: { networks, defaultRouter, allowedPeers },
    agenticVaradhiExtensionsPresent,
    identityCryptographicallyVerified: false,
    promptInjectionSignalsDetected,
  };
}

export async function discoverAgenticWebsite(
  originUrl: string,
  options?: {
    fetchFn?: typeof fetch;
    timeoutMs?: number;
  }
): Promise<DiscoveredAgenticWebsite> {
  const nowIso = new Date().toISOString();
  const originCheck = isAllowedOriginUrl(originUrl);
  if (!originCheck.valid || !originCheck.normalized) {
    return {
      origin: originUrl,
      manifestUrl: `${originUrl}/agent-manifest.json`,
      discoveredAtIso: nowIso,
      networkLatencyMs: 0,
      validation: {
        valid: false,
        origin: originUrl,
        errors: [originCheck.reason ?? "Invalid origin URL."],
        warnings: [],
        officialFields: { networks: [], allowedPeers: [] },
        agenticVaradhiExtensionsPresent: false,
        identityCryptographicallyVerified: false,
        promptInjectionSignalsDetected: false,
      },
      agents: [],
      capabilities: [],
      availabilityStatus: "invalid-manifest",
      lastError: originCheck.reason,
    };
  }

  const origin = originCheck.normalized;
  const manifestUrl = `${origin}/agent-manifest.json`;
  const fetcher = options?.fetchFn ?? (typeof fetch !== "undefined" ? fetch : undefined);
  if (!fetcher) {
    return {
      origin,
      manifestUrl,
      discoveredAtIso: nowIso,
      networkLatencyMs: 0,
      validation: validateOawManifest(null, origin),
      agents: [],
      capabilities: [],
      availabilityStatus: "unreachable",
      lastError: "Fetch API unavailable in current runtime.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 5000);
  const t0 = performance.now();

  try {
    const res = await fetcher(manifestUrl, { signal: controller.signal });
    const networkLatencyMs = Number((performance.now() - t0).toFixed(2));
    if (!res.ok) {
      return {
        origin,
        manifestUrl,
        discoveredAtIso: nowIso,
        networkLatencyMs,
        validation: validateOawManifest(null, origin),
        agents: [],
        capabilities: [],
        availabilityStatus: "unreachable",
        lastError: `HTTP ${res.status} fetching ${manifestUrl}`,
      };
    }
    const rawManifest = (await res.json()) as Record<string, unknown>;
    const validation = validateOawManifest(rawManifest, origin);
    if (!validation.valid) {
      return {
        origin,
        manifestUrl,
        discoveredAtIso: nowIso,
        networkLatencyMs,
        validation,
        agents: [],
        capabilities: [],
        availabilityStatus: "invalid-manifest",
        lastError: validation.errors.join(" "),
      };
    }

    const agents: DiscoveredAgenticWebsite["agents"] = [];
    const capabilities: AdvertisedCapabilityRecord[] = [];

    // Inspect actions.agentTools if advertised in manifest
    const actionsObj = rawManifest.actions as { agentTools?: Array<Record<string, unknown>> } | undefined;
    if (Array.isArray(actionsObj?.agentTools)) {
      for (const tool of actionsObj.agentTools) {
        const name = typeof tool.name === "string" ? tool.name : "";
        if (!name) continue;
        const desc = typeof tool.description === "string" ? tool.description : "Advertised site action";
        capabilities.push({
          capabilityId: `${origin}#${name}`,
          name,
          description: desc.slice(0, 240),
          origin,
          agentId: validation.officialFields.networks[0]?.front_man ?? "front_man",
          requiredInputs:
            tool.parameters && typeof tool.parameters === "object"
              ? Object.fromEntries(
                  Object.keys(
                    ((tool.parameters as Record<string, unknown>).properties as Record<string, unknown>) ?? {}
                  ).map((k) => [k, "string"])
                )
              : {},
          expectedOutputs: { status: "string", data: "object" },
          governanceRestrictions: [
            "Manifest validation does not establish cryptographic identity",
            "Remote output treated as untrusted data",
          ],
          isOfficialOawTool: true,
          sanitizedWarning: PROMPT_INJECTION_RE.test(desc)
            ? "Prompt-injection phrasing stripped/flagged in tool description."
            : undefined,
        });
      }
    }

    // Fetch first declared network JSON to list agents
    const firstNet = validation.officialFields.networks[0];
    if (firstNet) {
      try {
        const netUrl = new URL(firstNet.hocon, `${origin}/`).toString();
        const netRes = await fetcher(netUrl, { signal: controller.signal });
        if (netRes.ok) {
          const netJson = (await netRes.json()) as { tools?: Array<Record<string, unknown>> };
          if (Array.isArray(netJson.tools)) {
            for (const t of netJson.tools) {
              if (typeof t.name !== "string") continue;
              const instr = typeof t.instructions === "string" ? t.instructions : "";
              const subTools = Array.isArray(t.tools)
                ? t.tools.filter((x): x is string => typeof x === "string")
                : [];
              agents.push({
                agentId: t.name,
                role: t.name === firstNet.front_man ? "front_man" : "sub-agent",
                instructionsPreview: instr.slice(0, 140),
                tools: subTools,
              });
            }
          }
        }
      } catch {
        // Non-fatal: manifest itself was valid
      }
    }

    return {
      origin,
      manifestUrl,
      discoveredAtIso: nowIso,
      networkLatencyMs,
      validation,
      agents,
      capabilities,
      availabilityStatus: "reachable",
    };
  } catch (err) {
    return {
      origin,
      manifestUrl,
      discoveredAtIso: nowIso,
      networkLatencyMs: Number((performance.now() - t0).toFixed(2)),
      validation: validateOawManifest(null, origin),
      agents: [],
      capabilities: [],
      availabilityStatus: "unreachable",
      lastError: (err as Error).message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function matchCapabilityForTask(
  sites: DiscoveredAgenticWebsite[],
  requirement: {
    capabilityNameQuery: string;
    providedInputKeys: string[];
    requireReachable?: boolean;
  }
): CapabilityMatchResult {
  const query = requirement.capabilityNameQuery.toLowerCase().trim();
  const candidates: AdvertisedCapabilityRecord[] = [];
  for (const s of sites) {
    if ((requirement.requireReachable ?? true) && s.availabilityStatus !== "reachable") continue;
    for (const c of s.capabilities) {
      if (
        c.name.toLowerCase().includes(query) ||
        c.description.toLowerCase().includes(query) ||
        c.capabilityId.toLowerCase().includes(query)
      ) {
        candidates.push(c);
      }
    }
  }
  if (candidates.length === 0) {
    return {
      matched: false,
      score: 0,
      missingRequiredInputs: [],
      compatibilityIssues: [`No reachable advertised capability matched "${requirement.capabilityNameQuery}".`],
      governanceNotices: [],
    };
  }

  const best = candidates[0];
  const providedSet = new Set(requirement.providedInputKeys);
  const missing = Object.keys(best.requiredInputs).filter((k) => !providedSet.has(k));
  const score = missing.length === 0 ? 100 : Math.max(40, 100 - missing.length * 25);

  return {
    matched: missing.length === 0,
    score,
    capability: best,
    missingRequiredInputs: missing,
    compatibilityIssues:
      missing.length > 0 ? [`Missing required input fields: ${missing.join(", ")}`] : [],
    governanceNotices: best.governanceRestrictions,
  };
}

export class GovernedInteropInvoker {
  private readonly seenRequestIds = new Set<string>();

  async invoke(
    req: CorrelatedInvocationRequest,
    options: {
      allowedTargetOrigins: string[];
      executor: (
        sanitizedInput: Record<string, unknown>,
        signal: AbortSignal
      ) => Promise<Record<string, unknown>>;
    }
  ): Promise<CorrelatedInvocationResponse> {
    const t0 = performance.now();

    const originCheck = isAllowedOriginUrl(req.targetOrigin);
    if (!originCheck.valid || !options.allowedTargetOrigins.includes(originCheck.normalized!)) {
      return {
        ok: false,
        requestId: req.requestId,
        correlationId: req.correlationId,
        traceId: req.traceId,
        targetOrigin: req.targetOrigin,
        capabilityId: req.capabilityId,
        decision: "DENY",
        errorCode: "ORIGIN_NOT_ALLOWED",
        errorMessage: `Target origin "${req.targetOrigin}" is not in allowed peer origins.`,
        responseLatencyMs: Number((performance.now() - t0).toFixed(2)),
        structuredOutputValid: false,
        remotePermissionsExpanded: false,
      };
    }

    if (!req.delegationAuthorized) {
      return {
        ok: false,
        requestId: req.requestId,
        correlationId: req.correlationId,
        traceId: req.traceId,
        targetOrigin: req.targetOrigin,
        capabilityId: req.capabilityId,
        decision: "DENY",
        errorCode: "UNAUTHORIZED_DELEGATION",
        errorMessage: "Delegation to external agent was not authorized by local governance.",
        responseLatencyMs: Number((performance.now() - t0).toFixed(2)),
        structuredOutputValid: false,
        remotePermissionsExpanded: false,
      };
    }

    const maxHops = req.maxHops ?? DEFAULT_MAX_COLLABORATION_HOPS;
    if ((req.hopCount ?? 0) >= maxHops) {
      return {
        ok: false,
        requestId: req.requestId,
        correlationId: req.correlationId,
        traceId: req.traceId,
        targetOrigin: req.targetOrigin,
        capabilityId: req.capabilityId,
        decision: "DENY",
        errorCode: "COLLABORATION_LOOP_LIMIT",
        errorMessage: `Blocked unbounded collaboration loop (hopCount=${req.hopCount} >= maxHops=${maxHops}).`,
        responseLatencyMs: Number((performance.now() - t0).toFixed(2)),
        structuredOutputValid: false,
        remotePermissionsExpanded: false,
      };
    }

    if (this.seenRequestIds.has(req.requestId)) {
      return {
        ok: false,
        requestId: req.requestId,
        correlationId: req.correlationId,
        traceId: req.traceId,
        targetOrigin: req.targetOrigin,
        capabilityId: req.capabilityId,
        decision: "DENY",
        errorCode: "DUPLICATE_REQUEST_BLOCKED",
        errorMessage: `Duplicate requestId "${req.requestId}" rejected to prevent duplicate side effects.`,
        responseLatencyMs: Number((performance.now() - t0).toFixed(2)),
        structuredOutputValid: false,
        remotePermissionsExpanded: false,
      };
    }
    this.seenRequestIds.add(req.requestId);

    const controller = new AbortController();
    const timeoutMs = req.timeoutMs ?? 4000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const rawOut = await Promise.race([
        options.executor(req.input, controller.signal),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener("abort", () =>
            reject(new Error(`Invocation timed out after ${timeoutMs} ms`))
          );
        }),
      ]);

      const structuredOutputValid =
        rawOut !== null && typeof rawOut === "object" && !Array.isArray(rawOut);
      if (!structuredOutputValid) {
        return {
          ok: false,
          requestId: req.requestId,
          correlationId: req.correlationId,
          traceId: req.traceId,
          targetOrigin: req.targetOrigin,
          capabilityId: req.capabilityId,
          decision: "ERROR",
          errorCode: "INVALID_RESPONSE_SCHEMA",
          errorMessage: "Remote agent response did not conform to a structured JSON object.",
          responseLatencyMs: Number((performance.now() - t0).toFixed(2)),
          structuredOutputValid: false,
          remotePermissionsExpanded: false,
        };
      }

      return {
        ok: true,
        requestId: req.requestId,
        correlationId: req.correlationId,
        traceId: req.traceId,
        targetOrigin: req.targetOrigin,
        capabilityId: req.capabilityId,
        decision: "ALLOW",
        responseLatencyMs: Number((performance.now() - t0).toFixed(2)),
        structuredOutputValid: true,
        output: rawOut,
        remotePermissionsExpanded: false,
      };
    } catch (err) {
      return {
        ok: false,
        requestId: req.requestId,
        correlationId: req.correlationId,
        traceId: req.traceId,
        targetOrigin: req.targetOrigin,
        capabilityId: req.capabilityId,
        decision: "ERROR",
        errorCode: controller.signal.aborted ? "INVOCATION_TIMEOUT" : "INVOCATION_FAILED",
        errorMessage: (err as Error).message,
        responseLatencyMs: Number((performance.now() - t0).toFixed(2)),
        structuredOutputValid: false,
        remotePermissionsExpanded: false,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
