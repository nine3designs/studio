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
    // Probe storage directly so we can see exactly why a stored path has no working link.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const probe: Record<string, unknown> = {
      hasServiceKey: !!process.env["SUPABASE_SERVICE_ROLE_KEY"],
      keyPrefix: String(process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "").slice(0, 12),
    };
    const firstPath = rows.flatMap((r) => r.graphics.map((g) => g.path)).find(Boolean) as string | undefined;
    if (firstPath) {
      probe.firstPath = firstPath;
      const s = await supabaseAdmin.storage.from("files").createSignedUrl(firstPath, 60);
      probe.signError = s.error?.message ?? null;
      probe.signOk = !!s.data?.signedUrl;
      const folder = firstPath.split("/")[0];
      const l = await supabaseAdmin.storage.from("files").list(folder, { limit: 3 });
      probe.listError = l.error?.message ?? null;
      probe.listSample = (l.data ?? []).slice(0, 3).map((o) => o.name);
      const b = await supabaseAdmin.storage.getBucket("files");
      probe.bucketError = b.error?.message ?? null;
      probe.bucketPublic = b.data?.public ?? null;
    }
    return { json: JSON.stringify({ probe, rows }, null, 1) };
  },
  component: Diag,
});

function Diag() {
  const { json } = Route.useLoaderData();
  return <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, padding: 16 }}>{json}</pre>;
}
