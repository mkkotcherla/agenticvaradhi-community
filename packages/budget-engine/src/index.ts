/**
 * Integer minor currency unit helpers (₹1 = 100 paise) & fail-closed Authority Client.
 * Never uses floating-point arithmetic for financial balances.
 */

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees) || rupees < 0) {
    throw new Error(`Invalid rupee amount: ${rupees}`);
  }
  return Math.round(rupees * 100);
}

export function formatPaiseAsInr(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}₹${whole.toLocaleString("en-IN")}.${frac}`;
}

export interface AuthorityClientConfig {
  baseUrl: string;
  authToken: string;
  tenantId?: string;
  timeoutMs?: number;
}

/**
 * Fail-closed HTTP client for the authoritative security service.
 * If the authority is unreachable or times out, sensitive protected operations
 * are ALWAYS denied with AUTHORITY_UNAVAILABLE (never silently falling back to local mode).
 */
export class FailClosedAuthorityClient {
  constructor(private readonly config: AuthorityClientConfig) {}

  async authorize(payload: Record<string, unknown>): Promise<{
    authorized: boolean;
    decision: "ALLOW" | "DENY";
    code: string;
    reason: string;
    revocationVersion?: number;
    cachedResult?: unknown;
  }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs ?? 2000);
    try {
      const res = await fetch(`${this.config.baseUrl}/v1/authorize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Authority-Token": this.config.authToken,
          "X-Tenant-Id": this.config.tenantId ?? "default",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const json = (await res.json()) as {
        authorized?: boolean;
        decision?: "ALLOW" | "DENY";
        code?: string;
        reason?: string;
        message?: string;
        revocationVersion?: number;
        cachedResult?: unknown;
      };
      if (!res.ok || !json.authorized) {
        return {
          authorized: false,
          decision: "DENY",
          code: json.code ?? `HTTP_${res.status}`,
          reason: json.reason ?? json.message ?? "Denied by authoritative security service.",
          revocationVersion: json.revocationVersion,
        };
      }
      return {
        authorized: true,
        decision: "ALLOW",
        code: json.code ?? "AUTHORIZED",
        reason: json.reason ?? "Authorized.",
        revocationVersion: json.revocationVersion,
        cachedResult: json.cachedResult,
      };
    } catch (err: unknown) {
      return {
        authorized: false,
        decision: "DENY",
        code: "AUTHORITY_UNAVAILABLE",
        reason: `Fail-closed: authoritative security service unreachable (${err instanceof Error ? err.message : String(err)}).`,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
