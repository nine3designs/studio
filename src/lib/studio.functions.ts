import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeGraphics } from "@/lib/graphics";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

// Studio-side file writes for matchday graphics. Uploading and saving on the server keeps
// these out of reach of browser storage/session rules, so a file can never fail quietly.

export const studioUploadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { clientId: string; fileName: string }) => ({
    clientId: String(d?.clientId ?? ""),
    fileName: String(d?.fileName ?? "graphic"),
  }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.clientId) throw new Error("Pick a client for this fixture first.");
    const safe = data.fileName.replace(/[^\w.-]+/g, "_").slice(0, 120) || "graphic";
    const path = `${data.clientId}/studio-${crypto.randomUUID()}-${safe}`;
    const { data: up, error } = await supabaseAdmin.storage.from("files").createSignedUploadUrl(path);
    if (error || !up) throw new Error("The upload could not start. Please try again.");
    return { path, uploadToken: up.token };
  });

export const studioSetGraphic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { fixtureId: string; slot: string; path?: string; fileName?: string; done?: boolean }) => ({
    fixtureId: String(d?.fixtureId ?? ""),
    slot: String(d?.slot ?? "").slice(0, 80),
    path: d?.path ? String(d.path) : undefined,
    fileName: d?.fileName ? String(d.fileName).slice(0, 200) : undefined,
    done: typeof d?.done === "boolean" ? d.done : true,
  }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.fixtureId || !data.slot) throw new Error("Missing fixture or slot.");
    const { data: fx } = await supabaseAdmin
      .from("sports_fixtures")
      .select("id, client_id, opponent, match_date, graphics")
      .eq("id", data.fixtureId)
      .maybeSingle();
    if (!fx) throw new Error("Fixture not found.");
    const gfx = normalizeGraphics((fx as Any).graphics);
    const entry: Any = { name: data.slot, done: data.done };
    if (data.path) {
      entry.path = data.path;
      entry.fileName = data.fileName ?? "graphic";
      entry.by = "studio";
      entry.at = new Date().toISOString();
    }
    const i = gfx.findIndex((g: Any) => g?.name === data.slot);
    if (i >= 0) gfx[i] = { ...gfx[i], ...entry };
    else gfx.push(entry);
    const { error } = await supabaseAdmin.from("sports_fixtures").update({ graphics: gfx }).eq("id", data.fixtureId);
    if (error) throw new Error("The file uploaded but the fixture could not be saved.");
    if (data.path) {
      await supabaseAdmin.from("activity_log").insert({
        client_id: (fx as Any).client_id,
        actor: "studio",
        message: `Studio added ${data.slot}: ${data.fileName ?? "graphic"}`,
      });
    }
    return { ok: true, graphics: gfx };
  });
