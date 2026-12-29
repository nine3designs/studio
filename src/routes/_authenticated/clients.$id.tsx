import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Copy,
  ExternalLink,
  FileText,
  FolderKanban,
  GitBranch,
  ListChecks,
  Mail,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Empty, FormDialog, PageHeader, StatusBadge } from "@/components/common";
import { FX_SLOTS, normalizeGraphics } from "@/lib/graphics";
import { db, logActivity, openFile, retryOnce, uploadFile, useRemove, useRows, useSave } from "@/lib/db";
import { deleteClientCompletely } from "@/lib/deleteClient";
import { supabase } from "@/integrations/supabase/client";
import { studioSetGraphic, studioUploadUrl } from "@/lib/studio.functions";
import { sendClientUpdateEmail } from "@/lib/notify.functions";
import { effectiveStatus, fmtDate, invoiceTotals, money, nextDocNumber, portalLink, portalLinkFor, randomToken, slugifyPortal } from "@/lib/format";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/clients/$id")({
  head: () => ({ meta: [{ title: "Client · Nine3 Studio" }] }),
  component: ClientDetail,
});

const sel = "h-9 rounded-md border border-input bg-transparent px-3 text-sm";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function VersionButton({ f, clientId }: { f: any; clientId: string }) {
  const save = useSave("deliverables");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input ref={ref} type="file" className="hidden" onChange={async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBusy(true);
        try {
          const path = await uploadFile(clientId, file);
          await save.mutateAsync({
            id: f.id,
            file_path: path,
            file_name: file.name,
            status: "pending",
            feedback: null,
            history: [...(f.history ?? []), { path: f.file_path, name: f.file_name, at: (f.updated_at ?? f.created_at ?? "").slice(0, 10) }],
          });
          await logActivity(clientId, `New version shared: ${f.title}`);
          toast.success("New version shared with client");
        } catch (err) {
          toast.error((err as Error).message);
        }
        setBusy(false);
        if (ref.current) ref.current.value = "";
      }} />
      <button disabled={busy} title="Share a new version (keeps the old one in history)" onClick={() => ref.current?.click()} className="text-muted-foreground hover:text-primary"><GitBranch className="h-4 w-4" /></button>
    </>
  );
}

const isQuoteStatus = (s: string) => s.startsWith("quote");

// Hub panels are cream cards with dark text · easier on the eyes than the dark glass panels.
const panelCls = "n3-light min-w-0 overflow-hidden rounded-2xl border border-[#174B50]/15 bg-[#F5F1E8] p-4 text-[#272B2B] shadow-[0_18px_40px_-32px_rgba(0,0,0,0.8)] sm:p-5";
const softCardCls = "n3-light min-w-0 overflow-hidden rounded-2xl border border-[#174B50]/15 bg-[#DEE9E9] p-4 text-[#272B2B] shadow-[0_18px_40px_-32px_rgba(0,0,0,0.8)] sm:p-5";
const rowCls = "flex items-center justify-between gap-3 border-b border-[#174B50]/10 py-2.5 text-sm last:border-0";
const hintCls = "text-[11px] font-semibold uppercase tracking-[0.18em] text-[#174B50]/60";
const lightBtn = "border-[#174B50]/25 bg-transparent text-[#174B50] hover:bg-[#174B50]/10 hover:text-[#174B50]";
const lightInput = "border-[#174B50]/20 bg-white/70 text-[#272B2B] placeholder:text-[#272B2B]/40 focus-visible:ring-[#174B50]/40";
// Recolours the shared form controls inside a cream panel (they ship dark by default).
const panelTint = "[&_label]:text-[#272B2B] [&_input]:border-[#174B50]/20 [&_input]:bg-white/70 [&_input]:text-[#272B2B] [&_select]:border-[#174B50]/20 [&_select]:bg-white/70 [&_select]:text-[#272B2B] [&_textarea]:border-[#174B50]/20 [&_textarea]:bg-white/70 [&_textarea]:text-[#272B2B] [&_.text-muted-foreground]:text-[#272B2B]/65";
const formPanelCls = `${panelCls} space-y-4 ${panelTint}`;

/** Add one project after another without closing the dialog · Nat asked for multi-add from the client page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function NewProjectDialog({ client, open, onOpenChange }: { client: any; open: boolean; onOpenChange: (o: boolean) => void }) {
  const save = useSave("projects", "Project added");
  const blank = { name: "", status: "active", due_date: "", budget: "" };
  const [v, setV] = useState(blank);
  const [added, setAdded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!v.name.trim()) { toast.error("Give the project a name"); return; }
    setBusy(true);
    try {
      await save.mutateAsync({
        client_id: client.id,
        name: v.name.trim(),
        status: v.status,
        start_date: new Date().toISOString().slice(0, 10),
        due_date: v.due_date || null,
        budget: v.budget ? Number(v.budget) : null,
      });
      await logActivity(client.id, `Studio added project: ${v.name.trim()}`);
      setAdded((a) => [...a, v.name.trim()]);
      setV(blank);
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <FormDialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setV(blank); setAdded([]); } }} title={`Add a project for ${client.name}`}>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5"><Label>Project name</Label><Input autoFocus value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Website redesign" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label>Due date</Label><Input type="date" value={v.due_date} onChange={(e) => setV({ ...v, due_date: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Budget (£)</Label><Input type="number" value={v.budget} onChange={(e) => setV({ ...v, budget: e.target.value })} placeholder="Optional" /></div>
        </div>
        <div className="space-y-1.5">
          <Label>Status</Label>
          <select className={sel + " w-full"} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>
            <option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option>
          </select>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Adding…" : "Add project"}</Button>
        {added.length > 0 && (
          <div className="rounded-xl border border-white/10 bg-white/[0.06] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B7C2C4]">Added this session</p>
            <ul className="mt-2 space-y-1 text-sm text-[#F5F1E8]/80">{added.map((n, i) => <li key={`${n}-${i}`}>✓ {n}</li>)}</ul>
            <p className="mt-2 text-xs text-[#F5F1E8]/50">Enter another name to keep going, or close when you're done.</p>
          </div>
        )}
      </form>
    </FormDialog>
  );
}

/** Inline milestone adder so a new project can be broken down without leaving the page. */
function MilestoneAdder({ projectId, position }: { projectId: string; position: number }) {
  const save = useSave("milestones");
  const [title, setTitle] = useState("");
  return (
    <form
      className="mt-3 flex flex-col gap-2 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        save.mutate({ project_id: projectId, title: title.trim(), position, done: false });
        setTitle("");
      }}
    >
      <Input className={`h-9 text-sm ${lightInput}`} placeholder="Add a milestone…" value={title} onChange={(e) => setTitle(e.target.value)} />
      <Button type="submit" size="sm" variant="outline" className={`h-9 shrink-0 ${lightBtn}`}><Plus className="h-3.5 w-3.5" /> Add</Button>
    </form>
  );
}

