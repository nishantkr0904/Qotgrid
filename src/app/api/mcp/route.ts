import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createQotgridMcpServer } from "@/lib/mcp-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function withCorsHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function getBaseUrl(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.headers.get("host");
  if (host) {
    const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const proto =
      forwardedProto ||
      (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
    return `${proto}://${host}`;
  }

  return new URL(req.url).origin;
}

/**
 * Normalizes wildcard or JSON-only Accept headers from simple HTTP clients so
 * WebStandardStreamableHTTPServerTransport does not reject them with 406.
 */
async function normalizePostRequest(req: Request): Promise<Request> {
  const accept = req.headers.get("accept")?.trim() ?? "";
  const needsAcceptNormalization =
    accept === "" || accept === "*/*" || accept === "application/json";

  if (!needsAcceptNormalization) {
    return req;
  }

  const headers = new Headers(req.headers);
  headers.set("accept", "application/json, text/event-stream");
  const body = await req.arrayBuffer();
  return new Request(req.url, {
    method: req.method,
    headers,
    body,
  });
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(): Promise<Response> {
  return new Response(
    JSON.stringify({
      error: "Method Not Allowed. Use POST for Streamable HTTP MCP requests.",
    }),
    {
      status: 405,
      headers: {
        ...CORS_HEADERS,
        Allow: "POST, OPTIONS",
        "Content-Type": "application/json",
      },
    },
  );
}

export async function DELETE(): Promise<Response> {
  return new Response(
    JSON.stringify({
      error: "Stateless MCP endpoint does not maintain sessions.",
    }),
    {
      status: 405,
      headers: {
        ...CORS_HEADERS,
        Allow: "POST, OPTIONS",
        "Content-Type": "application/json",
      },
    },
  );
}

export async function POST(req: Request): Promise<Response> {
  const server = createQotgridMcpServer(getBaseUrl(req));
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const normalizedReq = await normalizePostRequest(req);
    const response = await transport.handleRequest(normalizedReq);
    return withCorsHeaders(response);
  } catch (error) {
    console.error("MCP endpoint error:", error);
    return new Response(
      JSON.stringify({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: error instanceof Error ? error.message : "Internal MCP server error",
        },
        id: null,
      }),
      {
        status: 500,
        headers: {
          ...CORS_HEADERS,
          "Content-Type": "application/json",
        },
      },
    );
  } finally {
    await server.close().catch(() => {});
  }
}
