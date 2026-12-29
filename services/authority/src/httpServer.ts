import http from "node:http";
import { AuthoritativeSecurityEngine, AuthorityError } from "./authorityEngine";

export interface AuthorityServerOptions {
  port?: number;
  host?: string;
  authToken: string;
  allowedOrigins?: string[];
}

export function createAuthorityHttpServer(
  engine: AuthoritativeSecurityEngine,
  options: AuthorityServerOptions
): http.Server {
  const allowedOrigins = new Set(options.allowedOrigins ?? ["http://127.0.0.1:4173", "http://localhost:4174"]);

  return http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Authority-Token, X-Tenant-Id");
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    // Service-to-service authentication
    if (req.headers["x-authority-token"] !== options.authToken) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, code: "UNAUTHORIZED_AUTHORITY_ACCESS", message: "Missing or invalid X-Authority-Token." }));
      return;
    }

    const tenantId = String(req.headers["x-tenant-id"] || "default");
    const url = new URL(req.url || "/", "http://127.0.0.1");

    const readJson = (): Promise<Record<string, unknown>> =>
      new Promise((resolve, reject) => {
        let body = "";
        req.on("data", (chunk) => (body += chunk.toString()));
        req.on("end", () => {
          try {
            resolve(body ? (JSON.parse(body) as Record<string, unknown>) : {});
          } catch {
            reject(new AuthorityError("INVALID_JSON", "Malformed JSON body."));
          }
        });
      });

    const send = (status: number, payload: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    };

    try {
      if (req.method === "GET" && url.pathname === "/health") {
        return send(200, { ok: true, service: "orq-authority-sqlite", revocationVersion: engine.getRevocationVersion(tenantId) });
      }
      if (req.method === "POST" && url.pathname === "/v1/authorize") {
        const body = await readJson();
        const decision = engine.continuousAuthorize({ ...body, tenantId } as Parameters<typeof engine.continuousAuthorize>[0]);
        return send(decision.authorized ? 200 : 403, decision);
      }
      if (req.method === "POST" && url.pathname === "/v1/revocations") {
        const body = await readJson();
        const result = engine.revokeTarget({ ...body, tenantId } as Parameters<typeof engine.revokeTarget>[0]);
        return send(200, { ok: true, ...result });
      }
      if (req.method === "POST" && url.pathname === "/v1/budgets/reserve") {
        const body = await readJson();
        const result = engine.reserveBudget({ ...body, tenantId } as Parameters<typeof engine.reserveBudget>[0]);
        return send(result.ok ? 200 : 409, result);
      }
      if (req.method === "POST" && url.pathname === "/v1/budgets/commit") {
        const body = await readJson();
        const result = engine.commitReservation(tenantId, String(body.reservationId ?? ""));
        return send(result.ok ? 200 : 409, result);
      }
      if (req.method === "POST" && url.pathname === "/v1/agents/lifecycle") {
        const body = await readJson();
        const result = engine.setAgentLifecycle({ ...body, tenantId } as Parameters<typeof engine.setAgentLifecycle>[0]);
        return send(200, { ok: true, ...result });
      }
      return send(404, { ok: false, code: "NOT_FOUND", message: `Unknown route ${url.pathname}` });
    } catch (err: unknown) {
      if (err instanceof AuthorityError) {
        return send(403, { ok: false, authorized: false, decision: "DENY", code: err.code, reason: err.message });
      }
      return send(500, { ok: false, code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Authority error" });
    }
  });
}
