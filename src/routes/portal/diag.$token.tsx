import { createFileRoute } from "@tanstack/react-router";
import { getPortal } from "@/lib/portal.functions";

// Temporary read-only view of the raw matchday graphic records, used to trace why an
// uploaded file is not reaching the client portal. Token-gated exactly like the portal.
export const Route = createFileRoute("/portal/diag/$token")({
  loader: async ({ params }) => {
    const p = (await getPortal({ data: { token: params.token } })) as {
      fixtures: { id: string; match_date: string; opponent: string; graphics?: Record<string, unknown>[] }[];
    };
    const rows = (p.fixtures ?? []).map((f) => ({
      date: f.match_date,
      opponent: f.opponent,
      graphics: (f.graphics ?? []).map((g) => ({
        name: g.name,
        done: g.done,
        path: g.path ?? null,
        fileName: g.fileName ?? null,
        hasUrl: !!g.url,
        urlHead: typeof g.url === "string" ? g.url.slice(0, 60) : null,
      })),
    }));
    return { json: JSON.stringify(rows, null, 1) };
  },
  component: Diag,
});

function Diag() {
  const { json } = Route.useLoaderData();
  return <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, padding: 16 }}>{json}</pre>;
}
