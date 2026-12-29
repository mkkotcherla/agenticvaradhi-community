import { canonicalizeJson } from "@agenticvaradhi/capability-contracts";
import { generateNonceHex, sha256Hex } from "@agenticvaradhi/crypto";

export type ApprovalStatus = "pending" | "approved" | "denied" | "expired" | "withdrawn";

export interface ApprovalBoundParameters {
  capability: string;
  operation: string;
  resource: string;
  transactionAmount?: number;
  maxTtlSeconds?: number;
}

export interface ApproverDecision {
  approverId: string;
  approverRole: string;
  decision: "approve" | "deny";
  decidedAt: string;
  conditions?: string[];
  restrictedMaxAmount?: number;
}

export interface ApprovalRequest {
  approvalId: string;
  correlationId: string;
  requesterId: string;
  requesterRole: string;
  parameters: ApprovalBoundParameters;
  parameterDigestSha256: string;
  requiredApprovals: number;
  requiredRoles?: string[];
  enforceSeparationOfDuties: boolean;
  createdAt: string;
  expiresAt: string;
  status: ApprovalStatus;
  decisions: ApproverDecision[];
  withdrawnAt?: string;
  withdrawalReason?: string;
}

export class ConsentError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ConsentError";
    this.code = code;
  }
}

export async function computeApprovalParamDigest(params: ApprovalBoundParameters): Promise<string> {
  return sha256Hex(canonicalizeJson(params));
}

export class ConsentApprovalEngine {
  private readonly requests = new Map<string, ApprovalRequest>();

  async createRequest(input: {
    correlationId: string;
    requesterId: string;
    requesterRole: string;
    parameters: ApprovalBoundParameters;
    requiredApprovals?: number;
    requiredRoles?: string[];
    enforceSeparationOfDuties?: boolean;
    ttlSeconds?: number;
    nowMs?: number;
  }): Promise<ApprovalRequest> {
    const now = input.nowMs ?? Date.now();
    const ttl = Math.max(10, Math.min(input.ttlSeconds ?? 300, 3600));
    const digest = await computeApprovalParamDigest(input.parameters);
    const req: ApprovalRequest = {
      approvalId: `appr_${generateNonceHex(12).slice(0, 12)}`,
      correlationId: input.correlationId,
      requesterId: input.requesterId,
      requesterRole: input.requesterRole,
      parameters: structuredClone(input.parameters),
      parameterDigestSha256: digest,
      requiredApprovals: Math.max(1, input.requiredApprovals ?? 1),
      requiredRoles: input.requiredRoles,
      enforceSeparationOfDuties: input.enforceSeparationOfDuties ?? true,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttl * 1000).toISOString(),
      status: "pending",
      decisions: [],
    };
    this.requests.set(req.approvalId, structuredClone(req));
    return structuredClone(req);
  }

  decide(input: {
    approvalId: string;
    approverId: string;
    approverRole: string;
    decision: "approve" | "deny";
    conditions?: string[];
    restrictedMaxAmount?: number;
    nowMs?: number;
  }): ApprovalRequest {
    const req = this.requests.get(input.approvalId);
    if (!req) {
      throw new ConsentError("APPROVAL_NOT_FOUND", `Approval "${input.approvalId}" not found.`);
    }
    const now = input.nowMs ?? Date.now();
    if (now > Date.parse(req.expiresAt)) {
      req.status = "expired";
      throw new ConsentError("APPROVAL_EXPIRED", `Approval "${req.approvalId}" expired at ${req.expiresAt}.`);
    }
    if (req.status === "withdrawn" || req.status === "denied") {
      throw new ConsentError("APPROVAL_CLOSED", `Approval "${req.approvalId}" is already ${req.status}.`);
    }
    if (req.enforceSeparationOfDuties && input.approverId === req.requesterId) {
      throw new ConsentError("SELF_APPROVAL_FORBIDDEN", "Separation of duties prohibits self-approval by the requester.");
    }
    if (req.decisions.some((d) => d.approverId === input.approverId)) {
      throw new ConsentError("DUPLICATE_APPROVER", `Approver "${input.approverId}" has already decided on "${req.approvalId}".`);
    }
    if (req.requiredRoles && req.requiredRoles.length > 0 && !req.requiredRoles.includes(input.approverRole)) {
      throw new ConsentError("UNAUTHORIZED_APPROVER_ROLE", `Role "${input.approverRole}" is not permitted to approve "${req.approvalId}".`);
    }

    req.decisions.push({
      approverId: input.approverId,
      approverRole: input.approverRole,
      decision: input.decision,
      decidedAt: new Date(now).toISOString(),
      conditions: input.conditions,
      restrictedMaxAmount: input.restrictedMaxAmount,
    });

    if (input.decision === "deny") {
      req.status = "denied";
    } else {
      const approvals = req.decisions.filter((d) => d.decision === "approve").length;
      if (approvals >= req.requiredApprovals) {
        req.status = "approved";
      }
    }
    return structuredClone(req);
  }

  withdrawApproval(approvalId: string, reason: string, nowMs = Date.now()): ApprovalRequest {
    const req = this.requests.get(approvalId);
    if (!req) {
      throw new ConsentError("APPROVAL_NOT_FOUND", `Approval "${approvalId}" not found.`);
    }
    req.status = "withdrawn";
    req.withdrawnAt = new Date(nowMs).toISOString();
    req.withdrawalReason = reason;
    return structuredClone(req);
  }

  /**
   * Verifies that an approval is active, unexpired, approved by enough distinct parties,
   * and cryptographically bound to the exact requested operation and parameters.
   */
  async verifyApprovalForExecution(
    approvalId: string,
    actualParameters: ApprovalBoundParameters,
    nowMs = Date.now()
  ): Promise<{ valid: boolean; code: string; reason: string; approval?: ApprovalRequest }> {
    const req = this.requests.get(approvalId);
    if (!req) {
      return { valid: false, code: "APPROVAL_NOT_FOUND", reason: `Approval "${approvalId}" does not exist.` };
    }
    if (nowMs > Date.parse(req.expiresAt)) {
      req.status = "expired";
      return { valid: false, code: "APPROVAL_EXPIRED", reason: `Approval "${approvalId}" has expired.` };
    }
    if (req.status !== "approved") {
      return { valid: false, code: "APPROVAL_NOT_APPROVED", reason: `Approval "${approvalId}" is currently "${req.status}".` };
    }

    const actualDigest = await computeApprovalParamDigest(actualParameters);
    if (actualDigest !== req.parameterDigestSha256) {
      return {
        valid: false,
        code: "APPROVAL_PARAMETER_MISMATCH",
        reason: "Approval is bound to different operation or parameter values and cannot be substituted.",
      };
    }

    // Enforce restricted approval amount if an approver narrowed it
    const narrowedCaps = req.decisions
      .filter((d) => d.decision === "approve" && typeof d.restrictedMaxAmount === "number")
      .map((d) => d.restrictedMaxAmount as number);
    if (narrowedCaps.length > 0 && actualParameters.transactionAmount !== undefined) {
      const cap = Math.min(...narrowedCaps);
      if (actualParameters.transactionAmount > cap) {
        return {
          valid: false,
          code: "RESTRICTED_APPROVAL_EXCEEDED",
          reason: `Transaction amount ${actualParameters.transactionAmount} exceeds restricted approval cap ${cap}.`,
        };
      }
    }

    return { valid: true, code: "OK", reason: "Approval verified and bound to exact parameters.", approval: structuredClone(req) };
  }

  listRequests(): ApprovalRequest[] {
    return Array.from(this.requests.values()).map((r) => structuredClone(r));
  }
}
