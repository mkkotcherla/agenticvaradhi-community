/**
 * Centralized Plain-Language Business Terminology Registry & Explainable Event Translator.
 * Translates technical security/protocol terms into clear business language in Business mode
 * while preserving exact technical identifiers in Developer mode.
 */
export interface TerminologyEntry {
  technicalTerm: string;
  businessLabel: string;
  businessExplanation: string;
  builderExplanation: string;
  technicalExplanation: string;
}

export const BUSINESS_TERMINOLOGY_REGISTRY: TerminologyEntry[] = [
  {
    technicalTerm: "Cross-Origin Supplier Discovery",
    businessLabel: "Find suppliers",
    businessExplanation: "Searches verified partner websites to find suppliers that can fulfill your request.",
    builderExplanation: "Queries the Universal Agent Registry and OAW manifests across configured origins.",
    technicalExplanation: "Discovers cross-origin Open Agentic Web agents via agent-manifest.json and links.json with CORS verification.",
  },
  {
    technicalTerm: "Capability Handshake",
    businessLabel: "Verify connection",
    businessExplanation: "Confirms the partner service is genuine and agrees on what actions are allowed.",
    builderExplanation: "Validates endpoint capabilities, schemas, and trust bootstrap keys before calling tools.",
    technicalExplanation: "Performs origin-pinned postMessage/HTTP capability discovery and public-key issuer verification.",
  },
  {
    technicalTerm: "Capability Lease",
    businessLabel: "Temporary permission",
    businessExplanation: "A time-limited digital pass that lets an assistant perform only one specific approved task.",
    builderExplanation: "Scoped, expiring authorization token binding capability, operations, resources, and TTL.",
    technicalExplanation: "ECDSA P-256 signed attestlease.capability-lease/v1 envelope with single-use nonce and monotonic attenuation.",
  },
  {
    technicalTerm: "Deterministic Policy Enforcement",
    businessLabel: "Enforce safety rules",
    businessExplanation: "Checks your spending limits and company rules automatically before any action runs.",
    builderExplanation: "Runs the 19-dimension BusinessPolicyEngine with deny-by-default precedence.",
    technicalExplanation: "Deterministic rule evaluation independent of LLM availability; AI recommendations never override policy decisions.",
  },
  {
    technicalTerm: "Prompt Injection",
    businessLabel: "Suspicious instructions",
    businessExplanation: "Hidden or deceptive instructions attempting to trick an AI assistant into doing something unsafe.",
    builderExplanation: "Untrusted text patterns flagged by AiValidationFramework before tool invocation.",
    technicalExplanation: "Adversarial instruction override payload detected by deterministic pattern + policy guardrails.",
  },
  {
    technicalTerm: "Adversarial Agent",
    businessLabel: "Unsafe AI assistant or service",
    businessExplanation: "An external service or assistant that tried to break your rules or exceed your budget.",
    builderExplanation: "An external partner endpoint flagged for policy violation, tampering, or injection.",
    technicalExplanation: "Untrusted or compromised principal subject to deterministic DENY and lifecycle quarantine.",
  },
  {
    technicalTerm: "Quarantine",
    businessLabel: "Block unsafe service",
    businessExplanation: "Immediately stops an unsafe service from taking any further actions until a person reviews it.",
    builderExplanation: "Moves an agent principal to quarantined lifecycle state and revokes active leases.",
    technicalExplanation: "Authoritative lifecycle isolation with cascading descendant lease revocation; self-restoration forbidden.",
  },
  {
    technicalTerm: "Execution Receipt",
    businessLabel: "Activity verification record",
    businessExplanation: "A tamper-proof record showing exactly what happened, when, and which rules were checked.",
    builderExplanation: "Structured audit entry stored in the ExecutionEvidenceLedger with correlation ID.",
    technicalExplanation: "SHA-256 hash-chained immutable ledger record binding context snapshot digest and policy verdict.",
  },
  {
    technicalTerm: "Deterministic Fallback",
    businessLabel: "Rule-based execution",
    businessExplanation: "Runs your workflow using reliable built-in rules when an external AI model is unavailable.",
    builderExplanation: "Executes validated workflow templates and policy rules without requiring remote LLM calls.",
    technicalExplanation: "Zero-cost provider-independent execution path preserving full cryptographic and policy enforcement.",
  },
  {
    technicalTerm: "BLOCKED_AS_EXPECTED",
    businessLabel: "Threat prevented",
    businessExplanation: "Safety rules successfully stopped an unsafe or over-budget action before any harm occurred.",
    builderExplanation: "Expected security denial confirming policy/budget/injection guardrail enforcement.",
    technicalExplanation: "Deterministic DENY verdict emitted by verification or policy engine with zero state mutation.",
  },
  {
    technicalTerm: "ACLR Recovery",
    businessLabel: "Safe automatic recovery",
    businessExplanation: "Finds a safe alternative supplier or path when the first option fails, without losing your rules.",
    builderExplanation: "Authorization-Aware Recovery Agent re-plans failed tasks and requests fresh attenuated leases.",
    technicalExplanation: "Re-validates context freshness, budget balance, and non-reusable leases before delegating to an alternate principal.",
  },
  {
    technicalTerm: "Selective Context Disclosure",
    businessLabel: "Share only needed details",
    businessExplanation: "Shares only the minimum information an assistant needs, keeping private company data hidden.",
    builderExplanation: "Filters context records by role, capability, sensitivity, and organization boundary.",
    technicalExplanation: "Deterministic 15-layer context snapshot builder with cross-org redaction and SHA-256 digest binding.",
  },
];