function ClientDetail() {
  const { id } = Route.useParams();
  const client = (useRows("clients", { eq: ["id", id] }).data ?? [])[0];
  const [tab, setTab] = useState("overview");
  if (!client) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const label =
    client.portal_type === "sports"
      ? "Sports weekly client"
      : client.portal_type === "pm"
        ? "Project management client"
        : "Client";
  return (
    <div className="min-w-0">
      <Link to="/clients" className="text-xs text-[#F5F1E8]/60 hover:text-[#F5F1E8]">← All clients</Link>
      <div className="mt-3">
        <PageHeader
          eyebrow={label}
          title={client.name}
          subtitle={client.company ?? client.email ?? undefined}
          action={<HubActions client={client} />}
        />
      </div>
      <HubStats client={client} />
      <Tabs value={tab} onValueChange={setTab} className="mt-6 min-w-0">
        <TabsList className="mb-5 flex w-full max-w-full snap-x justify-start gap-1 overflow-x-auto scroll-smooth rounded-xl p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mb-6">
          <TabsTrigger className="shrink-0 whitespace-nowrap" value="overview">Overview</TabsTrigger>
          <TabsTrigger className="shrink-0 whitespace-nowrap" value="projects">Projects</TabsTrigger>
          <TabsTrigger className="shrink-0 whitespace-nowrap" value="invoices">Invoices</TabsTrigger>
          <TabsTrigger className="shrink-0 snap-start whitespace-nowrap" value="documents">Docs</TabsTrigger>
          <TabsTrigger className="shrink-0 snap-start whitespace-nowrap" value="files">Files</TabsTrigger>
          <TabsTrigger className="shrink-0 whitespace-nowrap" value="onboarding">Onboarding</TabsTrigger>
          {client.portal_type === "sports" && <TabsTrigger className="shrink-0 whitespace-nowrap" value="sports">Sports</TabsTrigger>}
          <TabsTrigger className="shrink-0 snap-start whitespace-nowrap" value="portal">Portal</TabsTrigger>
          <TabsTrigger className="shrink-0 whitespace-nowrap" value="activity">Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><ClientOverview client={client} onJump={setTab} /></TabsContent>
        <TabsContent value="projects"><ClientProjects client={client} /></TabsContent>
        <TabsContent value="invoices"><ClientInvoices client={client} /></TabsContent>
        <TabsContent value="documents"><ClientDocuments client={client} /></TabsContent>
        <TabsContent value="files"><Files clientId={id} /></TabsContent>
        <TabsContent value="onboarding"><Onboarding client={client} /></TabsContent>
        <TabsContent value="sports"><Sports client={client} /></TabsContent>
        <TabsContent value="portal"><PortalSettings client={client} /></TabsContent>
        <TabsContent value="activity"><Activity clientId={id} /></TabsContent>
      </Tabs>
    </div>
  );
}

