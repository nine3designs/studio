import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

type AssetBinding = { fetch: (request: Request) => Promise<Response> };

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    // Every page in this app renders in the browser, so an HTML navigation never needs the
    // server. Serving those straight from the static bundle keeps document requests off the
    // Worker's CPU budget, which is what was tipping the runtime over its resource limits
    // mid-session (Cloudflare error 1102) while files were being uploaded.
    const assets = (env as { ASSETS?: AssetBinding } | undefined)?.ASSETS;
    const debug = new URL(request.url).searchParams.get("debugstatic") === "1";
    let note = assets ? "assets:present" : "assets:missing";
    if (assets && (request.method === "GET" || request.method === "HEAD")) {
      const accept = request.headers.get("accept") ?? "";
      if (accept.includes("text/html")) {
        try {
          const shellUrl = new URL("/index.html", request.url).toString();
          const staticResponse = await assets.fetch(
            new Request(shellUrl, { method: request.method, headers: request.headers }),
          );
          if (staticResponse.status < 400) return staticResponse;
          note = `assets:status-${staticResponse.status}`;
        } catch (e) {
          note = `assets:error-${(e as Error).message}`;
          // fall through to the app handler below
        }
      }
    }
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const out = await normalizeCatastrophicSsrResponse(response);
      if (debug) { const copy = new Response(out.body, out); copy.headers.set("x-nine3-static", note.slice(0, 120)); return copy; }
      return out;
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
