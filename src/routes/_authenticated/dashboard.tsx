import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarDays, Check, Download, ExternalLink, FolderKanban, Plus, Receipt, Trash2, Upload, Users, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/common";
import { nav as allNav } from "@/components/StudioShell";
import { logActivity, openFile, retryOnce, uploadFile, useRows, useSave } from "@/lib/db";
import { studioSetGraphic, studioUploadUrl } from "@/lib/studio.functions";
import { effectiveStatus, fmtDate, invoiceTotals, money, portalLinkFor } from "@/lib/format";
import { weddingOnlyIds } from "@/lib/weddings";

// Club kit colour helper: shifts a hex colour toward black (amt < 0) or white (amt > 0).
function shade(hex: string, amt: number) {
  const raw = String(hex || "").replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const num = parseInt(full, 16);
  if (Number.isNaN(num) || full.length !== 6) return hex;
  const mix = (c: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return `#${[mix((num >> 16) & 255), mix((num >> 8) & 255), mix(num & 255)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
// Picks the first candidate that reads as a real club colour (skips white/black/near-grey).
function vivid(candidates: unknown[], fallback: string) {
  for (const c of candidates) {
    const raw = String(c ?? "").replace("#", "");
    const full = raw.length === 3 ? raw.split("").map((x) => x + x).join("") : raw;
    if (full.length !== 6) continue;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) continue;
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    if (Math.max(r, g, b) - Math.min(r, g, b) >= 40 && Math.max(r, g, b) >= 90) return "#" + full;
  }
  return fallback;
}



// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard · Nine3 Studio" }] }),
  component: Dashboard,
});

/** Reference-style stat card: icon chip top-left, big number, label, quiet hint. */
function Stat({ label, value, icon: Icon, to, hint, tint = "#B7C2C4", className = "", wide = false }: { label: string; value: any; icon: any; to?: string; hint?: string; tint?: string; className?: string; wide?: boolean }) {
  const inner = (
    wide ? (
      <span className="flex items-center gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl" style={{ background: `${tint}22`, color: tint }}><Icon className="h-5 w-5" /></span>
        <span className="min-w-0">
          <span className="flex items-baseline gap-2">
            <span className="font-heading text-2xl font-bold tabular-nums tracking-tight text-[#F5F1E8] sm:text-3xl">{value}</span>
            <span className="truncate text-sm font-medium text-[#F5F1E8]/70">{label}</span>
          </span>
          {hint && <span className="mt-0.5 block truncate text-xs leading-tight text-[#F5F1E8]/58 sm:text-[11px]">{hint}</span>}
        </span>
      </span>
    ) : (
      <>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl sm:h-12 sm:w-12 sm:rounded-2xl" style={{ background: `${tint}22`, color: tint }}><Icon className="h-5 w-5" /></span>
        <span className="mt-3 block truncate font-heading text-2xl font-bold tabular-nums tracking-tight text-[#F5F1E8] sm:mt-6 sm:text-3xl md:text-4xl">{value}</span>
        <span className="mt-1 block text-[13px] font-medium leading-tight text-[#F5F1E8]/70 sm:mt-1.5 sm:text-sm">{label}</span>
        {hint && <span className="mt-1 block text-xs leading-snug text-[#F5F1E8]/58 sm:text-[11px]">{hint}</span>}
      </>
    )
  );
  const cls = `group relative block min-w-0 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.09] sm:rounded-3xl sm:p-6 ${className}`;
  return to ? <Link to={to as never} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

function Dashboard() {
  const allProjects = useRows("projects", { select: "*, clients(name)" }).data ?? [];
  const allInvoices = useRows("invoices").data ?? [];
  const allTasks = useRows("tasks", { select: "*, projects(name)", order: "due_date", asc: true }).data ?? [];
  const allClients = useRows("clients").data ?? [];
  // Nine3 Weddings has its own portal and its own totals · keep wedding rows out of the studio dashboard
  const { clientIds: weddingClients, projectIds: weddingProjects } = weddingOnlyIds(allClients, allProjects);
  const clients = allClients.filter((c) => !weddingClients.has(c.id));
  const projects = allProjects.filter((p) => !weddingProjects.has(p.id));
  const invoices = allInvoices.filter((i) => !weddingClients.has(i.client_id) && !weddingProjects.has(i.project_id));
  const tasks = allTasks.filter((t) => !weddingClients.has(t.client_id) && !weddingProjects.has(t.project_id));
  const fixtures = useRows("sports_fixtures", { order: "match_date", asc: true }).data ?? [];
  const taskSave = useSave("tasks");
  const [tlTab, setTlTab] = useState("upcoming");

  const now = new Date();
  const monthKey = now.toISOString().slice(0, 7);
  const paidThisMonth = invoices.filter((i) => i.status === "paid" && (i.paid_at ?? i.issue_date)?.startsWith(monthKey)).reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const outstanding = invoices.filter((i) => ["sent", "overdue"].includes(effectiveStatus(i))).reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const active = projects.filter((p) => p.status === "active");
  const pending = tasks.filter((t) => t.status !== "done");
  const doneTasks = tasks.filter((t) => t.status === "done");
  const today = now.toISOString().slice(0, 10);
  const overdue = pending.filter((t) => t.due_date && t.due_date < today);
  const pct = tasks.length ? Math.round((doneTasks.length / tasks.length) * 100) : 0;
  const tlRows = tlTab === "upcoming" ? pending.filter((t) => !(t.due_date && t.due_date < today)).slice(0, 5)
    : tlTab === "overdue" ? overdue.slice(0, 5)
    : doneTasks.slice(-5).reverse();
  const tlEmpty = tlTab === "upcoming" ? "Nothing upcoming." : tlTab === "overdue" ? "Nothing overdue." : "No completed tasks yet.";

  const next = fixtures.find((f) => f.match_date >= today);
  const nextClient = next ? clients.find((c) => c.id === next.client_id) : undefined;
  const kits = ((next?.venue === "home" ? nextClient?.home_kit : nextClient?.away_kit) ?? {}) as { primary?: string; secondary?: string; accent?: string; badge?: string };
  const homeFixture = next?.venue === "home";
  const kit = {
    primary: kits.primary || (homeFixture ? "#0E55AF" : "#722F3B"),
    secondary: vivid([kits.secondary, kits.accent], homeFixture ? "#FFD520" : "#7EC8E3"),
    accent: kits.accent || (homeFixture ? "#FF8E52" : "#FFFFFF"),
  };
  const kitPanel = `linear-gradient(135deg, ${shade(kit.primary, -0.5)}, ${kit.primary} 58%, ${shade(kit.primary, 0.14)})`;
  const kitInk = shade(kit.primary, -0.62);
  const sportsClients = clients.filter((c) => c.portal_type === "sports" && c.portal_enabled);
  const recentIds: string[] = (() => { try { return JSON.parse(localStorage.getItem("nine3-recent-clients") ?? "[]"); } catch { return []; } })();
  const recent = recentIds.map((rid) => clients.find((c) => c.id === rid)).filter(Boolean);
  const wanted = ["Clients", "Projects", "Tasks", "Invoices", "Monthly payments", "Templates"];
  const nav = allNav.filter((n) => wanted.includes(n.label));
  const [fxOpen, setFxOpen] = useState<Any | null>(null);
  const fxSave = useSave("sports_fixtures");
  const showProjects = active.length > 0 ? active : [...projects].sort((a, b) => String(b.due_date ?? "").localeCompare(String(a.due_date ?? ""))).slice(0, 4);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="dash-wrap relative overflow-hidden rounded-3xl p-4 sm:p-6 lg:p-8">
      <div className="dash-glow" aria-hidden="true" />
      <header className="relative mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-7 sm:items-start sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-heading text-[1.4rem] leading-tight font-bold tracking-tight text-[#F5F1E8] sm:text-3xl md:text-[2.7rem]">Your Studio Dashboard</h1>
          <p className="mt-1 text-[11px] text-[#F5F1E8]/70 sm:mt-1.5 sm:text-sm">Welcome back · {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link to="/tasks" className="rounded-full border border-white/12 bg-white/[0.07] px-3.5 py-2 text-xs font-semibold text-[#F5F1E8]/90 transition-colors hover:bg-white/[0.12] hover:text-[#F5F1E8] sm:px-4 sm:py-2 sm:text-sm">All tasks</Link>
          <button type="button" onClick={signOut} className="rounded-full border border-white/12 bg-white/[0.07] px-3.5 py-2 text-xs font-semibold text-[#F5F1E8]/90 transition-colors hover:bg-white/[0.12] hover:text-[#F5F1E8] sm:px-4 sm:py-2 sm:text-sm">Sign out</button>
        </div>
      </header>

      <div className="relative mb-3 grid grid-cols-2 gap-2.5 sm:mb-4 sm:gap-4 lg:grid-cols-3">
        <Stat label="Active projects" value={active.length} icon={FolderKanban} to="/projects" hint={`${projects.length} total`} />
        <Stat label="Outstanding" value={money(outstanding)} icon={Receipt} to="/invoices" hint={`${money(paidThisMonth)} paid this month`} tint="#E8B25C" />
        <Stat wide label="Active clients" value={clients.filter((c) => c.status === "active").length} icon={Users} to="/clients" hint={`${clients.length} on the books`} className="col-span-2 lg:col-span-1" />
      </div>

      <div className="relative grid gap-3 sm:gap-4 lg:grid-cols-3">
        {/* Active projects */}
        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur sm:rounded-3xl sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold text-[#F5F1E8]">Active projects</h2>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#F5F1E8]/70">{showProjects.length}</span>
          </div>
          {showProjects.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#F5F1E8]/62">No projects yet.</p>
          ) : (
            <ul className="space-y-2">
              {showProjects.map((p) => (
                <li key={p.id} className="rounded-xl border border-white/[0.07] bg-white/[0.04] px-4 py-3 transition-colors hover:border-white/15 hover:bg-white/[0.07]">
                  <div className="flex items-start justify-between gap-2">
                    <Link to="/projects/$id" params={{ id: p.id }} className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-[#F5F1E8] underline-offset-4 hover:underline">{p.name}</Link>
                    <span className="shrink-0"><StatusBadge status={p.status} /></span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-[#F5F1E8]/62">
                    <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 font-medium text-[#F5F1E8]/65">{p.clients?.name ?? "No client"}</span>
                    {p.due_date && <span>Due {fmtDate(p.due_date)}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tasks */}
        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur sm:rounded-3xl sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold text-[#F5F1E8]">Tasks</h2>
            <Link to="/tasks" className="rounded-full bg-[#123E42] px-3.5 py-1.5 text-xs font-semibold text-[#F5F1E8] ring-1 ring-white/10 transition hover:bg-[#174B50]">All tasks</Link>
          </div>
          <div className="mb-3 flex w-full rounded-full border border-white/10 bg-white/[0.05] p-1">
            {[["upcoming", `Upcoming (${pending.filter((t) => !(t.due_date && t.due_date < today)).length})`], ["overdue", `Overdue (${overdue.length})`], ["completed", "Completed"]].map(([v, l]) => (
              <button key={v as string} type="button" onClick={() => setTlTab(v as string)} className={`flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[11.5px] font-semibold transition sm:py-1.5 sm:text-xs ${tlTab === v ? "bg-[#123E42] text-[#F5F1E8] shadow-sm" : "text-[#F5F1E8]/70 hover:text-[#F5F1E8]"}`}>{l}</button>
            ))}
          </div>
          {tlRows.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#F5F1E8]/62">{tlEmpty}</p>
          ) : (
            <ul className="space-y-2">
              {tlRows.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2.5 transition-colors hover:border-white/15 hover:bg-white/[0.07]">
                  {tlTab !== "completed" ? (
                    <button type="button" aria-label="Mark done" onClick={() => taskSave.mutate({ id: t.id, status: "done" })} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition" style={{ borderColor: "rgba(183,194,196,.45)" }}><Check className="h-3 w-3 text-[#B7C2C4]" /></button>
                  ) : <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#7AD3A5]"><Check className="h-3 w-3 text-[#123E42]" strokeWidth={3} /></span>}
                  <span className={`min-w-0 flex-1 truncate text-sm font-medium ${tlTab === "completed" ? "text-[#F5F1E8]/58 line-through" : "text-[#F5F1E8]"}`}>{t.title}</span>
                  <span className="shrink-0 text-[11px] text-[#F5F1E8]/58">{t.due_date ? fmtDate(t.due_date) : ""}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            <div className="zd-progress"><span style={{ width: `${pct}%` }} /></div>
            <p className="mt-2 text-[11px] text-[#F5F1E8]/62">{doneTasks.length}/{tasks.length} done · {pct}% complete</p>
          </div>
        </section>

        {/* Quick links + matchday */}
        <div className="space-y-4">
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur sm:rounded-3xl sm:p-6">
            <h2 className="mb-4 font-heading text-lg font-semibold text-[#F5F1E8]">Quick links</h2>
            <div className="grid grid-cols-3 gap-2">
              {nav.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to as never} className="group flex flex-col items-start gap-2 rounded-xl border border-white/10 bg-[#13383B] p-3 transition-all hover:-translate-y-0.5 hover:border-[#B7C2C4]/45 hover:bg-[#174B50]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#DCE9E5]"><Icon className="h-4 w-4" /></span>
                  <span className="text-xs font-semibold leading-tight text-[#F5F1E8]">{label}</span>
                </Link>
              ))}
            </div>
            {sportsClients.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#F5F1E8]/62">Sports portals</p>
                {sportsClients.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.04] p-2.5">
                    <span className="min-w-0 truncate text-sm font-medium text-[#F5F1E8]">{c.name}</span>
                    <div className="flex shrink-0 gap-1.5">
                      {c.portal_token && <a href={portalLinkFor(c)} target="_blank" rel="noreferrer" className="rounded-full bg-[#F5F1E8] px-3 py-1.5 text-xs font-semibold text-[#174B50] transition hover:bg-white">Portal</a>}
                      <Link to="/tasks" className="rounded-full border border-white/25 px-3 py-1.5 text-xs font-semibold text-[#F5F1E8] transition hover:bg-white/10">Tasks</Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {next && nextClient && (
            <button
              type="button"
              onClick={() => setFxOpen(next)}
              className="dash-hero portal-fade group relative block w-full overflow-hidden rounded-3xl p-5 text-left text-white"
              style={{ backgroundImage: kitPanel, boxShadow: `0 18px 46px -22px ${shade(kit.primary, -0.4)}` }}
            >
              <div className="hero-bg-lines" aria-hidden="true" />
              <div className="relative">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em]" style={{ color: kit.secondary }}>
                    {nextClient.name}
                  </p>
                  <span
                    className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em]"
                    style={{ background: kit.secondary, color: kitInk }}
                  >
                    {homeFixture ? "Home" : "Away"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-white/62">Next match</p>
                <h2 className="font-heading mt-1 text-xl font-bold tracking-tight md:text-2xl">{homeFixture ? "vs" : "away at"} {next.opponent}</h2>
                <div className="dash-underline mt-2" style={{ background: `linear-gradient(90deg,${kit.secondary},${kit.accent})` }} />
                <p className="mt-2 text-xs text-white/80">
                  {fmtDate(next.match_date)} · {homeFixture ? "Home" : "Away"}{next.competition ? ` · ${next.competition}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <Link to="/tasks" className="rounded-full border border-white/25 bg-white/[0.14] px-3.5 py-2 text-xs font-semibold text-white backdrop-blur transition-colors hover:bg-white/25">Graphics to-do ({tasks.filter((t) => t.status !== "done" && t.client_id === next.client_id).length})</Link>
                  {nextClient.portal_token && <a href={portalLinkFor(nextClient)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold shadow-lg transition-transform hover:scale-[1.03]" style={{ background: kit.secondary, color: kitInk }}>Open portal <ExternalLink className="h-3.5 w-3.5" /></a>}
                </div>
              </div>
            </button>
          )}
        </div>
      </div>

      {fxOpen && <MatchdayDialog f={fxOpen} client={nextClient ?? clients.find((c) => c.id === fxOpen.client_id)} save={fxSave} onClose={() => setFxOpen(null)} />}

      <style>{`
        .dash-wrap { background: transparent; border-radius: 0 !important; padding-left: 0 !important; padding-right: 0 !important; }
        .dash-glow { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 88% 0%, rgba(183,194,196,.16), transparent 42%), radial-gradient(circle at 0% 95%, rgba(23,75,80,.35), transparent 45%); }
        .dash-glow + * { position: relative; }
        .dash-hero { background: linear-gradient(120deg,#1B565C 0%,#123E42 55%,#0F3033 100%); border: 1px solid rgba(183,194,196,.16); box-shadow: 0 24px 60px -24px rgba(0,0,0,.6); transition: transform .3s ease, box-shadow .3s ease; }
        .dash-hero:hover { transform: translateY(-2px); box-shadow: 0 30px 70px -24px rgba(23,75,80,.65); }
        .hero-bg-lines { position: absolute; inset: 0; pointer-events: none; background-image: repeating-linear-gradient(115deg, rgba(255,255,255,.06) 0 1px, transparent 1px 30px), radial-gradient(circle at 88% 15%, rgba(183,194,196,.14), transparent 50%); }
        .dash-underline { height: 4px; width: 110px; border-radius: 999px; background: linear-gradient(90deg,#DCE9E5,rgba(183,194,196,.2)); animation: dashshine 2.8s ease-in-out infinite; }
        @keyframes dashshine { 0%,100% { width: 110px; opacity: .95; } 50% { width: 190px; opacity: .55; } }
        .zd-progress { height: 8px; border-radius: 999px; background: rgba(255,255,255,.12); overflow: hidden; }
        .zd-progress span { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg,#DCE9E5,#7FA9AC); transition: width .6s ease; }
        @media (prefers-reduced-motion: reduce) { .dash-underline { animation: none; } .dash-hero { transition: none; } }
        @media (max-width: 640px) { .dash-hero { padding: 1.1rem !important; } .dash-hero h2 { font-size: 1.3rem !important; } }
      `}</style>
    </div>
  );
}

