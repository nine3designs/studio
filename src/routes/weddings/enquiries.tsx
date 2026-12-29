import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/common";
import { useRemove, useRows, useSave } from "@/lib/db";
import { money } from "@/lib/format";
import { ENQUIRY_STAGES, stageTone, toISODate, type Enquiry } from "@/lib/weddings";

export const Route = createFileRoute("/weddings/enquiries")({
  head: () => ({ meta: [{ title: "Enquiries · Nine3 Weddings Studio" }] }),
  component: Enquiries,
});

function Enquiries() {
  const enquiries = (useRows<Enquiry>("enquiries", { order: "created_at" }).data ?? []) as Enquiry[];
  const projects = (useRows("projects", { select: "id" }).data ?? []) as { id: string }[];
  const saveClient = useSave("clients");
  const saveProject = useSave("projects");
  const saveEnquiry = useSave("enquiries");
  const removeEnquiry = useRemove("enquiries");
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<"open" | "all">("open");

  const shown = tab === "open" ? enquiries.filter((e) => e.status !== "lost") : enquiries;

  async function convert(e: Enquiry) {
    setBusy(e.id);
    try {
      const client = await saveClient.mutateAsync({
        name: e.names,
        email: e.email,
        brand: "weddings",
        portal_type: "standard",
        access_method: "link",
        portal_email: e.email,
      });
      const iso = toISODate(e.wedding_date);
      const picks = (e.selections ?? [])
        .map((s) => `${s.product}${s.design ? ` · ${s.design}` : ""}${s.price ? ` (${money(s.price)})` : ""}`)
        .join("\n");
      const brief = [
        e.message ?? "",
        picks ? `Picked from the site:\n${picks}` : "",
        !iso && e.wedding_date ? `Wedding date they gave: ${e.wedding_date}` : "",
        `Enquiry came in via the weddings site (${e.source}) on ${new Date(e.created_at).toLocaleDateString("en-GB")}.`,
      ]
        .filter(Boolean)
        .join("\n\n");
      const project = await saveProject.mutateAsync({
        client_id: client.id,
        name: `${e.names} · Wedding`,
        kind: "wedding",
        status: "active",
        position: projects.length,
        wedding_date: iso,
        budget: e.estimated_total ?? null,
        quote_amount: e.estimated_total ?? null,
        description: brief,
      });
      await saveEnquiry.mutateAsync({ id: e.id, status: "won", client_id: client.id, project_id: project.id });
      toast.success("Client and wedding created");
      navigate({ to: "/weddings/projects/$id", params: { id: project.id } });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D8B98A]">Inbox</p>
          <h1 className="mt-2 font-serif text-3xl text-[#F1EDE4]">Enquiries</h1>
          <p className="mt-2 text-sm text-[#F1EDE4]/65">Everything sent through the weddings quote and contact forms.</p>
        </div>
        <div className="inline-flex rounded-full border border-[#3B5C61] bg-white/[0.05] p-1">
          {([["open", "Live"], ["all", "All"]] as const).map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setTab(v)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${tab === v ? "bg-[#D8B98A]/20 text-[#D8B98A]" : "text-[#F1EDE4]/70 hover:text-[#F1EDE4]"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <Empty>No enquiries yet · anything sent through the weddings quote and contact forms lands here.</Empty>
      ) : (
        <div className="grid gap-3">
          {shown.map((e) => (
            <article key={e.id} className="rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-5 transition-colors hover:border-[#D8B98A]/40">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-serif text-lg text-[#F1EDE4]">{e.names}</h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${stageTone[e.status] ?? "bg-white/10 text-[#F1EDE4]/60"}`}>
                      {ENQUIRY_STAGES.find((s) => s.value === e.status)?.label ?? e.status}
                    </span>
                    <span className="rounded-full border border-[#3B5C61] px-2.5 py-0.5 text-[11px] capitalize text-[#F1EDE4]/60">{e.source}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#F1EDE4]/60">
                    {new Date(e.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    {e.wedding_date ? ` · wedding ${e.wedding_date}` : ""}
                    {e.estimated_total ? ` · ${money(e.estimated_total)}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Status for ${e.names}`}
                    value={e.status}
                    onChange={(ev) => saveEnquiry.mutate({ id: e.id, status: ev.target.value })}
                    className="h-9 rounded-full border border-[#3B5C61] bg-transparent px-3 text-xs font-semibold text-[#F1EDE4]"
                  >
                    {ENQUIRY_STAGES.map((s) => (
                      <option key={s.value} value={s.value} className="text-[#272B2B]">
                        {s.label}
                      </option>
                    ))}
                  </select>
                  {e.project_id ? (
                    <Link to="/weddings/projects" className="rounded-full border border-[#3B5C61] px-4 py-2 text-xs font-semibold text-[#F1EDE4]/85 transition hover:bg-white/10">
                      On the books
                    </Link>
                  ) : (
                    <Button size="sm" disabled={busy === e.id} onClick={() => convert(e)} className="rounded-full bg-[#D8B98A] text-[#1C3B40] hover:bg-[#E4C89F]">
                      {busy === e.id ? "Creating…" : "Create client & wedding"}
                    </Button>
                  )}
                  <button
                    type="button"
                    aria-label={`Delete enquiry from ${e.names}`}
                    onClick={() => {
                      if (confirm(`Delete the enquiry from ${e.names}?`)) removeEnquiry.mutate(e.id);
                    }}
                    className="rounded-full p-2 text-[#F1EDE4]/40 transition hover:bg-white/10 hover:text-[#F1EDE4]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {(e.selections?.length ?? 0) > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(e.selections ?? []).map((s, i) => (
                    <span key={i} className="inline-flex items-center rounded-full border border-[#3B5C61] bg-white/[0.05] px-2.5 py-1 text-[11px] text-[#F1EDE4]/70">
                      {s.product}
                      {s.design ? ` · ${s.design}` : ""}
                      {s.price ? ` · ${money(s.price)}` : ""}
                    </span>
                  ))}
                </div>
              )}
              {e.message && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#F1EDE4]/75">{e.message}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                <a href={`mailto:${e.email}`} className="font-semibold text-[#D8B98A] underline-offset-4 hover:underline">
                  {e.email}
                </a>
                {e.interest && <span className="text-[#F1EDE4]/55">Interested in: {e.interest}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
