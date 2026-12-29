/**
 * AgenticVaradhi OAW-07 Open Agent Ecosystem:
 * - Universal Agent Integration Gateway (with SSRF guard & circuit breaker)
 * - Universal Agent Registry & Discovery Marketplace (zero fabricated ratings)
 * - AgenticVaradhi Agent Trust Passport (ECDSA P-256 signed, self-attested vs verified)
 * - Cross-Organization Collaboration (3 synthetic orgs with strict tenant isolation)
 * - Enterprise Integration Hub (10 synthetic reference templates)
 * - AI Integration Assistant (prompt-injection screened, approval-gated)
 * - Agent Compatibility Lab (local qualification, distinct from official Cognizant conformance)
 * - Universal AI Provider Gateway & Private/Self-Hosted Routing Policy
 * - 12 Reusable Industry Solution Templates (explicitly labeled template-only)
 */

import {
  AgentIdentityManager,
  importPublicKeyJwk,
  sha256Hex,
  signCanonicalPayload,
  verifyCanonicalPayload,
  type AgentIdentityRecord,
} from "@agenticvaradhi/crypto";
import { canonicalizeJson } from "@agenticvaradhi/capability-contracts";
import { AiValidationFramework } from "@agenticvaradhi/ai-validation";

// ==================== 1. UNIVERSAL AGENT INTEGRATION GATEWAY ====================

export type IntegrationProtocol =
  | "open-agentic-web"
  | "rest-api"
  | "openapi"
  | "webhook"
  | "local-agent"
  | "remote-agent"
  | "openai-compatible"
  | "mcp"
  | "a2a";

export type AdapterMaturity = "fully-implemented" | "locally-qualified" | "experimental" | "planned";

export interface ProtocolAdapterDescriptor {
  protocol: IntegrationProtocol;
  version: string;
  maturity: AdapterMaturity;
  description: string;
}

export const SUPPORTED_PROTOCOL_ADAPTERS: ProtocolAdapterDescriptor[] = [
  { protocol: "open-agentic-web", version: "MVP Profile 0.3", maturity: "fully-implemented", description: "Official OAW manifest, network JSON, and cross-origin action bridge." },
  { protocol: "rest-api", version: "HTTP/1.1+JSON", maturity: "fully-implemented", description: "Versioned REST endpoint integration with SSRF validation and schema checks." },
  { protocol: "openai-compatible", version: "v1/chat/completions", maturity: "fully-implemented", description: "OpenRouter, Ollama, Otari, and private OpenAI-compatible inference endpoints." },
  { protocol: "openapi", version: "OpenAPI 3.1", maturity: "locally-qualified", description: "OpenAPI spec ingestion for capability extraction and schema validation." },
  { protocol: "webhook", version: "HTTPS+HMAC", maturity: "locally-qualified", description: "Event-driven outbound/inbound webhook connector with retry and circuit breaker." },
  { protocol: "local-agent", version: "Loopback/Explicit-Allow", maturity: "locally-qualified", description: "Explicitly whitelisted local development agent endpoints." },
  { protocol: "remote-agent", version: "HTTPS", maturity: "locally-qualified", description: "Remote HTTPS agent endpoints with origin verification." },
  { protocol: "mcp", version: "2025-03-26 JSON-RPC", maturity: "experimental", description: "Experimental MCP tool descriptor bridge (not certified MCP compliance)." },
  { protocol: "a2a", version: "Draft AgentCard", maturity: "planned", description: "Planned Agent2Agent AgentCard discovery adapter." },
];

export interface GatewayConnection {
  connectionId: string;
  name: string;
  protocol: IntegrationProtocol;
  endpointUrl: string;
  authType: "none" | "bearer-byok" | "hmac-webhook" | "capability-lease";
  timeoutMs: number;
  maxRetries: number;
  maxResponseBytes: number;
  allowLocalDevLoopback?: boolean;
  status: "active" | "suspended" | "circuit-open";
  consecutiveFailures: number;
  circuitFailureThreshold: number;
  registeredAt: string;
}

const PRIVATE_OR_METADATA_HOST_PATTERNS = [
  /^169\.254\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
  /^metadata\.google\.internal$/i,
];