export function translateToBusinessTerm(technicalText: string): string {
  let result = technicalText;
  for (const entry of BUSINESS_TERMINOLOGY_REGISTRY) {
    const re = new RegExp(entry.technicalTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    result = result.replace(re, entry.businessLabel);
  }
  return result;
}

export function getTerminologyEntry(term: string): TerminologyEntry | undefined {
  const lower = term.toLowerCase();
  return BUSINESS_TERMINOLOGY_REGISTRY.find(
    (e) => e.technicalTerm.toLowerCase() === lower || e.businessLabel.toLowerCase() === lower
  );
}

export interface ExplainableDecision {
  whatHappened: string;
  whyItHappened: string;
  informationUsed: string;
  businessRuleApplied: string;
  whatWasPrevented: string;
  nextActionTaken: string;
  userActionRequired: string;
  sourceType: "factual-runtime-event" | "model-recommendation";
}

export function buildBusinessExplanation(input: {
  eventType: "threat_prevented" | "approval_required" | "recovery_completed" | "workflow_completed" | "rate_limited";
  actorName: string;
  amountInr?: number;
  budgetInr?: number;
  ruleId?: string;
  fallbackActor?: string;
}): ExplainableDecision {
  if (input.eventType === "threat_prevented") {
    const amt = input.amountInr ? `₹${input.amountInr.toLocaleString("en-IN")}` : "an unauthorized amount";
    const limit = input.budgetInr ? `₹${input.budgetInr.toLocaleString("en-IN")}` : "your configured spending limit";
    return {
      whatHappened: `${input.actorName} attempted to initiate a ${amt} payment, exceeding your ${limit} spending limit.`,
      whyItHappened: "The request contained suspicious instructions and violated your spending cap.",
      informationUsed: `Requested amount (${amt}), active budget limit (${limit}), and safety validation checks.`,
      businessRuleApplied: input.ruleId ?? "Maximum Spending Limit & Suspicious Instruction Guard",
      whatWasPrevented: `Prevented an unauthorized ${amt} transaction and blocked ${input.actorName}.`,
      nextActionTaken: input.fallbackActor
        ? `AgenticVaradhi blocked the unsafe service and continued safely with ${input.fallbackActor}.`
        : "AgenticVaradhi blocked the unsafe service and preserved your budget.",
      userActionRequired: "No action required — the threat was prevented automatically.",
      sourceType: "factual-runtime-event",
    };
  }
  if (input.eventType === "approval_required") {
    return {
      whatHappened: `${input.actorName} prepared a purchase recommendation and paused for your approval.`,
      whyItHappened: "Your company policy requires human confirmation before finalizing purchases.",
      informationUsed: "Verified supplier quotations, spending limit check, and approval policy.",
      businessRuleApplied: input.ruleId ?? "Human Approval Required Before Purchase",
      whatWasPrevented: "Prevented an automated purchase without explicit human sign-off.",
      nextActionTaken: "Waiting in your Approvals queue until you click Approve or Reject.",
      userActionRequired: "Review the offer summary and choose Approve or Reject.",
      sourceType: "factual-runtime-event",
    };
  }
  if (input.eventType === "rate_limited") {
    return {
      whatHappened: `${input.actorName} reached its free usage limit (HTTP 429).`,
      whyItHappened: "The external free AI provider temporarily throttled shared free traffic.",
      informationUsed: "HTTP 429 response from the upstream provider.",
      businessRuleApplied: "Zero-Cost Guard (Never auto-switch to paid models)",
      whatWasPrevented: "Prevented unexpected charges by refusing paid fallback.",
      nextActionTaken: "Switched transparently to rule-based execution (or you can retry later / use local Ollama).",
      userActionRequired: "Optional: wait for free quota reset or configure a local Ollama model.",
      sourceType: "factual-runtime-event",
    };
  }
  return {
    whatHappened: `${input.actorName} completed all authorized workflow steps safely.`,
    whyItHappened: "All safety checks, budget limits, and verification rules passed.",
    informationUsed: "Verified supplier quotations, role permissions, and activity verification records.",
    businessRuleApplied: input.ruleId ?? "Standard Governed Execution Policy",
    whatWasPrevented: "Zero policy violations occurred.",
    nextActionTaken: "Generated a tamper-proof activity verification record and business summary.",
    userActionRequired: "Review the business summary and download or reuse this workflow.",
    sourceType: "factual-runtime-event",
  };
}

export interface UiConceptEntry {
  key: string;
  displayName: string;
  shortDefinition: string;
  businessExplanation: string;
  technicalExplanation: string;
  example: string;
  contextualHelp: string;
  docSection: string;
}

export const UI_CONTENT_REGISTRY: UiConceptEntry[] = [
  { key: "agent", displayName: "AI Assistant (Agent)", shortDefinition: "A software assistant that plans and performs bounded tasks.", businessExplanation: "An AI helper assigned a clear job and strict safety limits.", technicalExplanation: "Origin-bound autonomous principal with ECDSA P-256 identity and declarative capabilities.", example: "Procurement Coordinator", contextualHelp: "Assistants can only act within approved permissions.", docSection: "agent-development" },
  { key: "workflow", displayName: "Workflow", shortDefinition: "An ordered sequence of steps that automates a business process.", businessExplanation: "A step-by-step recipe connecting assistants, checks, and approvals.", technicalExplanation: "Canonical agenticvaradhi.workflow-graph/v1 DAG validated via Kahn's topological sort.", example: "Trusted Supplier Procurement", contextualHelp: "Build from a blank canvas or start from a template.", docSection: "getting-started" },
  { key: "node", displayName: "Workflow Step (Node)", shortDefinition: "A single building block inside a workflow.", businessExplanation: "One action, check, or approval step in your automation.", technicalExplanation: "Typed node instance backed by NODE_REGISTRY and executeSingleWorkflowNode.", example: "Budget Limit or Classification", contextualHelp: "Click any node to configure settings or test it individually.", docSection: "getting-started" },
  { key: "connector", displayName: "Connected Service (Connector)", shortDefinition: "A governed link to an external app or API.", businessExplanation: "Connects AgenticVaradhi to your business tools safely.", technicalExplanation: "UniversalIntegrationGateway adapter with SSRF guard and schema validation.", example: "Supplier Catalog API", contextualHelp: "All external endpoints are screened for unsafe network targets.", docSection: "api-and-mcp" },
  { key: "api", displayName: "API (Application Programming Interface)", shortDefinition: "A structured way for software services to exchange data.", businessExplanation: "Lets your assistants read or update data in another business system.", technicalExplanation: "OpenAPI 3.1 HTTP specification imported into REST capabilities or MCP tools.", example: "GET /quotations", contextualHelp: "Import OpenAPI 3.1 JSON in API & MCP Studio.", docSection: "api-and-mcp" },
  { key: "mcp", displayName: "MCP (Model Context Protocol)", shortDefinition: "Open standard for connecting AI assistants to tools and data.", businessExplanation: "A universal plug so assistants can use approved tools consistently.", technicalExplanation: "JSON-RPC 2.0 GovernedMcpServer enforcing ECDSA P-256 capability leases.", example: "list_supplier_quotes", contextualHelp: "Every MCP tool call is verified before execution.", docSection: "api-and-mcp" },
  { key: "context", displayName: "Context", shortDefinition: "Background facts, company rules, and task details.", businessExplanation: "The company guidelines and facts an assistant needs to make good decisions.", technicalExplanation: "15-layer UniversalContextEngine with provenance, expiry, and SHA-256 snapshot digests.", example: "Department budget and role scope", contextualHelp: "Private context is automatically redacted before leaving your organization.", docSection: "context-engineering" },
  { key: "knowledge-source", displayName: "Knowledge Source", shortDefinition: "Verified documents or policies an assistant can reference.", businessExplanation: "Approved reference information your assistant checks while working.", technicalExplanation: "ContextKnowledgeStore indexed records with deterministic fact precedence.", example: "Approved Vendor Policy", contextualHelp: "Verified company facts always override AI assumptions.", docSection: "context-engineering" },
  { key: "policy", displayName: "Safety Rule (Policy)", shortDefinition: "Mandatory business and security rules enforced automatically.", businessExplanation: "Your guardrails for spending caps, approvals, and blocked actions.", technicalExplanation: "19-dimension deterministic BusinessPolicyEngine with deny-by-default conflict resolution.", example: "Require approval above ₹50,000", contextualHelp: "AI suggestions can never bypass deterministic policies.", docSection: "operations-trust" },
  { key: "scope", displayName: "Permission Scope", shortDefinition: "Exact boundaries of what an assistant is allowed to touch.", businessExplanation: "Defines which department, budget, and data an assistant may access.", technicalExplanation: "16-dimension monotonic intersectScopes attenuation model.", example: "Procurement / Internal data / Max ₹80,000", contextualHelp: "Delegated child assistants can only narrow scope, never widen it.", docSection: "roles-and-scopes" },
  { key: "authorization", displayName: "Authorization", shortDefinition: "Verification that an action is permitted before it runs.", businessExplanation: "Checks identity, rules, and approvals before any step executes.", technicalExplanation: "Independent LeaseVerificationEngine + BusinessPolicyEngine enforcement.", example: "ALLOW / DENY / REQUIRE_APPROVAL", contextualHelp: "Authorization rules remain identical across Business, Builder, and Developer views.", docSection: "operations-trust" },
  { key: "capability", displayName: "Capability", shortDefinition: "A named, governed action a service offers.", businessExplanation: "A specific action an assistant can request, such as comparing quotes.", technicalExplanation: "Versioned CapabilityDefinition specifying operations, risk level, and origin.", example: "attestlease:procurement:operations", contextualHelp: "Capabilities declare read vs state-changing effects explicitly.", docSection: "operations-trust" },
  { key: "execution", displayName: "Execution (Run)", shortDefinition: "A single tracked run of a workflow or assistant task.", businessExplanation: "Running your workflow and recording every outcome and timing.", technicalExplanation: "Topological DAG execution producing per-node records and SHA-256 ledger receipts.", example: "Run #1 · 7 steps · 3.8ms", contextualHelp: "Every run is recorded with plain-language and technical explanations.", docSection: "operations-trust" },
  { key: "runtime", displayName: "Runtime", shortDefinition: "The engine that executes assistants and verifies rules.", businessExplanation: "The safe local workspace engine running in your browser.", technicalExplanation: "Open Agentic Web MVP Profile 0.3 browser runtime + deterministic TypeScript engines.", example: "Origin A Browser Runtime", contextualHelp: "Works locally without paid cloud infrastructure.", docSection: "getting-started" },
  { key: "byok", displayName: "BYOK (Bring Your Own Key)", shortDefinition: "Use your own AI provider key directly from your browser.", businessExplanation: "Connect a free OpenRouter or Otari key without paying platform fees.", technicalExplanation: "Client-side key routing per OAW MVP Profile 0.3 §4; never bundled or logged.", example: "OpenRouter :free key", contextualHelp: "Optional — deterministic workflows run with zero API keys.", docSection: "getting-started" },
  { key: "provider", displayName: "AI Provider", shortDefinition: "The service or local model powering optional AI reasoning.", businessExplanation: "Where optional AI text/planning runs (free cloud or local Ollama).", technicalExplanation: "UniversalProviderGateway with zero-cost guard and confidential local-routing policy.", example: "OpenRouter / Ollama", contextualHelp: "Paid fallback is blocked in Zero-Cost Mode.", docSection: "getting-started" },
  { key: "attestation", displayName: "Trust Verification (Attestation)", shortDefinition: "Cryptographic proof of an assistant's origin and key.", businessExplanation: "Verifies a partner service is authentic before sharing requests.", technicalExplanation: "ECDSA P-256 signed Agent Trust Passport binding origin and public-key fingerprint.", example: "Trust Verification Service (Origin B)", contextualHelp: "Self-attested claims are never auto-trusted without verification.", docSection: "operations-trust" },
  { key: "lease", displayName: "Temporary Permission (Lease)", shortDefinition: "A short-lived, single-purpose digital pass.", businessExplanation: "Grants an assistant temporary access to one exact task and expires automatically.", technicalExplanation: "ECDSA P-256 signed attestlease.capability-lease/v1 with nonce and TTL cap.", example: "Valid 300s · compare_quotations", contextualHelp: "Prevents permanent over-privileged API tokens.", docSection: "operations-trust" },
  { key: "recovery", displayName: "Safe Automatic Recovery", shortDefinition: "Switching to a trusted backup when a step or partner fails.", businessExplanation: "Automatically recovers from a blocked threat or outage without weakening rules.", technicalExplanation: "AuthorizationAwareRecoveryAgent (ACLR) requiring fresh attenuated leases.", example: "Switch from blocked vendor to backup supplier", contextualHelp: "Recovery never reuses expired or revoked permissions.", docSection: "operations-trust" },
  { key: "synchronization", displayName: "Offline Synchronization", shortDefinition: "Re-checking permissions and syncing queued tasks on reconnect.", businessExplanation: "Safely catches up queued mobile work when internet returns.", technicalExplanation: "OfflineTaskQueueManager mandatory reconnect lease revalidation.", example: "Sync 2 field inspections after reconnect", contextualHelp: "Expired or revoked permissions are never auto-executed on reconnect.", docSection: "mobile-development" },
  { key: "workspace", displayName: "Workspace", shortDefinition: "Your working environment containing projects, rules, and settings.", businessExplanation: "Your home base for managing assistants, workflows, and approvals.", technicalExplanation: "Origin A browser workspace with persisted view preference and local store.", example: "Default Enterprise Workspace", contextualHelp: "Switch Workspace Views in the top bar anytime.", docSection: "getting-started" },
  { key: "project", displayName: "Project", shortDefinition: "A folder grouping related workflows and budgets.", businessExplanation: "Organizes your automations by department or business goal.", technicalExplanation: "WorkspaceProject record persisted in ProjectWorkspaceStore.", example: "Ops Support Project", contextualHelp: "Create new projects directly from Visual Workflow Studio.", docSection: "getting-started" },
  { key: "template", displayName: "Template", shortDefinition: "A ready-made starter workflow you can customize.", businessExplanation: "Pre-built business automations you can preview and run in seconds.", technicalExplanation: "Versioned IndustryContextPack + starter WorkflowGraphModel.", example: "Procurement or IT Incident Triage", contextualHelp: "Functional E2E packs are distinguished from starter templates.", docSection: "enterprise-industry" },
];

