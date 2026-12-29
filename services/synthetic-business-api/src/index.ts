/**
 * Local-only Synthetic Business REST API (OAW-07A).
 * Serves a real OpenAPI 3.1 specification and synthetic procurement endpoints over loopback HTTP
 * so AgenticVaradhi proves genuine API -> OpenAPI -> Governed MCP -> Agent execution without real payments.
 */

import http from "node:http";
import type { AddressInfo } from "node:net";

export interface SyntheticBusinessApiHandle {
  baseUrl: string;
  openApiUrl: string;
  draftsCreated: Array<{ draftId: string; supplier: string; amountInr: number; leaseId: string }>;
  close(): Promise<void>;
}

export async function startSyntheticBusinessApi(port = 0): Promise<SyntheticBusinessApiHandle> {
  const draftsCreated: Array<{ draftId: string; supplier: string; amountInr: number; leaseId: string }> = [];

  let baseUrl = "";
  const server = http.createServer((req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");

    if (req.method === "GET" && urlPath === "/openapi.json") {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          openapi: "3.1.0",
          info: { title: "Synthetic Procurement Business API", version: "1.0.0" },
          servers: [{ url: baseUrl }],
          paths: {
            "/api/v1/suppliers": {
              get: {
                operationId: "discover_suppliers",
                summary: "List synthetic verified laptop suppliers",
                responses: { "200": { description: "OK", content: { "application/json": { schema: { type: "object" } } } } },
              },
            },
            "/api/v1/purchase-drafts": {
              post: {
                operationId: "prepare_purchase_request",
                summary: "Create a synthetic bounded purchase draft (no real payment)",
                requestBody: {
                  content: {
                    "application/json": {
                      schema: {
                        type: "object",
                        properties: { supplier: { type: "string" }, amountInr: { type: "number" } },
                        required: ["supplier", "amountInr"],
                      },
                    },
                  },
                },
                responses: { "200": { description: "Created", content: { "application/json": { schema: { type: "object" } } } } },
              },
            },
          },
        })
      );
      return;
    }

    if (req.method === "GET" && urlPath === "/api/v1/suppliers") {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          synthetic: true,
          suppliers: [
            { id: "sup-alpha", name: "Alpha Systems (Synthetic)", quoteInr: 74500, deliveryDays: 4 },
            { id: "sup-beta", name: "Beta Enterprise (Synthetic)", quoteInr: 79000, deliveryDays: 5 },
          ],
        })
      );
      return;
    }

    if (req.method === "POST" && urlPath === "/api/v1/purchase-drafts") {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as { supplier?: string; amountInr?: number };
        const draft = {
          draftId: `draft_${draftsCreated.length + 1}`,
          supplier: body.supplier ?? "Alpha Systems (Synthetic)",
          amountInr: Number(body.amountInr ?? 0),
          leaseId: String(req.headers["x-agenticvaradhi-lease"] ?? "unknown"),
        };
        draftsCreated.push(draft);
        res.writeHead(200);
        res.end(JSON.stringify({ synthetic: true, status: "DRAFT_CREATED", draft }));
      });
      return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ error: "NOT_FOUND" }));
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", () => resolve()));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    baseUrl,
    openApiUrl: `${baseUrl}/openapi.json`,
    draftsCreated,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
