import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarDays, Heart, Mail, MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, FormDialog, IconStat, PageHeader, QuickForm } from "@/components/common";
import { useRemove, useRows, useSave } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/weddings/")({
  head: () => ({ meta: [{ title: "Weddings · Nine3 Studio" }] }),
  component: Weddings,
});

const GOLD = "#E8B25C";
const MIST = "#B7C2C4";
const GREEN = "#7AD3A5";

const ENQUIRY_STAGES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Replied" },
  { value: "quoted", label: "Quoted" },
  { value: "won", label: "Booked" },
  { value: "lost", label: "Not going ahead" },
];

const stageTone: Record<string, string> = {
  new: "bg-[#E8B25C]/20 text-[#E8B25C]",
  contacted: "bg-[#B7C2C4]/20 text-[#B7C2C4]",
  quoted: "bg-[#DCE9E5]/20 text-[#DCE9E5]",
  won: "bg-[#7AD3A5]/20 text-[#7AD3A5]",
  lost: "bg-white/10 text-[#F5F1E8]/50",
};

type Enquiry = {
  id: string;
  created_at: string;
  source: string;
  names: string;
  email: string;
  wedding_date?: string | null;
  interest?: string | null;
  message?: string | null;
  selections?: { product: string; design?: string; price?: number }[] | null;
  estimated_total?: number | null;
  status: string;
  client_id?: string | null;
  project_id?: string | null;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type Wedding = any;

function daysTo(date?: string | null) {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00`);
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

function toISODate(text?: string | null) {
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const d = new Date(text);
  if (isNaN(d.getTime())) return null;
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function countdown(date?: string | null) {
  const n = daysTo(date);
  if (n === null) return "";
  if (n === 0) return "Today";
  if (n < 0) return `${Math.abs(n)} day${Math.abs(n) === 1 ? "" : "s"} ago`;
  if (n < 14) return `${n} day${n === 1 ? "" : "s"} to go`;
  if (n < 60) return `${Math.round(n / 7)} weeks to go`;
  return `${Math.round(n / 30)} months to go`;
}

function Weddings() {
  const enquiries = (useRows<Enquiry>("enquiries", { order: "created_at" }).data ?? []) as Enquiry[];
  const projects = (useRows("projects", { select: "*, clients(name, email)" }).data ?? []) as Wedding[];
  const saveClient = useSave("clients");
  const saveProject = useSave("projects");
  const saveEnquiry = useSave("enquiries");
  const removeEnquiry = useRemove("enquiries");
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<"open" | "all">("open");

  const weddings: Wedding[] = projects.filter((p) => p.kind === "wedding");
  const upcoming = weddings
    .filter((p) => p.wedding_date && (daysTo(p.wedding_date) ?? 0) >= 0 && p.status !== "completed")
    .sort((a, b) => String(a.wedding_date).localeCompare(String(b.wedding_date)));
  const next = upcoming[0];
  const fresh = enquiries.filter((e) => e.status === "new");
  const shownEnquiries = tab === "open" ? enquiries.filter((e) => e.status !== "lost") : enquiries;

  async function convert(e: Enquiry) {
    setBusy(e.id);
    try {
      const client = await saveClient.mutateAsync({
        name: e.names,
        email: e.email,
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
      navigate({ to: "/projects/$id", params: { id: project.id } });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function addWedding(v: Record<string, any>) {
    const client = await saveClient.mutateAsync({
      name: v.names,
      email: v.email || null,
      portal_type: "standard",
      access_method: "link",
      portal_email: v.email || null,
    });
    const project = await saveProject.mutateAsync({
      client_id: client.id,
      name: `${v.names} · Wedding`,
      kind: "wedding",
      status: "active",
      position: projects.length,
      wedding_date: v.wedding_date || null,
      wedding_venue: v.wedding_venue || null,
      wedding_package: v.wedding_package || null,
      budget: v.budget ?? null,
      quote_amount: v.budget ?? null,
    });
    toast.success("Wedding added");
    setOpen(false);
    navigate({ to: "/projects/$id", params: { id: project.id } });
  }

  const addFields = [
    { name: "names", label: "Couple names", required: true },
    { name: "email", label: "Email", type: "email" as const },
    { name: "wedding_date", label: "Wedding date", type: "date" as const },
    { name: "wedding_venue", label: "Venue" },
    { name: "wedding_package", label: "Package" },
    { name: "budget", label: "Agreed price", type: "number" as const },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Weddings"
        title="Weddings"
        subtitle="Enquiries from the weddings site, and every wedding on the books — same clients, projects, invoices and documents as the rest of the studio."
        action={
          <FormDialog
            open={open}
            onOpenChange={setOpen}
            title="New wedding"
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> Add wedding
              </Button>
            }
          >
            <QuickForm fields={addFields} onSubmit={addWedding} submitLabel="Add wedding" />
          </FormDialog>
        }
      />

      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <IconStat label="New enquiries" value={fresh.length} icon={Mail} tint={GOLD} hint={fresh.length ? "Waiting on a reply" : "Inbox clear"} />
        <IconStat label="Weddings booked" value={weddings.length} icon={Heart} tint={MIST} hint={`${upcoming.length} still to come`} />
        <IconStat
          label="Next wedding"
          value={next ? fmtDate(next.wedding_date).replace(/\s\d{4}$/, "") : "·"}
          icon={CalendarDays}
          tint={GREEN}
          hint={next ? `${next.clients?.name ?? next.name.split(" · ")[0]} · ${countdown(next.wedding_date)}` : "Nothing in the diary"}
        />
        <IconStat
          label="Booked value"
          value={money(weddings.reduce((s, p) => s + Number(p.quote_amount ?? p.budget ?? 0), 0))}
          icon={MapPin}
          tint={MIST}
          hint="Across all weddings"
        />
      </div>

      <section className="mb-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-bold text-[#F5F1E8]">Enquiries</h2>
          <div className="zd-tabs inline-flex rounded-full border border-white/10 bg-white/[0.05] p-1">
            {([["open", "Live"], ["all", "All"]] as const).map(([v, l]) => (
              <button
                key={v}
                type="button"
                onClick={() => setTab(v)}
                className={`zd-tab rounded-full px-4 py-1.5 text-xs font-semibold transition ${tab === v ? "bg-[#B7C2C4]/20 text-[#F5F1E8] shadow-sm" : "text-[#F5F1E8]/70 hover:text-[#F5F1E8]"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {shownEnquiries.length === 0 ? (
          <Empty>No enquiries yet · anything sent through the weddings quote and contact forms lands here.</Empty>
        ) : (
          <div className="grid gap-3">
            {shownEnquiries.map((e) => (
              <article key={e.id} className="rounded-2xl border border-white/10 bg-white/[0.055] p-5 backdrop-blur transition-colors hover:border-white/20">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-[17px] font-semibold text-[#F5F1E8]">{e.names}</h3>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${stageTone[e.status] ?? "bg-white/10 text-[#F5F1E8]/60"}`}>
                        {ENQUIRY_STAGES.find((s) => s.value === e.status)?.label ?? e.status}
                      </span>
                      <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-[#F5F1E8]/60 capitalize">{e.source}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#F5F1E8]/60">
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
                      className="h-9 rounded-full border border-white/15 bg-transparent px-3 text-xs font-semibold text-[#F5F1E8]"
                    >
                      {ENQUIRY_STAGES.map((s) => (
                        <option key={s.value} value={s.value} className="text-[#272B2B]">
                          {s.label}
                        </option>
                      ))}
                    </select>
                    {e.project_id ? (
                      <Link to="/projects/$id" params={{ id: e.project_id }} className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-[#F5F1E8]/85 transition hover:bg-white/10">
                        Open project
                      </Link>
                    ) : (
                      <Button size="sm" disabled={busy === e.id} onClick={() => convert(e)} className="rounded-full">
                        {busy === e.id ? "Creating…" : "Create client & wedding"}
                      </Button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete enquiry from ${e.names}`}
                      onClick={() => {
                        if (confirm(`Delete the enquiry from ${e.names}?`)) removeEnquiry.mutate(e.id);
                      }}
                      className="rounded-full p-2 text-[#F5F1E8]/40 transition hover:bg-white/10 hover:text-[#F5F1E8]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {(e.selections?.length ?? 0) > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(e.selections ?? []).map((s, i) => (
                      <span key={i} className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] text-[#F5F1E8]/70">
                        {s.product}
                        {s.design ? ` · ${s.design}` : ""}
                        {s.price ? ` · ${money(s.price)}` : ""}
                      </span>
                    ))}
                  </div>
                )}
                {e.message && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#F5F1E8]/75">{e.message}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                  <a href={`mailto:${e.email}`} className="font-semibold text-[#B7C2C4] underline-offset-4 hover:underline">
                    {e.email}
                  </a>
                  {e.interest && <span className="text-[#F5F1E8]/55">Interested in: {e.interest}</span>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 font-heading text-xl font-bold text-[#F5F1E8]">Weddings on the books</h2>
        {weddings.length === 0 ? (
          <Empty>No weddings yet · create one from an enquiry, or use “Add wedding”.</Empty>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {weddings
              .slice()
              .sort((a, b) => String(a.wedding_date ?? "9999").localeCompare(String(b.wedding_date ?? "9999")))
              .map((p) => {
                const n = daysTo(p.wedding_date);
                return (
                  <Link
                    key={p.id}
                    to="/projects/$id"
                    params={{ id: p.id }}
                    className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.055] p-5 backdrop-blur transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.09]"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8B25C]/15 text-[#E8B25C]">
                        <Heart className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-heading text-[15px] font-semibold text-[#F5F1E8]">{p.clients?.name ?? p.name}</p>
                        <p className="truncate text-xs text-[#F5F1E8]/65">{p.wedding_venue || p.wedding_package || p.clients?.email || "Venue to confirm"}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[#F5F1E8]/75">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {p.wedding_date ? fmtDate(p.wedding_date) : "Date to confirm"}
                      </span>
                      {n !== null && n >= 0 && <span className="rounded-full bg-[#7AD3A5]/15 px-2.5 py-1 font-semibold text-[#7AD3A5]">{countdown(p.wedding_date)}</span>}
                      {p.quote_amount || p.budget ? (
                        <span className="ml-auto font-heading text-sm font-bold tabular-nums text-[#F5F1E8]">{money(p.quote_amount ?? p.budget)}</span>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}