/** Creates a draft invoice or quote for this client, correctly numbered, then opens the editor. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function useQuickDoc(client: any) {
  const all = useRows("invoices", { order: "issue_date" }).data ?? [];
  const save = useSave("invoices", "Created");
  const navigate = useNavigate();
  const create = async (kind: "invoice" | "quote") => {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const row = await save.mutateAsync({
        client_id: client.id,
        number: nextDocNumber(all, kind),
        status: kind === "quote" ? "quote_draft" : "draft",
        issue_date: today,
        due_date: kind === "quote" ? null : new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10),
        items: [{ description: "Design services", quantity: 1, rate: 0 }],
        tax_rate: 0,
      });
      navigate({ to: "/invoices/$id", params: { id: row.id } });
    } catch (err) {
      toast.error((err as Error).message);
    }
  };
  return create;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function HubActions({ client }: { client: any }) {
  const link = portalLinkFor(client);
  const [projOpen, setProjOpen] = useState(false);
  const create = useQuickDoc(client);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [killing, setKilling] = useState(false);
  async function killClient() {
    if (!confirm(`Delete ${client.name}? This removes their portal, projects, quotes, invoices, contracts and files. It can't be undone.`)) return;
    setKilling(true);
    try {
      await deleteClientCompletely(client.id);
      qc.invalidateQueries();
      toast.success(`${client.name} deleted`);
      navigate({ to: "/clients" });
    } catch (err) {
      toast.error((err as Error).message);
      setKilling(false);
    }
  }
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
      <Button className="col-span-2 h-10 justify-center sm:col-auto sm:h-8" onClick={() => setProjOpen(true)}><Plus className="h-4 w-4" /> Add project</Button>
      <Button size="sm" variant="outline" className="h-10 justify-center sm:h-8" onClick={() => create("quote")}><FileText className="h-4 w-4" /> New quote</Button>
      <Button size="sm" variant="outline" className="h-10 justify-center sm:h-8" onClick={() => create("invoice")}><Receipt className="h-4 w-4" /> New invoice</Button>
      <Button variant="outline" size="sm" className="h-10 justify-center sm:h-8" onClick={() => { navigator.clipboard.writeText(link); toast.success("Portal link copied"); }}>
        <Copy className="h-4 w-4" /> Portal link
      </Button>
      <Button variant="outline" size="sm" className="col-span-2 h-10 justify-center sm:col-auto sm:h-8" asChild>
        <a href={link} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Open portal</a>
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={killing}
        title="Delete this client and their portal"
        className="col-span-2 h-10 justify-center text-destructive hover:bg-destructive/10 sm:col-auto sm:h-8"
        onClick={killClient}
      >
        <Trash2 className="h-4 w-4" /> {killing ? "Deleting…" : "Delete"}
      </Button>
      <NewProjectDialog client={client} open={projOpen} onOpenChange={setProjOpen} />
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function HubCard({ label, value, hint, icon: Icon, tone = "#174B50", soft = false }: { label: string; value: React.ReactNode; hint?: string; icon: React.ComponentType<{ className?: string }>; tone?: string; soft?: boolean }) {
  return (
    <div className={soft ? softCardCls : panelCls}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ background: `${tone}1A`, color: tone }}>
          <Icon className="h-4 w-4" />
        </span>
        <p className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-[#174B50]/60">{label}</p>
      </div>
      <p className="mt-2 font-heading text-xl font-bold tabular-nums tracking-tight text-[#272B2B] sm:mt-3 sm:text-3xl">{value}</p>
      {hint && <p className="mt-0.5 hidden text-[11px] text-[#272B2B]/60 sm:mt-1 sm:block">{hint}</p>}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function HubStats({ client }: { client: any }) {
  const invoices = useRows("invoices", { eq: ["client_id", client.id], order: "issue_date" }).data ?? [];
  const cards = useRows("board_cards", { eq: ["client_id", client.id] }).data ?? [];
  const time = useRows("time_entries", { eq: ["client_id", client.id] }).data ?? [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const live = invoices.filter((i: any) => !isQuoteStatus(effectiveStatus(i)));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const owed = live.filter((i: any) => ["sent", "overdue"].includes(effectiveStatus(i)));
  const outstanding = owed.reduce(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (s: number, i: any) => s + invoiceTotals(i.items, i.tax_rate).total,
    0,
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const overdue = owed.filter((i: any) => effectiveStatus(i) === "overdue").length;
  const year = new Date().getFullYear().toString();
  const paid = live
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((i: any) => effectiveStatus(i) === "paid" && String(i.issue_date ?? "").startsWith(year))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .reduce((s: number, i: any) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const month = new Date().toISOString().slice(0, 7);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hours = time.filter((t: any) => String(t.started_at ?? "").slice(0, 7) === month)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .reduce((s: number, t: any) => s + Number(t.minutes ?? 0), 0) / 60;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const openTasks = cards.filter((c: any) => c.status !== "done").length;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doneTasks = cards.filter((c: any) => c.status === "done").length;

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <HubCard
        label="Outstanding"
        value={money(outstanding)}
        icon={Receipt}
        tone="#8A6B20"
        hint={overdue > 0 ? `${overdue} overdue` : owed.length > 0 ? `${owed.length} awaiting payment` : "All settled"}
      />
      <HubCard label={`Paid in ${year}`} value={money(paid)} icon={Wallet} tone="#2E6B52" soft hint={`${live.length} invoices raised`} />
      <HubCard label="Hours this month" value={`${hours.toFixed(1)}h`} icon={Clock3} tone="#174B50" hint={`${time.length} entries logged`} />
      <HubCard label="Open tasks" value={openTasks} icon={ListChecks} tone="#3F5E60" soft hint={`${doneTasks} done`} />
    </div>
  );
}

/** Collapsible panel so a client hub is not one long wall on a phone. */
function Fold({ title, count, children, collapseOnPhone = false }: { title: string; count?: number; children: React.ReactNode; collapseOnPhone?: boolean }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (collapseOnPhone && typeof window !== "undefined" && window.innerWidth < 768) setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section className={panelCls}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <h2 className="flex min-w-0 items-center gap-2 font-heading text-base font-semibold text-[#174B50]">
          <span className="truncate">{title}</span>
          {typeof count === "number" && <span className="shrink-0 rounded-full bg-[#174B50]/10 px-2 py-0.5 text-[11px] font-semibold text-[#174B50]/70">{count}</span>}
        </h2>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#174B50]/50 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ClientOverview({ client, onJump }: { client: any; onJump: (tab: string) => void }) {
  const [allProjects, setAllProjects] = useState(false);
  const invoices = useRows("invoices", { eq: ["client_id", client.id], order: "issue_date" }).data ?? [];
  const proposals = useRows("proposals", { eq: ["client_id", client.id] }).data ?? [];
  const files = useRows("deliverables", { eq: ["client_id", client.id] }).data ?? [];
  const onboarding = useRows("onboarding_items", { eq: ["client_id", client.id], order: "position", asc: true }).data ?? [];
  const projects = useRows("projects", { eq: ["client_id", client.id] }).data ?? [];
  const activity = useRows("activity_log", { eq: ["client_id", client.id] }).data ?? [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const live = invoices.filter((i: any) => !isQuoteStatus(effectiveStatus(i)));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const overdue = live.filter((i: any) => effectiveStatus(i) === "overdue");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const awaiting = live.filter((i: any) => effectiveStatus(i) === "sent");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const awaitingSig = proposals.filter((p: any) => p.status === "sent");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const proofs = files.filter((f: any) => f.kind === "proof" && f.status === "pending");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onboardLeft = onboarding.filter((o: any) => !o.done).length;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const liveProjects = projects.filter((p: any) => p.status !== "completed");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const total = (rows: any[]) => rows.reduce((s: number, i: any) => s + invoiceTotals(i.items, i.tax_rate).total, 0);

  const attention: { title: string; meta: string; tone: string; tab: string; icon: typeof Receipt }[] = [];
  if (overdue.length > 0)
    attention.push({ title: `${overdue.length} invoice${overdue.length === 1 ? "" : "s"} overdue`, meta: `${money(total(overdue))} past the due date`, tone: "#A8413A", tab: "invoices", icon: AlertTriangle });
  if (awaiting.length > 0)
    attention.push({ title: `${awaiting.length} invoice${awaiting.length === 1 ? "" : "s"} awaiting payment`, meta: money(total(awaiting)), tone: "#8A6B20", tab: "invoices", icon: Receipt });
  if (awaitingSig.length > 0)
    attention.push({ title: `${awaitingSig.length} document${awaitingSig.length === 1 ? "" : "s"} awaiting signature`, meta: awaitingSig[0]?.title ?? "Sent, not signed yet", tone: "#3E5D7A", tab: "documents", icon: FileText });
  if (proofs.length > 0)
    attention.push({ title: `${proofs.length} proof${proofs.length === 1 ? "" : "s"} with the client`, meta: "Waiting on their feedback", tone: "#4F6E70", tab: "files", icon: Upload });
  if (onboardLeft > 0)
    attention.push({ title: `Onboarding ${onboarding.length - onboardLeft}/${onboarding.length} complete`, meta: `${onboardLeft} item${onboardLeft === 1 ? "" : "s"} still to do`, tone: "#2E6B52", tab: "onboarding", icon: ListChecks });

  return (
    <div className="grid min-w-0 gap-3.5 sm:gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      <section className={panelCls}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-heading text-base font-semibold text-[#174B50]">Needs your attention</h2>
          <span className={hintCls}>{attention.length} open</span>
        </div>
        {attention.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#174B50]/25 p-6 text-center text-sm text-[#272B2B]/60">
            Nothing waiting on you. All clear.
          </p>
        ) : (
          <ul className="space-y-2">
            {attention.map((a) => {
              const Icon = a.icon;
              return (
                <li key={a.title}>
                  <button
                    type="button"
                    onClick={() => onJump(a.tab)}
                    className="group flex w-full items-center gap-3 rounded-xl border border-[#174B50]/15 bg-[#174B50]/[0.04] px-3.5 py-2.5 text-left transition hover:border-[#174B50]/30 hover:bg-[#174B50]/[0.08]"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ background: `${a.tone}22`, color: a.tone }}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[#174B50]">{a.title}</span>
                      <span className="block truncate text-xs text-[#272B2B]/60">{a.meta}</span>
                    </span>
                    <span className="text-xs font-semibold text-[#174B50]/60 opacity-0 transition group-hover:opacity-100">Open →</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <div className="min-w-0 space-y-3.5 sm:space-y-6">
        <Fold title="Live projects" count={liveProjects.length}>
          {liveProjects.length === 0 ? (
            <p className="text-sm text-[#272B2B]/60">No active projects.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {(allProjects ? liveProjects : liveProjects.slice(0, 3)).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#174B50]/15 bg-[#174B50]/[0.04] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#174B50]">{p.name}</p>
                      <p className="text-xs text-[#272B2B]/55">{p.due_date ? `Due ${fmtDate(p.due_date)}` : "No due date set"}</p>
                    </div>
                    <StatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
              {liveProjects.length > 3 && (
                <button type="button" onClick={() => setAllProjects(!allProjects)} className="mt-2.5 text-xs font-semibold text-[#174B50]/70 hover:text-[#174B50]">
                  {allProjects ? "Show fewer" : `Show all ${liveProjects.length}`}
                </button>
              )}
            </>
          )}
        </Fold>
        <Fold title="Latest activity" count={activity.length} collapseOnPhone>
          {activity.length === 0 ? (
            <p className="text-sm text-[#272B2B]/60">No activity yet.</p>
          ) : (
            <ul>
              {activity.slice(0, 6).map((a) => (
                <li key={a.id} className={rowCls}>
                  <span className="min-w-0 flex-1 truncate text-[#272B2B]/80">
                    <span className="capitalize text-[#272B2B]/50">{a.actor}:</span> {a.message}
                  </span>
                  <span className="shrink-0 text-xs text-[#272B2B]/45">{fmtDate(a.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Fold>
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ClientProjects({ client }: { client: any }) {
  const projects = useRows("projects", { eq: ["client_id", client.id] }).data ?? [];
  const milestones = useRows("milestones").data ?? [];
  const cards = useRows("board_cards", { eq: ["client_id", client.id] }).data ?? [];
  const saveMs = useSave("milestones");
  const saveProject = useSave("projects", "Project updated");
  const removeProject = useRemove("projects", "Project deleted");
  const navigate = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const openCards = cards.filter((c: any) => c.status !== "done");

  // Copy a project and its milestones so a repeat job takes seconds.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function duplicateProject(p: any, ms: any[]) {
    try {
      const row = await saveProject.mutateAsync({
        client_id: client.id,
        name: `${p.name} (copy)`,
        status: "active",
        start_date: new Date().toISOString().slice(0, 10),
        due_date: p.due_date ?? null,
        budget: p.budget ?? null,
      });
      if (ms.length && row?.id) {
        await db.from("milestones").insert(ms.map((m, i) => ({ project_id: row.id, title: m.title, due_date: m.due_date ?? null, position: i })));
      }
      toast.success("Project duplicated");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#F5F1E8]/65">{projects.length} project{projects.length === 1 ? "" : "s"} · {cards.length} task cards</p>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap">
          <Button size="sm" className="h-10 justify-center sm:h-8" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add project</Button>
          <Button size="sm" variant="outline" className="h-10 justify-center sm:h-8" onClick={() => navigate({ to: "/projects" })}>
            <FolderKanban className="h-4 w-4" /> Open projects
          </Button>
        </div>
      </div>
      <NewProjectDialog client={client} open={addOpen} onOpenChange={setAddOpen} />
      {projects.length === 0 ? (
        <Empty>No projects yet · create one from the Projects page.</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((p: Any) => {
            const ms = milestones.filter((m: Any) => m.project_id === p.id);
            const done = ms.filter((m: Any) => m.done).length;
            const pct = ms.length ? Math.round((done / ms.length) * 100) : 0;
            const quote = Number(p.quote_amount ?? p.budget ?? 0);
            const hourly = Number(p.hourly_rate ?? 0);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => navigate({ to: "/projects/$id", params: { id: p.id } })}
                className="n3-light group flex flex-col rounded-xl border border-[#174B50]/15 bg-[#F5F1E8] p-3.5 text-left text-[#272B2B] shadow-[0_14px_30px_-26px_rgba(0,0,0,0.8)] transition duration-200 hover:-translate-y-0.5 hover:border-[#174B50]/35 hover:shadow-[0_18px_34px_-24px_rgba(0,0,0,0.65)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 truncate font-heading text-sm font-semibold text-[#174B50]">{p.name}</span>
                  <StatusBadge status={p.status} />
                </div>
                <span className="mt-1 text-[11px] text-[#272B2B]/60">Due {fmtDate(p.due_date)}</span>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className={`font-heading text-base font-bold tabular-nums ${quote || hourly ? "text-[#272B2B]" : "text-[#272B2B]/40"}`}>{quote ? money(quote) : hourly ? `£${hourly}/hr` : "No quote yet"}</span>
                  {ms.length > 0 && <span className="text-[11px] font-semibold text-[#272B2B]/55">{done}/{ms.length} · {pct}%</span>}
                </div>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#174B50]/10">
                  <div className="h-full rounded-full bg-[#174B50]/70" style={{ width: `${pct}%` }} />
                </div>
                <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#174B50] group-hover:underline">Open project <ArrowRight className="h-3 w-3" /></span>
              </button>
            );
          })}
        </div>
      )}
      <section className={panelCls}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-base font-semibold text-[#174B50]">Open tasks</h2>
          <span className={hintCls}>{openCards.length} to do</span>
        </div>
        {openCards.length === 0 ? (
          <p className="text-sm text-[#272B2B]/60">Nothing open on the board.</p>
        ) : (
          <ul>
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {openCards.slice(0, 10).map((c: any) => (
              <li key={c.id} className={rowCls}>
                <span className="min-w-0 flex-1 truncate text-[#272B2B]/85">
                  {c.important && <span className="mr-1.5 text-[#A8413A]">●</span>}
                  {c.title}
                </span>
                <span className="shrink-0 text-xs text-[#272B2B]/45">{c.due_date ? fmtDate(c.due_date) : c.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ClientInvoices({ client }: { client: any }) {
  const all = useRows("invoices", { order: "issue_date" }).data ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = all.filter((r: any) => r.client_id === client.id);
  const save = useSave("invoices", "Saved");
  const create = useQuickDoc(client);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const live = rows.filter((r: any) => !isQuoteStatus(effectiveStatus(r)));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const billed = live.reduce((s: number, i: any) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paid = live.filter((i: any) => effectiveStatus(i) === "paid").reduce((s: number, i: any) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const outstanding = billed - paid;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid w-full grid-cols-3 gap-2 sm:w-auto">
          <span className="rounded-xl border border-[#174B50]/15 bg-[#DEE9E9] px-3 py-2">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#174B50]/60">Billed</span>
            <span className="block truncate text-sm font-semibold tabular-nums text-[#272B2B]">{money(billed)}</span>
          </span>
          <span className="rounded-xl border border-[#174B50]/15 bg-[#DEE9E9] px-3 py-2">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#174B50]/60">Paid</span>
            <span className="block truncate text-sm font-semibold tabular-nums text-[#272B2B]">{money(paid)}</span>
          </span>
          <span className="rounded-xl border border-[#174B50]/15 bg-[#F5F1E8] px-3 py-2">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#174B50]/60">Outstanding</span>
            <span className="block truncate text-sm font-semibold tabular-nums text-[#272B2B]">{money(outstanding)}</span>
          </span>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap">
          <Button size="sm" variant="outline" className="h-10 justify-center sm:h-8" onClick={() => create("quote")}><FileText className="h-4 w-4" /> New quote</Button>
          <Button size="sm" className="h-10 justify-center sm:h-8" onClick={() => create("invoice")}><Plus className="h-4 w-4" /> New invoice</Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <Empty>No invoices or quotes for this client yet · use the buttons above to start one.</Empty>
      ) : (
        <div className="n3-light overflow-x-auto rounded-2xl border border-[#174B50]/15 bg-[#DEE9E9]">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[#174B50]/60">
              <tr><th className="p-2 sm:p-3">Number</th><th className="hidden p-2 sm:table-cell sm:p-3">Issued</th><th className="p-2 sm:p-3">Due</th><th className="p-2 text-right sm:p-3">Total</th><th className="p-2 sm:p-3">Status</th><th className="p-2 sm:p-3"></th></tr>
            </thead>
            <tbody>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {rows.map((i: any) => (
                <tr key={i.id} className="border-t border-[#174B50]/10">
                  <td className="p-2 whitespace-nowrap sm:p-3">
                    <Link to="/invoices/$id" params={{ id: i.id }} className="font-medium text-[#174B50] underline-offset-4 hover:underline">{i.number}</Link>
                  </td>
                  <td className="hidden p-2 text-[#272B2B]/70 sm:table-cell sm:p-3">{fmtDate(i.issue_date)}</td>
                  <td className="p-2 whitespace-nowrap text-[#272B2B]/70 sm:p-3">{fmtDate(i.due_date)}</td>
                  <td className="p-2 text-right tabular-nums font-semibold text-[#272B2B] sm:p-3">{money(invoiceTotals(i.items, i.tax_rate).total)}</td>
                  <td className="p-2 sm:p-3"><StatusBadge status={effectiveStatus(i)} /></td>
                  <td className="p-2 text-right sm:p-3">
                    {effectiveStatus(i) !== "paid" && effectiveStatus(i) !== "draft" && (
                      <Button size="sm" variant="ghost" className="h-9 whitespace-nowrap px-2 text-[11px] text-[#174B50] hover:bg-[#174B50]/10 hover:text-[#174B50] sm:h-8" onClick={() => save.mutate({ id: i.id, status: "paid", paid_at: new Date().toISOString().slice(0, 10) })}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark paid
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
// Standard templates Nat already keeps · one click makes a draft for this client, ready to send for signature.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function NewDocDialog({ client, open, onOpenChange }: { client: any; open: boolean; onOpenChange: (o: boolean) => void }) {
  const all = useRows("templates", { order: "name", asc: true }).data ?? [];
  const save = useSave("proposals", "Draft created");
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const templates = all.filter((t: any) => ["proposal", "contract", "reference"].includes(t.kind));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function create(t: any) {
    setBusy(true);
    try {
      const row = await save.mutateAsync({
        client_id: client.id,
        kind: t.kind,
        title: `${t.name} · ${client.name}`,
        body: String(t.body ?? "").replaceAll("{client}", client.name ?? ""),
        items: Array.isArray(t.items) ? t.items : [],
        status: "draft",
      });
      onOpenChange(false);
      navigate({ to: "/documents/$id", params: { id: row.id } });
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  }

  const groups = [
    ["contract", "Contracts to sign"],
    ["proposal", "Proposals"],
    ["reference", "Handy documents"],
  ] as const;

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={`New document for ${client.name}`}>
      <p className="text-sm text-[#F5F1E8]/70">
        Pick a template · it becomes a draft you can tweak, then send. The client can read it, download a PDF and sign it in their portal.
      </p>
      <div className="mt-4 space-y-4">
        {groups.map(([kind, label]) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const list = templates.filter((t: any) => t.kind === kind);
          if (!list.length) return null;
          return (
            <div key={kind}>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B7C2C4]">{label}</p>
              <ul className="space-y-2">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {list.map((t: any) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => create(t)}
                      className="flex w-full items-start gap-3 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2.5 text-left transition hover:border-white/25 hover:bg-white/[0.09] disabled:opacity-50"
                    >
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#B7C2C4]" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-[#F5F1E8]">{t.name}</span>
                        {t.description && <span className="block truncate text-xs text-[#F5F1E8]/55">{t.description}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </FormDialog>
  );
}

function ClientDocuments({ client }: { client: any }) {
  const rows = useRows("proposals", { eq: ["client_id", client.id] }).data ?? [];
  const save = useSave("proposals", "Saved");
  const navigate = useNavigate();
  const [docOpen, setDocOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#272B2B]/60">{rows.length} document{rows.length === 1 ? "" : "s"} for this client</p>
        <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex sm:flex-wrap">
          <Button size="sm" className="h-10 justify-center sm:h-8" onClick={() => setDocOpen(true)}>
            <Plus className="h-4 w-4" /> New from template
          </Button>
          <Button size="sm" variant="outline" className="h-10 justify-center sm:h-8" onClick={() => navigate({ to: "/proposals" })}>
            <FileText className="h-4 w-4" /> All documents
          </Button>
        </div>
      </div>
      <NewDocDialog client={client} open={docOpen} onOpenChange={setDocOpen} />
      {rows.length === 0 ? (
        <Empty>Nothing sent yet · proposals and contracts appear here once created.</Empty>
      ) : (
        <div className="n3-light overflow-x-auto rounded-2xl border border-[#174B50]/15 bg-[#DEE9E9]">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[#174B50]/60">
              <tr><th className="p-2 sm:p-3">Document</th><th className="hidden p-2 sm:table-cell sm:p-3">Type</th><th className="p-2 text-right sm:p-3">Value</th><th className="p-2 sm:p-3">Status</th><th className="hidden p-2 sm:table-cell sm:p-3">Sent</th><th className="p-2 sm:p-3"></th></tr>
            </thead>
            <tbody>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {rows.map((r: any) => (
                <tr key={r.id} className="border-t border-[#174B50]/10">
                  <td className="p-2 sm:p-3">
                    <Link to="/documents/$id" params={{ id: r.id }} className="font-medium text-[#174B50] underline-offset-4 hover:underline">{r.title}</Link>
                    {r.status === "accepted" && <p className="text-xs text-[#272B2B]/55">Signed by {r.accepted_name} · {fmtDate(r.accepted_at)}</p>}
                  </td>
                  <td className="hidden p-2 capitalize text-[#272B2B]/70 sm:table-cell sm:p-3">{r.kind}</td>
                  <td className="p-2 text-right font-semibold tabular-nums text-[#272B2B] sm:p-3">{money(invoiceTotals(r.items).total)}</td>
                  <td className="p-2 sm:p-3"><StatusBadge status={r.status} /></td>
                  <td className="hidden p-2 text-[#272B2B]/70 sm:table-cell sm:p-3">{fmtDate(r.created_at)}</td>
                  <td className="p-2 text-right sm:p-3">
                    {r.status === "draft" && (
                      <Button size="sm" variant="ghost" className="h-9 whitespace-nowrap px-2 text-[11px] text-[#174B50] hover:bg-[#174B50]/10 hover:text-[#174B50] sm:h-8" onClick={() => save.mutate({ id: r.id, status: "sent" })}>
                        <Send className="h-3.5 w-3.5" /> Send
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const NOTIFY_EVENTS = [
  { key: "project", label: "A new project is added" },
  { key: "quote", label: "A quote or invoice is ready" },
  { key: "file", label: "A new proof or file is shared" },
  { key: "onboarding", label: "An onboarding step is completed" },
];

// Opt-in email updates for a client · stored in clients.portal_prefs.notify, so no schema change.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function NotifyPanel({ client }: { client: any }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prefs: any = client.portal_prefs ?? {};
  const stored = prefs.notify ?? {};
  const save = useSave("clients", "Email settings saved");
  const [enabled, setEnabled] = useState<boolean>(!!stored.email);
  const [events, setEvents] = useState<string[]>(Array.isArray(stored.events) && stored.events.length ? stored.events : NOTIFY_EVENTS.map((e) => e.key));
  const [email, setEmail] = useState<string>(client.email ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setEnabled(!!stored.email);
    setEvents(Array.isArray(stored.events) && stored.events.length ? stored.events : NOTIFY_EVENTS.map((e) => e.key));
    setEmail(client.email ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id, client.email]);

  function persist(nextEnabled: boolean, nextEvents: string[]) {
    save.mutate({ id: client.id, portal_prefs: { ...prefs, notify: { email: nextEnabled, events: nextEvents } } });
  }

  function toggleEvent(key: string) {
    const next = events.includes(key) ? events.filter((k) => k !== key) : [...events, key];
    setEvents(next);
    persist(enabled, next);
  }

  async function sendTest() {
    setBusy(true);
    try {
      const res = await sendClientUpdateEmail({
        data: {
          clientId: client.id,
          subject: "A quick update from Nine3 Designs",
          heading: "Test email",
          message: "This is a test · nothing else has changed. If you can read this, client update emails are working.",
        },
      });
      if (res?.ok) toast.success(`Test email sent to ${res.email}`);
      else toast.error("Email sending is not switched on yet · add the email service key and it will go out.");
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  }

  const hasEmail = !!String(email).trim();

  return (
    <section className={`${formPanelCls} lg:col-span-2`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold text-[#174B50]">Email updates</h2>
          <p className="mt-1 text-sm text-[#272B2B]/65">
            {hasEmail ? `Send ${client.name} a short email when their project changes.` : "Add an email address to this client to switch updates on."}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${enabled && hasEmail ? "bg-[#174B50] text-[#F5F1E8]" : "bg-[#DEE9E9] text-[#174B50]"}`}>
          {enabled && hasEmail ? "On" : "Off"}
        </span>
      </div>

      {!hasEmail && (
        <div className="flex flex-col gap-2 rounded-xl border border-[#8A6B20]/30 bg-[#8A6B20]/10 p-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label>Email address</Label>
            <Input className={`h-10 ${lightInput}`} type="email" placeholder="client@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button className="h-10 justify-center" onClick={() => { if (!email.trim()) return; save.mutate({ id: client.id, email: email.trim() }); }}>Save email</Button>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#174B50]/15 bg-white/60 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#272B2B]">Email me when things change</p>
          <p className="truncate text-xs text-[#272B2B]/55">{hasEmail ? email : "No email on this profile yet"}</p>
        </div>
        <Switch
          checked={enabled && hasEmail}
          disabled={!hasEmail}
          onCheckedChange={(c) => { setEnabled(c); persist(c, events); }}
        />
      </div>

      <div className={enabled && hasEmail ? "" : "pointer-events-none opacity-45"}>
        <p className={`mb-2 ${hintCls}`}>What to send</p>
        <ul className="space-y-2">
          {NOTIFY_EVENTS.map((e) => (
            <li key={e.key} className="flex items-center gap-3 rounded-xl border border-[#174B50]/15 bg-white/55 px-3 py-2">
              <Tick label={e.label} checked={events.includes(e.key)} onChange={() => toggleEvent(e.key)} />
              <span className="text-sm text-[#272B2B]">{e.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" className={`h-9 ${lightBtn}`} disabled={busy || !hasEmail} onClick={sendTest}>
          <Mail className="h-4 w-4" /> {busy ? "Sending…" : "Send test email"}
        </Button>
        <p className="text-xs text-[#272B2B]/50">Sent from hello@nine3designs.co.uk with a link to their portal.</p>
      </div>
    </section>
  );
}

function PortalSettings({ client }: { client: any }) {
  const save = useSave("clients", "Saved");
  const [v, setV] = useState(client);
  useEffect(() => setV(client), [client]);
  const link = v.access_method === "link" ? portalLinkFor(v) : `${typeof window !== "undefined" ? window.location.origin : ""}/portal`;
  const set = (k: string, val: unknown) => setV({ ...v, [k]: val });
  const [slugDraft, setSlugDraft] = useState<string>(client.portal_slug ?? "");
  useEffect(() => setSlugDraft(client.portal_slug ?? ""), [client.id, client.portal_slug]);

  // Readable portal link: /portal/redefine-hq-katie instead of a random token.
  async function saveSlug() {
    const next = slugifyPortal(slugDraft);
    if (next.length < 3) {
      toast.error("Use at least 3 letters or numbers");
      return;
    }
    setSlugDraft(next);
    try {
      // saving a readable link implies link access, so flip the access method in the same write
      await save.mutateAsync({ id: v.id, portal_slug: next, access_method: "link" });
      setV({ ...v, portal_slug: next, access_method: "link" });
    } catch {
      toast.error("That link is already used by another client");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={formPanelCls}>
        <h2 className="font-heading text-base font-semibold text-[#174B50]">Details</h2>
        {([["name", "Name"], ["company", "Company / club"], ["email", "Email"], ["phone", "Phone"]] as const).map(([k, l]) => (
          <div key={k} className="space-y-1.5"><Label>{l}</Label><Input value={v[k] ?? ""} onChange={(e) => set(k, e.target.value)} /></div>
        ))}
        <div className="space-y-1.5"><Label>Status</Label>
          <select className={sel + " w-full"} value={v.status} onChange={(e) => set("status", e.target.value)}>
            <option value="active">Active</option><option value="on_hold">On hold</option><option value="archived">Archived</option>
          </select>
        </div>
        <div className="space-y-1.5"><Label>Notes</Label><Textarea value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></div>
      </section>
      <section className={formPanelCls}>
        <h2 className="font-heading text-base font-semibold text-[#174B50]">Client portal</h2>
        <div className="flex items-center justify-between"><Label>Portal enabled</Label><Switch checked={v.portal_enabled} onCheckedChange={(c) => set("portal_enabled", c)} /></div>
        <div className="space-y-1.5"><Label>Layout</Label>
          <select className={sel + " w-full"} value={v.portal_type} onChange={(e) => set("portal_type", e.target.value)}>
            <option value="standard">Nine3 client portal · projects, quotes, invoices, files</option>
            <option value="pm">Bespoke PM portal · Advanced Assessment style (tasks &amp; time)</option>
            <option value="sports">Weekly sports graphics · SPS Ladies</option>
            {!["standard", "pm", "sports"].includes(v.portal_type) && <option value={v.portal_type}>{v.portal_type} (legacy)</option>}
          </select>
          <p className="text-[11px] leading-snug text-muted-foreground">Standard is your normal client portal. The PM and sports layouts are bespoke builds with fixed branding for those clients.</p>
        </div>
        <div className="space-y-1.5"><Label>Access method</Label>
          <select
            className={sel + " w-full"}
            value={v.access_method}
            onChange={(e) => {
              const val = e.target.value;
              // persist straight away so the choice can't snap back to email sign-in
              setV({ ...v, access_method: val });
              save.mutate({ id: v.id, access_method: val, portal_email: v.portal_email });
            }}
          >
            <option value="link">Secure unique link</option><option value="email">Email sign-in</option>
          </select>
        </div>
        {v.access_method === "email" && (
          <div className="space-y-1.5"><Label>Sign-in email</Label><Input type="email" value={v.portal_email ?? ""} onChange={(e) => set("portal_email", e.target.value)} />
            <p className="text-xs text-muted-foreground">Client enters this email at the portal and receives a sign-in link.</p></div>
        )}
        <div className="space-y-1.5">
          <Label>Portal link</Label>
          <div className="flex gap-2">
            <Input readOnly value={link} className="text-xs" />
            <Button variant="outline" size="icon" onClick={() => { navigator.clipboard.writeText(link); toast.success("Link copied"); }}><Copy className="h-4 w-4" /></Button>
            {v.access_method === "link" && <Button variant="outline" size="icon" asChild><a href={link} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>}
          </div>
          {v.access_method === "link" && (
            <div className="mt-2 space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <Label htmlFor="portal-slug">Readable link</Label>
              <div className="flex items-center gap-1.5">
                <span className="shrink-0 text-[11px] text-muted-foreground">/portal/</span>
                <Input
                  id="portal-slug"
                  value={slugDraft}
                  onChange={(e) => setSlugDraft(e.target.value)}
                  placeholder="redefine-hq-katie"
                  className="h-9 text-xs"
                />
                <Button size="sm" className="h-9" disabled={save.isPending} onClick={saveSlug}><Check className="h-4 w-4" /> Save</Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Lowercase letters, numbers and dashes · e.g. redefine-hq-katie. Anyone with the link can open the portal, so keep it memorable but not too guessable.
              </p>
              {v.portal_slug && (
                <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground" onClick={() => { save.mutate({ id: v.id, portal_slug: null }); setSlugDraft(""); }}>
                  <RefreshCw className="h-3.5 w-3.5" /> Use random link instead
                </Button>
              )}
            </div>
          )}
          {v.access_method === "link" && (
            <Button variant="ghost" size="sm" onClick={() => { if (confirm("Regenerate link? The old link will stop working.")) save.mutate({ id: v.id, portal_token: randomToken() }); }}>
              <RefreshCw className="h-4 w-4" /> Regenerate link
            </Button>
          )}
        </div>
      </section>
      <NotifyPanel client={client} />
      <div className="lg:col-span-2">
        <Button className="w-full sm:w-auto" onClick={() => {
          const { id, name, company, email, phone, status, notes, portal_enabled, portal_type, access_method, portal_email } = v;
          save.mutate({ id, name, company, email, phone, status, notes, portal_enabled, portal_type, access_method, portal_email });
        }}>Save changes</Button>
      </div>
    </div>
  );
}

// Big tappable tick box · used for checklist items and project milestones so the pattern is consistent.
function Tick({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition ${
        checked
          ? "border-[#174B50] bg-[#174B50] text-[#F5F1E8]"
          : "border-[#174B50]/35 bg-white text-transparent hover:border-[#174B50]/70 hover:bg-white"
      }`}
    >
      <Check className="h-4 w-4" strokeWidth={3} />
    </button>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Onboarding({ client }: { client: any }) {
  const items = useRows("onboarding_items", { eq: ["client_id", client.id], order: "position", asc: true }).data ?? [];
  const templates = useRows("templates", { eq: ["kind", "onboarding"] }).data ?? [];
  const save = useSave("onboarding_items");
  const remove = useRemove("onboarding_items");
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [templateId, setTemplateId] = useState("");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pending = items.filter((i: any) => !i.done);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finished = items.filter((i: any) => i.done);
  const doneCount = finished.length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  async function applyTemplate(tid: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t = templates.find((x: any) => x.id === tid);
    if (!t) return;
    const rows = (t.items as string[]).map((title, i) => ({ client_id: client.id, title, position: items.length + i }));
    const { error } = await db.from("onboarding_items").insert(rows);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries();
    setTemplateId("");
    toast.success(`Added "${t.name}" · ${rows.length} steps`);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function row(i: any) {
    return (
      <li key={i.id} className="group flex items-start gap-3 rounded-xl border border-[#174B50]/15 bg-white/55 px-3 py-2.5 transition hover:bg-white/80">
        <Tick
          label={i.title}
          checked={!!i.done}
          onChange={(v) => save.mutate({ id: i.id, done: v, done_at: v ? new Date().toISOString() : null })}
        />
        <div className="min-w-0 flex-1">
          <p className={`text-sm leading-6 ${i.done ? "text-[#272B2B]/45 line-through" : "text-[#272B2B]"}`}>{i.title}</p>
          {i.description && <p className="text-xs text-[#272B2B]/55">{i.description}</p>}
        </div>
        <button
          type="button"
          aria-label={`Remove ${i.title}`}
          onClick={() => remove.mutate(i.id)}
          className="mt-0.5 rounded-md p-1.5 text-[#272B2B]/35 opacity-100 transition hover:bg-[#A8413A]/10 hover:text-[#A8413A] sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </li>
    );
  }

  return (
    <div className="space-y-4">
      <section className={panelCls}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold text-[#174B50]">Onboarding checklist</h2>
            <p className="mt-1 text-sm text-[#272B2B]/65">
              {items.length === 0
                ? "Nothing here yet · add the steps you need from this client."
                : doneCount === items.length
                  ? "All done · this client is fully set up."
                  : `${pending.length} step${pending.length === 1 ? "" : "s"} still to go · next up: ${pending[0]?.title}`}
            </p>
          </div>
          <span className="rounded-full bg-[#DEE9E9] px-3 py-1 text-xs font-semibold tabular-nums text-[#174B50]">{doneCount}/{items.length || 0} done</span>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#174B50]/10">
          <div className="h-full rounded-full bg-[#174B50] transition-all" style={{ width: `${pct}%` }} />
        </div>

        <div className="mt-5 space-y-2">
          {pending.length > 0 && <ul className="space-y-2">{pending.map(row)}</ul>}
          {finished.length > 0 && (
            <>
              <p className={`mt-4 ${hintCls}`}>Done · {finished.length}</p>
              <ul className="space-y-2">{finished.map(row)}</ul>
            </>
          )}
          {items.length === 0 && (
            <p className="rounded-xl border border-dashed border-[#174B50]/25 p-6 text-center text-sm text-[#272B2B]/60">
              Start from one of your onboarding templates, or type a step below.
            </p>
          )}
        </div>

        <div className="mt-5 grid gap-2 sm:flex sm:items-center">
          <Input
            className={`h-10 ${lightInput}`}
            placeholder="Add a step · e.g. Receive logo files"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !title.trim()) return;
              e.preventDefault();
              save.mutate({ client_id: client.id, title: title.trim(), position: items.length });
              setTitle("");
            }}
          />
          <div className="flex gap-2">
            <Button
              className="h-10 flex-1 justify-center sm:h-9 sm:flex-none"
              onClick={() => {
                if (!title.trim()) return;
                save.mutate({ client_id: client.id, title: title.trim(), position: items.length });
                setTitle("");
              }}
            >
              <Plus className="h-4 w-4" /> Add step
            </Button>
            {templates.length > 0 && (
              <select className={`h-10 rounded-md border px-2 text-sm sm:h-9 ${lightInput}`} value={templateId} onChange={(e) => { setTemplateId(e.target.value); applyTemplate(e.target.value); }}>
                <option value="">Use a template…</option>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {templates.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

const kinds = [
  { value: "proof", label: "Design proof (needs approval)" },
  { value: "deliverable", label: "Final deliverable" },
  { value: "template", label: "Weekly template" },
  { value: "completed", label: "Completed work (archive)" },
];

function Files({ clientId }: { clientId: string }) {
  const files = useRows("deliverables", { eq: ["client_id", clientId] }).data ?? [];
  const save = useSave("deliverables");
  const remove = useRemove("deliverables");
  const [kind, setKind] = useState("proof");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) { toast.error("Choose a file"); return; }
    setBusy(true);
    try {
      const path = await uploadFile(clientId, file);
      await save.mutateAsync({ client_id: clientId, kind, title: title || file.name, file_path: path, file_name: file.name, status: kind === "proof" ? "pending" : "shared", week_of: new Date().toISOString().slice(0, 10) });
      await logActivity(clientId, `Studio shared ${kind}: ${title || file.name}`);
      setTitle(""); setFile(null);
      toast.success("Shared with client");
    } catch (err) { toast.error((err as Error).message); }
    setBusy(false);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className={`grid gap-3 ${panelCls} ${panelTint} md:grid-cols-[1fr_1fr_1fr_auto] md:items-end`}>
        <div className="space-y-1.5"><Label>Type</Label><select className={sel + " w-full"} value={kind} onChange={(e) => setKind(e.target.value)}>{kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></div>
        <div className="space-y-1.5"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Logo concepts v2" /></div>
        <div className="space-y-1.5"><Label>File</Label><Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        <Button type="submit" disabled={busy}><Upload className="h-4 w-4" /> Share</Button>
      </form>
      {files.length === 0 ? <Empty>Nothing shared yet.</Empty> : (
        <div className={`overflow-x-auto ${panelCls} p-0 ${panelTint}`}>
          <table className="w-full text-sm">
            <thead className="bg-cream text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Title</th><th className="p-3">Type</th><th className="p-3">From</th><th className="p-3">Status</th><th className="p-3">Feedback</th><th className="p-3"></th></tr></thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.id} className="border-t align-top">
                  <td className="p-3"><button className="font-medium hover:text-primary-soft" onClick={() => f.file_path && openFile(f.file_path)}>{f.title}</button><p className="text-xs text-muted-foreground">{fmtDate(f.created_at)}</p></td>
                  <td className="p-3 capitalize">{f.kind}</td>
                  <td className="p-3 capitalize">{f.uploaded_by}</td>
                  <td className="p-3"><StatusBadge status={f.status} /></td>
                  <td className="max-w-xs whitespace-pre-wrap p-3 text-xs">{f.feedback}</td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {f.kind === "proof" && f.file_path && <VersionButton f={f} clientId={clientId} />}
                      {(f.history ?? []).length > 0 && <span className="text-xs text-muted-foreground">+{(f.history ?? []).length} old</span>}
                      <button className="text-muted-foreground hover:text-destructive" onClick={() => confirm("Delete?") && remove.mutate(f.id)}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type Kit = { primary?: string; secondary?: string; accent?: string; notes?: string };
const DEFAULT_GRAPHICS = FX_SLOTS;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Sports({ client }: { client: any }) {
  const qc = useQueryClient();
  const save = useSave("clients", "Saved");
  const fixtures = useRows("sports_fixtures", { eq: ["client_id", client.id], order: "match_date", asc: true }).data ?? [];
  const saveFx = useSave("sports_fixtures");
  const removeFx = useRemove("sports_fixtures");
  const [home, setHome] = useState<Kit>(client.home_kit ?? {});
  const [away, setAway] = useState<Kit>(client.away_kit ?? {});
  const [fee, setFee] = useState(client.monthly_fee ?? "");
  const [fx, setFx] = useState({ match_date: "", opponent: "", venue: "home", competition: "" });

  async function uploadGraphic(f: any, i: number, file: File) {
    try {
      const graphics = normalizeGraphics(f.graphics);
      const slot = String(graphics[i]?.name ?? "");
      if (!slot) return;
      // Server-issued upload link plus a server-side write, so the slot can never end up
      // ticked with no file behind it.
      const up = await retryOnce(() => studioUploadUrl({ data: { clientId: client.id, fileName: file.name } }));
      const { error } = await supabase.storage.from("files").uploadToSignedUrl(up.path, up.uploadToken, file);
      if (error) throw new Error(error.message || "The file did not upload.");
      await retryOnce(() => studioSetGraphic({ data: { fixtureId: f.id, slot, path: up.path, fileName: file.name, done: true } }));
      qc.invalidateQueries();
      toast.success(`${slot} uploaded · live on the portal`);
    } catch (e) { toast.error((e as Error).message); }
  }

  const kitEditor = (label: string, k: Kit, set: (k: Kit) => void) => (
    <div className="n3-light space-y-3 rounded-md border bg-cream p-4">
      <p className="eyebrow">{label}</p>
      <div className="grid grid-cols-3 gap-2">
        {(["primary", "secondary", "accent"] as const).map((c) => (
          <label key={c} className="space-y-1 text-xs capitalize">{c}
            <input type="color" className="block h-10 w-full cursor-pointer rounded border" value={k[c] ?? "#404a3b"} onChange={(e) => set({ ...k, [c]: e.target.value })} />
          </label>
        ))}
      </div>
      <Input placeholder="Notes (e.g. white shorts, gold trim)" value={k.notes ?? ""} onChange={(e) => set({ ...k, notes: e.target.value })} />
    </div>
  );

  return (
    <div className="space-y-6">
      <section className="rounded-md border bg-card p-5">
        <h2 className="mb-4 font-semibold text-primary-deep">Team colours</h2>
        <div className="grid gap-4 md:grid-cols-2">{kitEditor("Home kit", home, setHome)}{kitEditor("Away kit", away, setAway)}</div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5"><Label>Monthly fee (£)</Label><Input type="number" step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} className="w-40" /></div>
          <Button onClick={() => save.mutate({ id: client.id, home_kit: home, away_kit: away, monthly_fee: fee === "" ? null : Number(fee) })}>Save sports settings</Button>
        </div>
      </section>
      <section className="rounded-md border bg-card p-5">
        <h2 className="mb-4 font-semibold text-primary-deep">Matchday graphics to-do</h2>
        <form className="mb-4 grid gap-2 md:grid-cols-[auto_1fr_auto_1fr_auto]" onSubmit={(e) => {
          e.preventDefault();
          if (!fx.match_date || !fx.opponent) { toast.error("Date and opponent required"); return; }
          saveFx.mutate({ ...fx, client_id: client.id, graphics: DEFAULT_GRAPHICS.map((name) => ({ name, done: false })) });
          setFx({ match_date: "", opponent: "", venue: "home", competition: "" });
        }}>
          <Input type="date" value={fx.match_date} onChange={(e) => setFx({ ...fx, match_date: e.target.value })} />
          <Input placeholder="Opponent" value={fx.opponent} onChange={(e) => setFx({ ...fx, opponent: e.target.value })} />
          <select className={sel} value={fx.venue} onChange={(e) => setFx({ ...fx, venue: e.target.value })}><option value="home">Home</option><option value="away">Away</option></select>
          <Input placeholder="Competition" value={fx.competition} onChange={(e) => setFx({ ...fx, competition: e.target.value })} />
          <Button type="submit">Add fixture</Button>
        </form>
        {fixtures.length === 0 ? <Empty>No fixtures yet.</Empty> : (
          <ul className="space-y-3">
            {fixtures.map((f) => (
              <li key={f.id} className="rounded-md border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{fmtDate(f.match_date)} · vs {f.opponent} <span className="text-xs uppercase text-muted-foreground">({f.venue}{f.competition ? ` · ${f.competition}` : ""})</span></p>
                  <button className="text-muted-foreground hover:text-destructive" onClick={() => removeFx.mutate(f.id)}><Trash2 className="h-4 w-4" /></button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {normalizeGraphics(f.graphics).map((g, i) => (
                    <span key={i} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm ${g.done ? "border-success/40 bg-success/10" : "border-border bg-muted/40"}`}>
                      <input type="checkbox" className="accent-primary" checked={g.done} onChange={(e) => {
                        const graphics = normalizeGraphics(f.graphics); graphics[i] = { ...g, done: e.target.checked };
                        saveFx.mutate({ id: f.id, graphics });
                      }} />
                      {g.name}
                      <label className="cursor-pointer rounded-full p-0.5 text-muted-foreground transition-colors hover:text-primary" title="Upload the finished graphic">
                        <Upload className="h-3.5 w-3.5" />
                        <input type="file" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadGraphic(f, i, file); e.target.value = ""; }} />
                      </label>
                      {g.path && (
                        <button className="rounded-full p-0.5 text-muted-foreground transition-colors hover:text-destructive" title="Remove this file from the slot"
                          onClick={() => { const graphics = normalizeGraphics(f.graphics); graphics[i] = { name: g.name, done: false }; saveFx.mutate({ id: f.id, graphics }); }}>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {g.path && (
                        <button className="rounded-full p-0.5 text-muted-foreground transition-colors hover:text-primary" title="Preview file"
                          onClick={async () => { try { const u = g.path!.startsWith("http") ? g.path! : await openFile(g.path!); if (u) window.open(u, "_blank"); } catch (err) { toast.error((err as Error).message); } }}>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Activity({ clientId }: { clientId: string }) {
  const rows = useRows("activity_log", { eq: ["client_id", clientId] }).data ?? [];
  return rows.length === 0 ? <Empty>No activity yet.</Empty> : (
    <ul className={`divide-y divide-[#174B50]/10 ${panelCls} p-0 text-[#272B2B] ${panelTint}`}>
      {rows.map((a) => <li key={a.id} className="flex justify-between gap-4 p-3 text-sm"><span><span className="capitalize text-[#272B2B]/55">{a.actor}:</span> {a.message}</span><span className="shrink-0 text-xs text-[#272B2B]/50">{fmtDate(a.created_at)}</span></li>)}
    </ul>
  );
}