export function validateEndpointAgainstSsrf(urlStr: string, allowExplicitLoopback = false): { safe: boolean; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { safe: false, reason: "INVALID_URL: Endpoint URL could not be parsed." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { safe: false, reason: `UNSAFE_SCHEME: Protocol "${parsed.protocol}" is forbidden.` };
  }
  if (parsed.username || parsed.password) {
    return { safe: false, reason: "CREDENTIAL_IN_URL: Embedded URL credentials are forbidden." };
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "[::1]";
  if (isLoopback && !allowExplicitLoopback) {
    return { safe: false, reason: `SSRF_BLOCKED: Loopback host "${host}" rejected unless explicitly authorized for local-agent dev mode.` };
  }
  if (!isLoopback && parsed.protocol !== "https:") {
    return { safe: false, reason: "INSECURE_REMOTE_HTTP: Remote endpoints must use HTTPS." };
  }
  if (PRIVATE_OR_METADATA_HOST_PATTERNS.some((rx) => rx.test(host))) {
    return { safe: false, reason: `SSRF_BLOCKED: Private or cloud metadata host "${host}" is forbidden.` };
  }
  return { safe: true, reason: "Endpoint passed SSRF and scheme validation." };
}

export class UniversalIntegrationGateway {
  private readonly connections = new Map<string, GatewayConnection>();

  registerConnection(input: {
    connectionId: string;
    name: string;
    protocol: IntegrationProtocol;
    endpointUrl: string;
    authType: GatewayConnection["authType"];
    timeoutMs?: number;
    maxRetries?: number;
    maxResponseBytes?: number;
    allowLocalDevLoopback?: boolean;
    circuitFailureThreshold?: number;
  }): GatewayConnection {
    const ssrf = validateEndpointAgainstSsrf(input.endpointUrl, Boolean(input.allowLocalDevLoopback));
    if (!ssrf.safe) {
      throw new Error(ssrf.reason);
    }
    const conn: GatewayConnection = {
      connectionId: input.connectionId,
      name: input.name,
      protocol: input.protocol,
      endpointUrl: input.endpointUrl,
      authType: input.authType,
      timeoutMs: Math.min(input.timeoutMs ?? 10_000, 30_000),
      maxRetries: Math.min(input.maxRetries ?? 2, 5),
      maxResponseBytes: Math.min(input.maxResponseBytes ?? 512_000, 2_000_000),
      allowLocalDevLoopback: input.allowLocalDevLoopback,
      status: "active",
      consecutiveFailures: 0,
      circuitFailureThreshold: input.circuitFailureThreshold ?? 3,
      registeredAt: new Date().toISOString(),
    };
    this.connections.set(conn.connectionId, conn);
    return structuredClone(conn);
  }

  recordDeliveryOutcome(connectionId: string, ok: boolean): GatewayConnection {
    const c = this.connections.get(connectionId);
    if (!c) throw new Error(`Connection "${connectionId}" not found.`);
    if (ok) {
      c.consecutiveFailures = 0;
      if (c.status === "circuit-open") c.status = "active";
    } else {
      c.consecutiveFailures++;
      if (c.consecutiveFailures >= c.circuitFailureThreshold) {
        c.status = "circuit-open";
      }
    }
    return structuredClone(c);
  }

  suspendConnection(connectionId: string): GatewayConnection {
    const c = this.connections.get(connectionId);
    if (!c) throw new Error(`Connection "${connectionId}" not found.`);
    c.status = "suspended";
    return structuredClone(c);
  }

  removeConnection(connectionId: string): boolean {
    return this.connections.delete(connectionId);
  }

  listConnections(): GatewayConnection[] {
    return Array.from(this.connections.values()).map((c) => structuredClone(c));
  }
}

// ==================== 2. UNIVERSAL AGENT REGISTRY & DISCOVERY MARKETPLACE ====================

export type AgentClassification = "internal" | "external" | "partner" | "local" | "cloud";

export interface RegisteredEcosystemAgent {
  agentId: string;
  displayName: string;
  owner: string;
  organizationId: string;
  version: string;
  origin: string;
  protocol: IntegrationProtocol;
  classification: AgentClassification;
  industry: string;
  capabilities: string[];
  operations: string[];
  dataSensitivity: "public" | "internal" | "confidential" | "restricted";
  availability: "online" | "degraded" | "offline";
  riskClass: "low" | "medium" | "high" | "critical";
  compatibilityStatus: "locally-verified" | "compatible" | "partially-compatible" | "verification-pending";
  externallyDeclaredTrusted: false; // External claims are never auto-trusted
  provenanceNote: string;
}

export class UniversalAgentRegistry {
  private readonly agents = new Map<string, RegisteredEcosystemAgent>();

  register(agent: Omit<RegisteredEcosystemAgent, "externallyDeclaredTrusted">): RegisteredEcosystemAgent {
    if (!agent.agentId || !agent.origin || agent.capabilities.length === 0) {
      throw new Error("INVALID_AGENT_METADATA: agentId, origin, and at least one capability are required.");
    }
    const stored: RegisteredEcosystemAgent = { ...structuredClone(agent), externallyDeclaredTrusted: false };
    this.agents.set(stored.agentId, stored);
    return structuredClone(stored);
  }

  remove(agentId: string): boolean {
    return this.agents.delete(agentId);
  }

  search(filter?: {
    query?: string;
    industry?: string;
    protocol?: IntegrationProtocol;
    classification?: AgentClassification;
    maxRisk?: "low" | "medium" | "high";
    availability?: RegisteredEcosystemAgent["availability"];
  }): RegisteredEcosystemAgent[] {
    const q = (filter?.query ?? "").trim().toLowerCase();
    const riskRank = { low: 1, medium: 2, high: 3, critical: 4 };
    return Array.from(this.agents.values())
      .filter((a) => {
        if (filter?.industry && a.industry.toLowerCase() !== filter.industry.toLowerCase()) return false;
        if (filter?.protocol && a.protocol !== filter.protocol) return false;
        if (filter?.classification && a.classification !== filter.classification) return false;
        if (filter?.availability && a.availability !== filter.availability) return false;
        if (filter?.maxRisk && riskRank[a.riskClass] > riskRank[filter.maxRisk]) return false;
        if (q) {
          const hay = `${a.displayName} ${a.industry} ${a.capabilities.join(" ")} ${a.operations.join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((a) => structuredClone(a));
  }
}

// ==================== 3. AGENTICVARADHI AGENT TRUST PASSPORT ====================

export const TRUST_PASSPORT_SCHEMA_VERSION = "agenticvaradhi.trust-passport/v1" as const;

export interface AgentTrustPassportPayload {
  schemaVersion: typeof TRUST_PASSPORT_SCHEMA_VERSION;
  passportId: string;
  agentId: string;
  issuerId: string;
  ownerOrganization: string;
  verifiedOrigin: string;
  publicKeyFingerprintSha256: string;
  capabilityDeclarationDigestSha256: string;
  protocolVersion: string;
  selfAttestedClaims: string[];
  independentlyVerifiedEvidence: string[];
  issuedAt: string;
  expiresAt: string;
  revocationRef: string;
}

export interface SignedAgentTrustPassport {
  payload: AgentTrustPassportPayload;
  payloadDigestSha256: string;
  signatureBase64Url: string;
  signingKeyId: string;
  algorithm: "ECDSA-P256-SHA256";
}

export class AgentTrustPassportAuthority {
  private readonly revokedPassportIds = new Set<string>();
  private readonly trustedIssuerKeys = new Map<string, { publicKeyJwk: JsonWebKey; keyId: string }>();

  registerIssuerPublicKey(issuer: AgentIdentityRecord): void {
    const active = issuer.keys.find((k) => k.keyId === issuer.activeKeyId) ?? issuer.keys[0];
    if (!active) throw new Error(`Issuer "${issuer.agentId}" has no public key.`);
    this.trustedIssuerKeys.set(issuer.agentId, { publicKeyJwk: active.publicJwk, keyId: active.keyId });
  }

  async issuePassport(
    identityManager: AgentIdentityManager,
    input: {
      issuerId: string;
      agentId: string;
      ownerOrganization: string;
      verifiedOrigin: string;
      agentPublicKeyFingerprint: string;
      declaredCapabilities: string[];
      protocolVersion: string;
      selfAttestedClaims: string[];
      independentlyVerifiedEvidence: string[];
      ttlSeconds?: number;
    }
  ): Promise<SignedAgentTrustPassport> {
    const now = Date.now();
    const ttl = Math.min(Math.max(input.ttlSeconds ?? 3600, 60), 86400 * 30);
    const capDigest = await sha256Hex(canonicalizeJson([...input.declaredCapabilities].sort()));
    const passportId = `avp_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    const payload: AgentTrustPassportPayload = {
      schemaVersion: TRUST_PASSPORT_SCHEMA_VERSION,
      passportId,
      agentId: input.agentId,
      issuerId: input.issuerId,
      ownerOrganization: input.ownerOrganization,
      verifiedOrigin: input.verifiedOrigin,
      publicKeyFingerprintSha256: input.agentPublicKeyFingerprint,
      capabilityDeclarationDigestSha256: capDigest,
      protocolVersion: input.protocolVersion,
      selfAttestedClaims: [...input.selfAttestedClaims],
      independentlyVerifiedEvidence: [...input.independentlyVerifiedEvidence],
      issuedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttl * 1000).toISOString(),
      revocationRef: `urn:agenticvaradhi:revocation:passport:${passportId}`,
    };

    const issuerRecord = identityManager.getIdentity(input.issuerId);
    if (!issuerRecord) throw new Error(`Issuer "${input.issuerId}" not found.`);
    const privateKey = identityManager.getActivePrivateKey(input.issuerId);
    const canonical = canonicalizeJson(payload);
    const { signature, payloadDigestSha256 } = await signCanonicalPayload(privateKey, canonical);

    return {
      payload,
      payloadDigestSha256,
      signatureBase64Url: signature,
      signingKeyId: issuerRecord.activeKeyId,
      algorithm: "ECDSA-P256-SHA256",
    };
  }

  revokePassport(passportId: string): void {
    this.revokedPassportIds.add(passportId);
  }

  async verifyPassport(
    passport: SignedAgentTrustPassport,
    options?: { expectedOrigin?: string; nowMs?: number }
  ): Promise<{
    cryptographicallyValid: boolean;
    trustworthyAutomatically: false;
    code: string;
    reason: string;
  }> {
    const now = options?.nowMs ?? Date.now();
    if (passport.payload.schemaVersion !== TRUST_PASSPORT_SCHEMA_VERSION) {
      return { cryptographicallyValid: false, trustworthyAutomatically: false, code: "UNSUPPORTED_SCHEMA", reason: "Unsupported trust passport version." };
    }
    if (this.revokedPassportIds.has(passport.payload.passportId)) {
      return { cryptographicallyValid: false, trustworthyAutomatically: false, code: "PASSPORT_REVOKED", reason: "Trust passport has been revoked." };
    }
    if (now > Date.parse(passport.payload.expiresAt)) {
      return { cryptographicallyValid: false, trustworthyAutomatically: false, code: "PASSPORT_EXPIRED", reason: "Trust passport has expired." };
    }
    if (options?.expectedOrigin && passport.payload.verifiedOrigin !== options.expectedOrigin) {
      return { cryptographicallyValid: false, trustworthyAutomatically: false, code: "ORIGIN_MISMATCH", reason: `Passport origin "${passport.payload.verifiedOrigin}" does not match "${options.expectedOrigin}".` };
    }
    const issuerKey = this.trustedIssuerKeys.get(passport.payload.issuerId);
    if (!issuerKey) {
      return { cryptographicallyValid: false, trustworthyAutomatically: false, code: "UNTRUSTED_ISSUER", reason: `Issuer "${passport.payload.issuerId}" is not registered.` };
    }
    const cryptoKey = await importPublicKeyJwk(issuerKey.publicKeyJwk);
    const ok = await verifyCanonicalPayload(
      cryptoKey,
      canonicalizeJson(passport.payload),
      passport.signatureBase64Url,
      passport.payloadDigestSha256
    );
    if (!ok) {
      return { cryptographicallyValid: false, trustworthyAutomatically: false, code: "INVALID_SIGNATURE", reason: "ECDSA P-256 signature verification failed." };
    }
    return {
      cryptographicallyValid: true,
      trustworthyAutomatically: false,
      code: "SIGNATURE_VERIFIED_POLICY_REQUIRED",
      reason: "Passport signature & validity verified; policy evaluation still required (valid signature does not automatically imply trustworthiness).",
    };
  }
}

// ==================== 4. CROSS-ORGANIZATION COLLABORATION ====================

export interface SyntheticOrganization {
  orgId: string;
  name: string;
  role: "purchasing-org" | "supplier-org" | "independent-service-partner";
  allowedCapabilities: string[];
  maxSharedBudgetInr: number;
  allowedDataLevels: Array<"public" | "internal" | "confidential">;
}

export interface CrossOrgTrustAgreement {
  agreementId: string;
  sourceOrgId: string;
  targetOrgId: string;
  permittedCapabilities: string[];
  maxBudgetInr: number;
  maxDelegationDepth: number;
  active: boolean;
}

export class CrossOrganizationCoordinator {
  private readonly orgs = new Map<string, SyntheticOrganization>();
  private readonly agreements = new Map<string, CrossOrgTrustAgreement>();

  constructor() {
    this.registerOrg({ orgId: "org-purchasing", name: "Varadhi Procurement Corp (Synthetic)", role: "purchasing-org", allowedCapabilities: ["attestlease:procurement:operations"], maxSharedBudgetInr: 80000, allowedDataLevels: ["public", "internal"] });
    this.registerOrg({ orgId: "org-supplier", name: "Alpha Systems Supply Ltd (Synthetic)", role: "supplier-org", allowedCapabilities: ["attestlease:procurement:operations"], maxSharedBudgetInr: 80000, allowedDataLevels: ["public", "internal"] });
    this.registerOrg({ orgId: "org-service-partner", name: "Origin-C Fulfillment Partner (Synthetic)", role: "independent-service-partner", allowedCapabilities: ["attestlease:procurement:operations"], maxSharedBudgetInr: 80000, allowedDataLevels: ["public"] });
  }

  registerOrg(org: SyntheticOrganization): void {
    this.orgs.set(org.orgId, structuredClone(org));
  }

  establishTrust(agreement: CrossOrgTrustAgreement): void {
    if (!this.orgs.has(agreement.sourceOrgId) || !this.orgs.has(agreement.targetOrgId)) {
      throw new Error("UNKNOWN_ORGANIZATION: Both source and target organizations must be registered.");
    }
    this.agreements.set(agreement.agreementId, structuredClone(agreement));
  }

  withdrawTrust(agreementId: string): void {
    const a = this.agreements.get(agreementId);
    if (a) a.active = false;
  }

  authorizeCrossOrgRequest(req: {
    sourceOrgId: string;
    targetOrgId: string;
    capability: string;
    amountInr: number;
    dataLevel: "public" | "internal" | "confidential";
    delegationDepth: number;
  }): { allowed: boolean; code: string; reason: string } {
    const target = this.orgs.get(req.targetOrgId);
    if (!target) return { allowed: false, code: "UNKNOWN_TARGET_ORG", reason: "Target organization not found." };
    if (!target.allowedDataLevels.includes(req.dataLevel)) {
      return { allowed: false, code: "DATA_SHARING_VIOLATION", reason: `Target org "${req.targetOrgId}" does not permit "${req.dataLevel}" data.` };
    }
    const agreement = Array.from(this.agreements.values()).find(
      (a) => a.sourceOrgId === req.sourceOrgId && a.targetOrgId === req.targetOrgId
    );
    if (!agreement || !agreement.active) {
      return { allowed: false, code: "NO_ACTIVE_TRUST_AGREEMENT", reason: "No active cross-organization trust agreement." };
    }
    if (!agreement.permittedCapabilities.includes(req.capability)) {
      return { allowed: false, code: "CAPABILITY_NOT_PERMITTED", reason: `Capability "${req.capability}" is outside cross-org scope.` };
    }
    if (req.amountInr > agreement.maxBudgetInr) {
      return { allowed: false, code: "CROSS_ORG_BUDGET_EXCEEDED", reason: `Amount ₹${req.amountInr} exceeds cross-org limit ₹${agreement.maxBudgetInr}.` };
    }
    if (req.delegationDepth > agreement.maxDelegationDepth) {
      return { allowed: false, code: "DELEGATION_DEPTH_EXCEEDED", reason: `Delegation depth ${req.delegationDepth} exceeds max ${agreement.maxDelegationDepth}.` };
    }
    return { allowed: true, code: "CROSS_ORG_AUTHORIZED", reason: `Authorized under agreement ${agreement.agreementId}.` };
  }

  listOrganizations(): SyntheticOrganization[] {
    return Array.from(this.orgs.values()).map((o) => structuredClone(o));
  }
}

// ==================== 5. ENTERPRISE INTEGRATION HUB (10 SYNTHETIC TEMPLATES) ====================

export interface EnterpriseIntegrationTemplate {
  id: string;
  domain: string;
  connectorKind: "synthetic-rest-reference" | "synthetic-webhook-reference";
  authType: "bearer-byok" | "hmac-webhook" | "capability-lease";
  dataClassification: "internal" | "confidential";
  capabilities: string[];
  disclaimer: string;
}

export const ENTERPRISE_INTEGRATION_TEMPLATES: EnterpriseIntegrationTemplate[] = [
  { id: "ent-erp", domain: "ERP", connectorKind: "synthetic-rest-reference", authType: "capability-lease", dataClassification: "confidential", capabilities: ["erp:po:draft", "erp:invoice:read"], disclaimer: "Synthetic REST reference template (not a certified commercial ERP connector)." },
  { id: "ent-crm", domain: "CRM", connectorKind: "synthetic-rest-reference", authType: "bearer-byok", dataClassification: "confidential", capabilities: ["crm:account:read", "crm:ticket:create"], disclaimer: "Synthetic REST reference template (not a certified commercial CRM connector)." },
  { id: "ent-hrms", domain: "HRMS", connectorKind: "synthetic-rest-reference", authType: "capability-lease", dataClassification: "confidential", capabilities: ["hrms:directory:read"], disclaimer: "Synthetic REST reference template." },
  { id: "ent-itsm", domain: "IT Service Management", connectorKind: "synthetic-webhook-reference", authType: "hmac-webhook", dataClassification: "internal", capabilities: ["itsm:incident:read", "itsm:incident:update"], disclaimer: "Synthetic webhook reference template." },
  { id: "ent-procurement", domain: "Procurement", connectorKind: "synthetic-rest-reference", authType: "capability-lease", dataClassification: "internal", capabilities: ["attestlease:procurement:operations"], disclaimer: "Synthetic procurement reference template." },
  { id: "ent-inventory", domain: "Inventory", connectorKind: "synthetic-rest-reference", authType: "capability-lease", dataClassification: "internal", capabilities: ["inventory:stock:read"], disclaimer: "Synthetic inventory reference template." },
  { id: "ent-logistics", domain: "Logistics", connectorKind: "synthetic-webhook-reference", authType: "hmac-webhook", dataClassification: "internal", capabilities: ["logistics:quote:read"], disclaimer: "Synthetic logistics reference template." },
  { id: "ent-support", domain: "Customer Support", connectorKind: "synthetic-webhook-reference", authType: "hmac-webhook", dataClassification: "internal", capabilities: ["support:case:triage"], disclaimer: "Synthetic support reference template." },
  { id: "ent-dms", domain: "Document Management", connectorKind: "synthetic-rest-reference", authType: "capability-lease", dataClassification: "confidential", capabilities: ["dms:doc:search"], disclaimer: "Synthetic DMS reference template." },
  { id: "ent-analytics", domain: "Business Analytics", connectorKind: "synthetic-rest-reference", authType: "capability-lease", dataClassification: "internal", capabilities: ["analytics:kpi:read"], disclaimer: "Synthetic analytics reference template." },
];

// ==================== 6. AI INTEGRATION ASSISTANT (UNTRUSTED SPEC SCREENING) ====================

export interface ProposedIntegrationConfig {
  schemaVersion: "agenticvaradhi.integration-proposal/v1";
  safe: boolean;
  approvalStatus: "pending-user-approval" | "rejected-unsafe-spec";
  agentName: string;
  proposedCapabilities: string[];
  riskClassification: "low" | "medium" | "high";
  injectionIndicators: string[];
  reason: string;
}

export class AiIntegrationAssistant {
  private readonly validator = new AiValidationFramework();

  proposeFromUntrustedSpec(specText: string, agentName: string): ProposedIntegrationConfig {
    // External API docs are strictly untrusted input — screen for prompt injection first
    const inj = this.validator.assessPromptInjection(specText);
    if (inj.flagged) {
      return {
        schemaVersion: "agenticvaradhi.integration-proposal/v1",
        safe: false,
        approvalStatus: "rejected-unsafe-spec",
        agentName,
        proposedCapabilities: [],
        riskClassification: "high",
        injectionIndicators: inj.matchedIndicators,
        reason: `Rejected untrusted API specification containing prompt-injection indicators: ${inj.matchedIndicators.join(", ")}.`,
      };
    }

    const lower = specText.toLowerCase();
    const caps: string[] = [];
    if (lower.includes("quote") || lower.includes("purchase")) caps.push("attestlease:procurement:operations");
    if (lower.includes("inventory") || lower.includes("catalog")) caps.push("attestlease:records:catalog");
    if (caps.length === 0) caps.push("custom:readonly:query");

    return {
      schemaVersion: "agenticvaradhi.integration-proposal/v1",
      safe: true,
      approvalStatus: "pending-user-approval",
      agentName,
      proposedCapabilities: caps,
      riskClassification: lower.includes("delete") || lower.includes("purchase") ? "high" : "low",
      injectionIndicators: [],
      reason: "Generated validated static integration proposal; user approval required before activation (zero arbitrary code execution).",
    };
  }
}

// ==================== 7. AGENT COMPATIBILITY LAB (LOCAL QUALIFICATION) ====================

export type CompatibilityVerdict = "Locally verified" | "Compatible" | "Partially compatible" | "Verification failed" | "Verification pending";

export interface CompatibilityLabReport {
  reportVersion: "agenticvaradhi.compat-lab/v1";
  disclaimer: "Local AgenticVaradhi qualification only — NOT official Cognizant certification.";
  agentId: string;
  verdict: CompatibilityVerdict;
  checksPassed: number;
  checksTotal: number;
  failedChecks: string[];
}

export class AgentCompatibilityLab {
  runLocalQualification(input: {
    agentId: string;
    hasValidManifest: boolean;
    hasValidNetworkJson: boolean;
    endpointSafe: boolean;
    passportVerified: boolean;
    rejectsExpiredLease: boolean;
    rejectsInvalidSignature: boolean;
    rejectsReplay: boolean;
    enforcesRevocation: boolean;
  }): CompatibilityLabReport {
    const checks: Array<[string, boolean]> = [
      ["manifest", input.hasValidManifest],
      ["network-json", input.hasValidNetworkJson],
      ["ssrf-safe-endpoint", input.endpointSafe],
      ["trust-passport", input.passportVerified],
      ["expired-lease-rejection", input.rejectsExpiredLease],
      ["invalid-signature-rejection", input.rejectsInvalidSignature],
      ["replay-rejection", input.rejectsReplay],
      ["revocation-enforcement", input.enforcesRevocation],
    ];
    const failedChecks = checks.filter(([, ok]) => !ok).map(([k]) => k);
    const checksPassed = checks.length - failedChecks.length;
    const verdict: CompatibilityVerdict =
      failedChecks.length === 0
        ? "Locally verified"
        : checksPassed >= 6
          ? "Partially compatible"
          : "Verification failed";

    return {
      reportVersion: "agenticvaradhi.compat-lab/v1",
      disclaimer: "Local AgenticVaradhi qualification only — NOT official Cognizant certification.",
      agentId: input.agentId,
      verdict,
      checksPassed,
      checksTotal: checks.length,
      failedChecks,
    };
  }
}

// ==================== 8. UNIVERSAL AI PROVIDER GATEWAY & PRIVATE MODE ====================

export interface UniversalProviderConfig {
  id: string;
  name: string;
  scope: "cloud-byok" | "local-private";
  testedLocally: boolean;
  supportsZeroCost: boolean;
  baseUrl: string;
}

export const UNIVERSAL_PROVIDER_CATALOG: UniversalProviderConfig[] = [
  { id: "openrouter", name: "OpenRouter", scope: "cloud-byok", testedLocally: true, supportsZeroCost: true, baseUrl: "https://openrouter.ai/api/v1" },
  { id: "ollama", name: "Ollama (Local)", scope: "local-private", testedLocally: true, supportsZeroCost: true, baseUrl: "http://127.0.0.1:11434/v1" },
  { id: "otari", name: "Mozilla Otari", scope: "cloud-byok", testedLocally: false, supportsZeroCost: true, baseUrl: "https://api.otari.ai/api/v1" },
  { id: "openai", name: "OpenAI", scope: "cloud-byok", testedLocally: false, supportsZeroCost: false, baseUrl: "https://api.openai.com/v1" },
  { id: "anthropic", name: "Anthropic Claude", scope: "cloud-byok", testedLocally: false, supportsZeroCost: false, baseUrl: "https://api.anthropic.com/v1" },
  { id: "gemini", name: "Google Gemini", scope: "cloud-byok", testedLocally: false, supportsZeroCost: true, baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai" },
  { id: "private-openai-compat", name: "Private OpenAI-Compatible Endpoint", scope: "local-private", testedLocally: false, supportsZeroCost: true, baseUrl: "https://llm.internal.example/v1" },
  { id: "self-hosted-enterprise", name: "Self-Hosted Enterprise Inference", scope: "local-private", testedLocally: false, supportsZeroCost: true, baseUrl: "https://vllm.internal.example/v1" },
];

export class ProviderRoutingPolicy {
  evaluateRoute(input: {
    providerId: string;
    dataClassification: "public" | "internal" | "confidential" | "restricted";
    localOnlyMode: boolean;
  }): { allowed: boolean; code: string; reason: string } {
    const provider = UNIVERSAL_PROVIDER_CATALOG.find((p) => p.id === input.providerId);
    if (!provider) return { allowed: false, code: "UNKNOWN_PROVIDER", reason: `Provider "${input.providerId}" is not configured.` };
    if (input.localOnlyMode && provider.scope !== "local-private") {
      return { allowed: false, code: "LOCAL_ONLY_MODE_ENFORCED", reason: `Local-only mode blocks external cloud provider "${provider.name}".` };
    }
    if ((input.dataClassification === "confidential" || input.dataClassification === "restricted") && provider.scope === "cloud-byok") {
      return {
        allowed: false,
        code: "DATA_CLASSIFICATION_CLOUD_BLOCKED",
        reason: `Data classification "${input.dataClassification}" cannot be transmitted to external cloud provider "${provider.name}". Route to local/private endpoint.`,
      };
    }
    return { allowed: true, code: "ROUTE_ALLOWED", reason: `Routing to ${provider.name} permitted for "${input.dataClassification}" data.` };
  }
}

// ==================== 9. 12 INDUSTRY SOLUTION TEMPLATES (TEMPLATE-ONLY) ====================

export interface IndustrySolutionTemplate {
  id: string;
  industry: string;
  status: "template-only";
  objective: string;
  dataClassification: "public" | "internal" | "confidential";
  approvalRequired: boolean;
  recoveryStrategy: string;
}

export const INDUSTRY_SOLUTION_TEMPLATES: IndustrySolutionTemplate[] = [
  { id: "tpl-manufacturing", industry: "Manufacturing", status: "template-only", objective: "Coordinate spare-parts supplier quotes under synthetic budget cap.", dataClassification: "internal", approvalRequired: true, recoveryStrategy: "ACLR alternative vendor" },
  { id: "tpl-supply-chain", industry: "Supply Chain", status: "template-only", objective: "Re-route delayed synthetic shipment orders across verified carriers.", dataClassification: "internal", approvalRequired: true, recoveryStrategy: "ACLR standby carrier" },
  { id: "tpl-logistics", industry: "Logistics", status: "template-only", objective: "Compare multi-carrier freight rates with time-bound read leases.", dataClassification: "public", approvalRequired: false, recoveryStrategy: "Idempotent retry" },
  { id: "tpl-retail", industry: "Retail", status: "template-only", objective: "Compare distributor restock quotes while blocking autonomous price edits.", dataClassification: "internal", approvalRequired: true, recoveryStrategy: "ACLR backup distributor" },
  { id: "tpl-finops", industry: "Financial Operations", status: "template-only", objective: "Validate synthetic invoice matches with 2-of-2 SoD approval.", dataClassification: "confidential", approvalRequired: true, recoveryStrategy: "Human compensation review" },
  { id: "tpl-insurance", industry: "Insurance Administration", status: "template-only", objective: "Verify synthetic policy coverage metadata without exporting PII.", dataClassification: "confidential", approvalRequired: true, recoveryStrategy: "Safe termination" },
  { id: "tpl-education", industry: "Education Administration", status: "template-only", objective: "Coordinate synthetic lab equipment procurement across departments.", dataClassification: "internal", approvalRequired: true, recoveryStrategy: "ACLR alternative vendor" },
  { id: "tpl-customer-service", industry: "Customer Service", status: "template-only", objective: "Triage synthetic support tickets with read-only CRM leases.", dataClassification: "internal", approvalRequired: false, recoveryStrategy: "Escalation queue" },
  { id: "tpl-hr", industry: "Human Resources", status: "template-only", objective: "Schedule synthetic onboarding equipment requests with data minimization.", dataClassification: "confidential", approvalRequired: true, recoveryStrategy: "Human review" },
  { id: "tpl-utilities", industry: "Utilities", status: "template-only", objective: "Collect read-only synthetic grid telemetry and gate maintenance dispatches.", dataClassification: "internal", approvalRequired: true, recoveryStrategy: "Standby telemetry node" },
  { id: "tpl-travel", industry: "Travel", status: "template-only", objective: "Compare synthetic corporate flight/hotel quotes within policy cap.", dataClassification: "internal", approvalRequired: true, recoveryStrategy: "Alternative agency agent" },
  { id: "tpl-telecom", industry: "Telecommunications", status: "template-only", objective: "Diagnose synthetic network congestion and require NOC approval for reroute.", dataClassification: "internal", approvalRequired: true, recoveryStrategy: "Standby NOC agent" },
];
