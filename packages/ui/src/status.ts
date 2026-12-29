/**
 * Centralized Operational Status Registry for AgenticVaradhi.
 * Never relies on color alone (always pairs icon + label + accessible description).
 * Never presents unverified, offline, or rate-limited services as Active/Connected.
 */
export type OperationalStatus =
  | "draft"
  | "configured"
  | "active"
  | "inactive"
  | "connected"
  | "disconnected"
  | "running"
  | "queued"
  | "pending_approval"
  | "completed"
  | "failed"
  | "degraded"
  | "rate_limited"
  | "offline"
  | "expired"
  | "unauthorized"
  | "not_configured"
  | "not_verified"
  | "simulated"
  | "blocked"
  | "unknown";

export type StatusCategory =
  | "configuration"
  | "connectivity"
  | "execution"
  | "authorization"
  | "verification";

export type StatusTone = "success" | "warning" | "error" | "info" | "neutral";

export interface OperationalStatusMeta {
  code: OperationalStatus;
  label: string;
  category: StatusCategory;
  tone: StatusTone;
  description: string;
  accessibleText: string;
  badgeClasses: string;
  dotColor: string;
  symbol: string;
}

const TONE_CLASSES: Record<StatusTone, { badge: string; dot: string }> = {
  success: {
    badge: "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]",
    dot: "#15803D",
  },
  warning: {
    badge: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    dot: "#B45309",
  },
  error: {
    badge: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    dot: "#B91C1C",
  },
  info: {
    badge: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    dot: "#2563EB",
  },
  neutral: {
    badge: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
    dot: "#64748B",
  },
};

function makeStatus(
  code: OperationalStatus,
  label: string,
  category: StatusCategory,
  tone: StatusTone,
  symbol: string,
  description: string
): OperationalStatusMeta {
  return {
    code,
    label,
    category,
    tone,
    symbol,
    description,
    accessibleText: `${label} (${category}): ${description}`,
    badgeClasses: TONE_CLASSES[tone].badge,
    dotColor: TONE_CLASSES[tone].dot,
  };
}

export const OPERATIONAL_STATUS_REGISTRY: Record<OperationalStatus, OperationalStatusMeta> = {
  draft: makeStatus("draft", "Draft", "configuration", "neutral", "○", "Saved configuration not yet published or activated."),
  configured: makeStatus("configured", "Configured", "configuration", "info", "◉", "Configuration is valid and saved, awaiting activation or live verification."),
  active: makeStatus("active", "Active", "execution", "success", "●", "Verified and currently operational."),
  inactive: makeStatus("inactive", "Inactive", "configuration", "neutral", "◌", "Disabled or paused by policy or administrator."),
  connected: makeStatus("connected", "Connected", "connectivity", "success", "●", "Live handshake verified against the target origin or provider."),
  disconnected: makeStatus("disconnected", "Disconnected", "connectivity", "neutral", "○", "No active connection to the target endpoint."),
  running: makeStatus("running", "Running", "execution", "info", "▶", "Actively executing a governed workflow or capability."),
  queued: makeStatus("queued", "Queued", "execution", "info", "◷", "Waiting in a bounded execution or offline sync queue."),
  pending_approval: makeStatus("pending_approval", "Pending Approval", "authorization", "warning", "◔", "Paused until an authorized human approver decides."),
  completed: makeStatus("completed", "Completed", "execution", "success", "✓", "Finished successfully with verifiable execution evidence."),
  failed: makeStatus("failed", "Failed", "execution", "error", "✕", "Execution terminated with an error; inspect failure trace."),
  degraded: makeStatus("degraded", "Degraded", "connectivity", "warning", "▲", "Operating with elevated latency, partial failures, or fallback mode."),
  rate_limited: makeStatus("rate_limited", "Provider Rate Limited", "connectivity", "warning", "⏳", "Upstream provider returned HTTP 429; retry later, switch provider, or use rule-based execution."),
  offline: makeStatus("offline", "Offline", "connectivity", "warning", "⊘", "Network unavailable; only permitted offline checkpoints are queued."),
  expired: makeStatus("expired", "Expired", "authorization", "error", "⌛", "Lease, context, or approval validity window has elapsed."),
  unauthorized: makeStatus("unauthorized", "Unauthorized", "authorization", "error", "⛔", "Denied by cryptographic verification, role scope, or business policy."),
  not_configured: makeStatus("not_configured", "Setup Required", "configuration", "neutral", "–", "Required credentials or endpoint settings have not been supplied."),
  not_verified: makeStatus("not_verified", "Not Verified", "verification", "warning", "?", "Live verification has not yet completed against this endpoint."),
  simulated: makeStatus("simulated", "Simulated Demo", "verification", "info", "◈", "Deterministic synthetic demonstration data; not live production telemetry."),
  blocked: makeStatus("blocked", "Blocked", "authorization", "error", "■", "Explicitly prevented by security policy, SSRF guard, or quarantine."),
  unknown: makeStatus("unknown", "Unknown", "connectivity", "neutral", "?", "Status cannot be determined from current runtime signals."),
};

export function getOperationalStatus(code: OperationalStatus): OperationalStatusMeta {
  return OPERATIONAL_STATUS_REGISTRY[code] ?? OPERATIONAL_STATUS_REGISTRY.unknown;
}