function MatchdayDialog({ f, client, save, onClose }: { f: Any; client: Any; save: Any; onClose: () => void }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [gfx, setGfx] = useState<Any[]>(((f.graphics ?? []) as Any[]).map((x) => ({ ...x })));
  const [addName, setAddName] = useState("");
  const [busyIdx, setBusyIdx] = useState<number | null>(null);
  const d = new Date(`${f.match_date}T00:00:00`);

  async function persist(list: Any[], msg: string) {
    try {
      await save.mutateAsync({ id: f.id, graphics: list });
      setGfx(list);
      toast.success(msg);
      return true;
    } catch (e) { toast.error((e as Error).message); return false; }
  }

  function toggle(i: number) {
    const list = gfx.map((x, j) => j === i ? { ...x, done: !x.done } : x);
    persist(list, list[i].done ? "Marked ready" : "Marked as to-do");
  }

  function removeItem(i: number) {
    if (!confirm("Remove this graphic from the list?")) return;
    persist(gfx.filter((_, j) => j !== i), "Removed");
  }

  async function upload(i: number, file: File) {
    if (!client) { toast.error("This fixture is not linked to a client, so the file has nowhere to go."); return; }
    const slot = String(gfx[i]?.name ?? "");
    if (!slot) return;
    setBusyIdx(i);
    try {
      // Upload straight to storage through a server-issued link, then let the server write the
      // slot, so nothing about this depends on the browser's own permissions.
      const up = await retryOnce(() => studioUploadUrl({ data: { clientId: client.id, fileName: file.name } }));
      const { error } = await supabase.storage.from("files").uploadToSignedUrl(up.path, up.uploadToken, file);
      if (error) throw new Error(error.message || "The file did not upload.");
      const res = await retryOnce(() => studioSetGraphic({ data: { fixtureId: f.id, slot, path: up.path, fileName: file.name, done: true } }));
      const saved = (res as Any)?.graphics as Any[] | undefined;
      if (saved) setGfx(saved.map((x) => ({ ...x })));
      toast.success(`${slot} uploaded · now at the top of the client portal`);
    } catch (e) { toast.error((e as Error).message); }
    setBusyIdx(null);
  }

  async function addGraphic(e: React.FormEvent) {
    e.preventDefault();
    if (!addName.trim()) return;
    const name = addName.trim();
    const ok = await persist([...gfx, { name, done: false }], "Graphic added");
    if (ok) await logActivity(f.client_id, `Studio added ${name} to the matchday list`, "studio");
    setAddName("");
  }

  // Copies a 7-day download link so it can be pasted straight into a message.
  async function copyLink(path: string) {
    try {
      const { data, error } = await supabase.storage.from("files").createSignedUrl(path, 604800);
      if (error || !data?.signedUrl) throw error ?? new Error("Could not create the link");
      await navigator.clipboard.writeText(data.signedUrl);
      toast.success("Download link copied · valid for 7 days");
    } catch (e) { toast.error((e as Error).message); }
  }

  // Opens a ready-written email so the club hears about a new drop in one tap.
  function emailFiles() {
    if (!client?.portal_email) { toast.error("Add a sign-in email to this client first"); return; }
    const link = client.portal_token ? portalLinkFor(client) : "";
    const files = gfx.filter((x) => x.path).map((x) => `- ${x.name}${x.fileName ? ` (${x.fileName})` : ""}`);
    const first = String(client.name ?? "").split(" ")[0] || "there";
    const subject = `New matchday graphics · ${f.venue === "home" ? "vs" : "away at"} ${f.opponent} · ${fmtDate(f.match_date)}`;
    const lines = [`Hi ${first},`, "", "This week's matchday graphics are ready. Open your portal and tap download on any file:", link, "", ...files, "", "Any problems, just reply to this email.", "", "Thanks,", "Natalie"];
    window.location.href = `mailto:${client.portal_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
  }

  const done = gfx.filter((x) => x.done).length;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#071619]/70 backdrop-blur-sm md:items-center md:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="fx-dialog max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/12 bg-[#12292c] p-7 text-[#F5F1E8] shadow-[0_40px_90px_-20px_rgba(0,0,0,.65)] md:rounded-3xl" onClick={(e: Any) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Matchday · {fmtDate(f.match_date)}</p>
            <h3 className="mt-1 font-heading text-2xl font-bold tracking-tight text-[#F5F1E8]">{f.venue === "home" ? "vs" : "away at"} {f.opponent}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{f.venue === "home" ? "Home" : "Away"}{f.competition ? ` · ${f.competition}` : ""}{client ? ` · ${client.name}` : ""}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-[#F5F1E8]/60 transition hover:bg-white/10 hover:text-[#F5F1E8]" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="zd-progress mt-4 mb-5"><span style={{ width: `${gfx.length ? (done / gfx.length) * 100 : 0}%` }} /></div>
        {f.notes && <p className="mb-4 rounded-xl bg-accent/50 p-3 text-sm text-muted-foreground">{f.notes}</p>}
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Graphics · {done}/{gfx.length} done</p>
        <p className="mb-3 text-xs text-muted-foreground">Use <span className="font-semibold text-primary">Upload file</span> to attach the finished graphic. Anything with a file shows at the top of the client portal, ready to tap and save.</p>
        <ul className="space-y-2">
          {gfx.map((x, i) => (
            <li key={i} className="rounded-xl border border-border/60 bg-background/70 px-3 py-2.5">
              <div className="flex items-center gap-3">
                <button type="button" aria-label={x.done ? "Mark as to-do" : "Tick off"} onClick={() => toggle(i)} className={`shrink-0 rounded-full border p-1 transition ${x.done ? "border-[#7AD3A5] bg-[#7AD3A5] text-[#0F3033]" : "border-muted-foreground/40 text-muted-foreground hover:border-primary hover:text-primary"}`}><Check className="h-3.5 w-3.5" /></button>
                <span className={`min-w-0 flex-1 truncate text-sm font-medium ${x.done ? "text-muted-foreground" : ""}`}>{x.name}</span>
                {x.done && !x.path && !x.text && <span className="shrink-0 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">No file</span>}
                {x.by === "client" && <span className="shrink-0 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-success">From client</span>}
                {x.path && <button type="button" onClick={() => openFile(x.path)} className="flex shrink-0 items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success transition hover:bg-success/20"><Download className="h-3 w-3 shrink-0" /> <span className="max-w-[7.5rem] truncate">{x.fileName ?? "View"}</span></button>}
                {x.path && <button type="button" onClick={() => copyLink(x.path)} title="Copy a download link you can send on" className="shrink-0 rounded-full border border-border/60 px-2 py-1 text-[11px] font-semibold text-muted-foreground transition hover:border-primary hover:text-primary">Link</button>}
                <label className="flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary transition hover:bg-primary/20" title={x.path ? "Replace this file" : "Upload the finished graphic"}>
                  {busyIdx === i ? <span className="block h-3.5 w-3.5 animate-pulse rounded-full bg-primary/40" /> : <><Upload className="h-3.5 w-3.5" /><span>{x.path ? "Replace" : "Upload file"}</span></>}
                  <input type="file" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(i, file); e.target.value = ""; }} />
                </label>
                <button type="button" aria-label="Remove" onClick={() => removeItem(i)} className="rounded-full p-1 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
              {x.text && (
                <p className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm leading-relaxed text-[#F5F1E8]/85">{x.text}</p>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={addGraphic} className="mt-4 flex gap-2">
          <Input value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="Add a graphic to this match…" />
          <Button type="submit" variant="outline"><Plus className="h-4 w-4" /> Add</Button>
        </form>
        <div className="mt-6 flex flex-wrap gap-2 border-t border-border/60 pt-5">
          {client?.portal_token && <a href={portalLinkFor(client)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-deep">Open portal <ExternalLink className="h-4 w-4" /></a>}
          {client?.portal_email && <button type="button" onClick={emailFiles} className="inline-flex items-center gap-2 rounded-full border border-border/60 px-4 py-2 text-sm font-semibold text-muted-foreground transition hover:border-primary hover:text-primary">Email the files</button>}
          <Button variant="ghost" onClick={onClose} className="text-muted-foreground hover:bg-accent hover:text-primary">Done</Button>
        </div>
      </div>
    </div>
  );
}
