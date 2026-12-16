import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Check, ClipboardList, FileText, Flag, Pencil, Plus, Receipt, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Empty, FormDialog, QuickForm, StatusBadge } from "@/components/common";
import { useRemove, useRows, useSave } from "@/lib/db";
import { fmtDate, invoiceTotals, money, nextDocNumber } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/projects/$id")({
  head: () => ({ meta: [{ title: "Project · Nine3 Studio" }] }),
  component: ProjectPage,
});

const glass = "rounded-2xl border border-white/10 bg-white/[0.05] p-5";
const cardTitle = "flex flex-wrap items-center justify-between gap-3 text-sm font-semibold text-[#F5F1E8]";
const label = "text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B7C2C4]";
const muted = "text-xs text-[#F5F1E8]/60";
const rowLine = "flex items-center justify-between gap-3 border-b border-white/[0.07] py-2 text-sm last:border-0";
const AMBER = "#E8B25C";
const MIST = "#B7C2C4";

const statusOptions = ["active", "on_hold", "completed"].map((s) => ({ value: s, label: s.replace("_", " ") }));
const quoteOptions = ["draft", "sent", "accepted", "declined"].map((s) => ({ value: s, label: s }));

function ProjectPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const projQ = useRows("projects", { eq: ["id", id], select: "*, clients(*)" });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p: any = (projQ.data ?? [])[0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tasks: any[] = useRows("tasks", { eq: ["project_id", id], order: "created_at", asc: true }).data ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const milestones: any[] = useRows("milestones", { eq: ["project_id", id], order: "position", asc: true }).data ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const invoices: any[] = useRows("invoices", { eq: ["project_id", id], order: "issue_date" }).data ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allInvoices: any[] = useRows("invoices").data ?? [];

  const saveProject = useSave("projects", "Project saved");
  const saveTask = useSave("tasks");
  const removeTask = useRemove("tasks");
  const saveMilestone = useSave("milestones");
  const removeMilestone = useRemove("milestones");
  const saveInvoice = useSave("invoices");

  const [editing, setEditing] = useState(false);
  const [newTask, setNewTask] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskPriority, setTaskPriority] = useState("normal");
  const [newMilestone, setNewMilestone] = useState("");
  const [milestoneDue, setMilestoneDue] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [customAmount, setCustomAmount] = useState("");
  const [notes, setNotes] = useState(String(p?.notes ?? ""));
  // Keep the notepad in step when the project record loads or is refetched.
  useEffect(() => {
    setNotes(String(p?.notes ?? ""));
  }, [p?.id, p?.notes]);

  if (!p) {
    return (
      <div className={glass}>
        <p className="text-sm font-semibold text-[#F5F1E8]">{projQ.isLoading ? "Loading project…" : "Couldn't open this project"}</p>
        {!projQ.isLoading && (
          <>
            <p className="mt-1 text-xs text-[#F5F1E8]/60">{projQ.error ? String((projQ.error as Error).message) : "It may have been deleted."}</p>
            <a href="/projects" className="mt-3 inline-flex text-xs font-semibold text-[#F5F1E8]/70 hover:text-[#F5F1E8]">← Back to projects</a>
          </>
        )}
      </div>
    );
  }

  const client = p.clients ?? null;
  const quoteTotal = Number(p.quote_amount ?? p.budget ?? 0);
  const hourlyRate = Number(p.hourly_rate ?? 0);
  const deposit = Number(p.deposit_amount ?? 0);
  const depositIn = !!p.deposit_paid_on;
  const balance = Math.max(quoteTotal - deposit, 0);
  const isDiscovery = (p.kind ?? "project") === "discovery";
  const fullPrice = Number(p.full_project_price ?? 0);
  const credit = Number(p.discovery_credit ?? quoteTotal);
  const balanceToInvoice = Math.max(fullPrice - credit, 0);
  const invoiced = invoices.reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const paid = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const outstanding = invoiced - paid;
  const tasksDone = tasks.filter((t) => t.status === "done").length;
  const taskPct = tasks.length ? Math.round((tasksDone / tasks.length) * 100) : 0;
  const msDone = milestones.filter((m) => m.done).length;
  const msPct = milestones.length ? Math.round((msDone / milestones.length) * 100) : 0;

  const fields = [
    { name: "name", label: "Project name", required: true },
    { name: "kind", label: "Type", type: "select" as const, options: [{ value: "project", label: "Project" }, { value: "discovery", label: "Discovery (priced, then full project follows)" }] },
    { name: "status", label: "Status", type: "select" as const, required: true, options: statusOptions },
    { name: "start_date", label: "Start date", type: "date" as const },
    { name: "due_date", label: "Due date", type: "date" as const },
    { name: "budget", label: "Budget (£)", type: "number" as const },
    { name: "description", label: "Description & scope", type: "textarea" as const },
    { name: "quote_amount", label: "Quote amount (£)", type: "number" as const },
    { name: "hourly_rate", label: "Hourly rate (£ per hour)", type: "number" as const },
    { name: "quote_status", label: "Quote status", type: "select" as const, options: quoteOptions },
    { name: "quote_sent_on", label: "Quote sent on", type: "date" as const },
    { name: "full_project_price", label: "Full project price after discovery (£)", type: "number" as const },
    { name: "discovery_credit", label: "Discovery fee credited (£)", type: "number" as const },
    { name: "deposit_amount", label: "Deposit required (£)", type: "number" as const },
    { name: "pricing_notes", label: "Pricing notes", type: "textarea" as const },
  ];

  const today = () => new Date().toISOString().slice(0, 10);

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTask.trim()) return;
    await saveTask.mutateAsync({
      project_id: p.id,
      client_id: p.client_id ?? null,
      title: newTask.trim(),
      due_date: taskDue || null,
      priority: taskPriority,
      status: "todo",
    });
    setNewTask("");
    setTaskDue("");
    setTaskPriority("normal");
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!newMilestone.trim()) return;
    await saveMilestone.mutateAsync({ project_id: p.id, title: newMilestone.trim(), due_date: milestoneDue || null, position: milestones.length });
    setNewMilestone("");
    setMilestoneDue("");
  }

  async function raiseInvoice(kind: "deposit" | "balance" | "discovery" | "full" | "custom", custom?: { amount: number; description: string }) {
    if (!p.client_id) {
      toast.error("Link a client to this project before raising an invoice");
      return;
    }
    const spec = {
      deposit: { amount: deposit || Math.round(quoteTotal / 2), label: "Deposit", note: "Deposit to confirm the booking." },
      balance: {
        amount: isDiscovery ? balanceToInvoice : Math.max(quoteTotal - (deposit || 0), 0),
        label: isDiscovery ? "Balance after discovery credit" : "Balance",
        note: isDiscovery ? "Full project fee less the discovery fee already paid." : "Balance due on completion.",
      },
      discovery: { amount: quoteTotal, label: "Discovery fee", note: "Deductable from the total project price once this is known. ETA on this is approximately 2 working days from receipt of payment." },
      full: { amount: fullPrice, label: "Project fee", note: "Full project fee." },
      custom: { amount: custom?.amount ?? 0, label: custom?.description || "Additional work", note: null as string | null },
    }[kind];
    const amount = spec.amount;
    if (!amount || amount <= 0) {
      toast.error("Add the amount first");
      return;
    }
    const number = nextDocNumber(allInvoices);
    const due = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
    const row = await saveInvoice.mutateAsync({
      number,
      status: "draft",
      issue_date: today(),
      due_date: due,
      client_id: p.client_id,
      project_id: p.id,
      tax_rate: 0,
      // Discovery work is paid in full up front · everything else starts on the usual 50% deposit.
      payment_option: isDiscovery ? "full" : "deposit",
      items: [{ description: `${p.name} · ${spec.label}`, quantity: 1, rate: amount }],
      notes: spec.note,
    });
    toast.success("Draft invoice created");
    navigate({ to: "/invoices/$id", params: { id: row.id } });
  }

  async function toggleDeposit() {
    await saveProject.mutateAsync({ id: p.id, deposit_paid_on: depositIn ? null : today() });
  }

  return (
    <div className="space-y-5">
      <div>
        <Link to="/projects" className={muted + " inline-flex items-center gap-1.5 font-semibold hover:text-[#F5F1E8]"}>
          <ArrowLeft className="h-3.5 w-3.5" /> All projects
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">{client?.name ?? "Internal"}</p>
            <h1 className="font-heading text-3xl font-bold tracking-tight text-[#F5F1E8] md:text-4xl">{p.name}</h1>
            <div className="dash-underline mt-2" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={p.status} />
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#F5F1E8]/70">{isDiscovery ? "Discovery" : "Project"}</span>
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#F5F1E8]/70">Start {fmtDate(p.start_date)}</span>
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#F5F1E8]/70">Due {fmtDate(p.due_date)}</span>
              {client && (
                <Link to="/clients/$id" params={{ id: client.id }} className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-[#F5F1E8]/70 hover:text-[#F5F1E8]">
                  {client.name} →
                </Link>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit & quote</Button>
            <Button onClick={() => raiseInvoice(isDiscovery ? "discovery" : "deposit")}><Receipt className="h-4 w-4" /> {isDiscovery ? "Discovery invoice" : "Deposit invoice"}</Button>
          </div>
        </div>
      </div>

      <FormDialog title="Project, quote & pricing" open={editing} onOpenChange={setEditing}>
        {editing && (
          <QuickForm
            fields={fields}
            initial={p}
            submitLabel="Save project"
            onSubmit={async (v) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const { clients: _c, ...rest } = v as any;
              await saveProject.mutateAsync({ id: p.id, ...rest });
              setEditing(false);
            }}
          />
        )}
      </FormDialog>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <section className={glass}>
            <div className={cardTitle}>
              <span className="flex items-center gap-2"><FileText className="h-4 w-4" style={{ color: MIST }} /> Quote & scope</span>
              <Button size="sm" variant="outline" className="h-8" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm text-[#F5F1E8]/78">{p.description || "No description yet · add the scope, deliverables and anything agreed with the client."}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <p className={label}>Quote</p>
                <p className="mt-1 font-heading text-xl font-bold tabular-nums text-[#F5F1E8]">{money(quoteTotal)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <p className={label}>Quote status</p>
                <p className="mt-1 text-sm font-semibold capitalize text-[#F5F1E8]">{p.quote_status ?? "draft"}{p.quote_sent_on ? ` · sent ${fmtDate(p.quote_sent_on)}` : ""}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <p className={label}>Deposit</p>
                <p className="mt-1 font-heading text-xl font-bold tabular-nums text-[#F5F1E8]">{money(deposit)}</p>
              </div>
            </div>
            {p.pricing_notes && <p className="mt-3 whitespace-pre-line text-xs text-[#F5F1E8]/60">{p.pricing_notes}</p>}
          </section>

          <section className={glass}>
            <div className={cardTitle}>
              <span className="flex items-center gap-2"><ClipboardList className="h-4 w-4" style={{ color: MIST }} /> Tasks</span>
              <span className="text-xs font-medium text-[#F5F1E8]/60">{tasksDone}/{tasks.length} done</span>
            </div>
            <Progress value={taskPct} className="mt-3 h-1.5" />
            <div className="mt-4 space-y-2">
              {tasks.length === 0 ? (
                <p className={muted}>No tasks yet · add the jobs to get this project moving.</p>
              ) : (
                tasks.map((t) => {
                  const done = t.status === "done";
                  return (
                    <div key={t.id} className="group flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-4 py-3">
                      <button
                        type="button"
                        aria-label={done ? "Mark as to do" : "Mark as done"}
                        onClick={() => saveTask.mutate({ id: t.id, status: done ? "todo" : "done" })}
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                        style={done ? { background: MIST, borderColor: MIST } : { borderColor: "rgba(183,194,196,0.45)" }}
                      >
                        {done && <Check className="h-3 w-3" style={{ color: "#123E42" }} strokeWidth={3} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-semibold ${done ? "text-[#F5F1E8]/58 line-through" : "text-[#F5F1E8]"}`}>{t.title}</p>
                        {t.notes && <p className="mt-1 text-xs text-[#F5F1E8]/62">{t.notes}</p>}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#F5F1E8]/58">
                          {t.priority === "high" && !done && <span className="rounded-full px-2 py-0.5 font-bold uppercase tracking-wide" style={{ background: `${AMBER}22`, color: AMBER }}>Urgent</span>}
                          {t.due_date && <span>Due {fmtDate(t.due_date)}</span>}
                          {t.status === "in_progress" && <span style={{ color: AMBER }}>In progress</span>}
                        </div>
                      </div>
                      <button onClick={() => removeTask.mutate(t.id)} className="text-[#F5F1E8]/40 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  );
                })
              )}
            </div>
            <form onSubmit={addTask} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add a task" className="h-9" />
              <Input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="h-9 sm:w-40" />
              <select value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)} className="h-9 rounded-md border border-input bg-transparent px-2 text-sm sm:w-32">
                {["low", "normal", "high"].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
              <Button size="sm" type="submit" className="h-9"><Plus className="h-4 w-4" /> Add</Button>
            </form>
          </section>

          <section className={glass}>
            <div className={cardTitle}>
              <span className="flex items-center gap-2"><Flag className="h-4 w-4" style={{ color: MIST }} /> Milestones</span>
              <span className="text-xs font-medium text-[#F5F1E8]/60">{msDone}/{milestones.length} done</span>
            </div>
            <Progress value={msPct} className="mt-3 h-1.5" />
            <ul className="mt-4 space-y-2">
              {milestones.length === 0 && <li className={muted}>No phases yet · add the stages of the project.</li>}
              {milestones.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[#B7C2C4]" checked={!!m.done} onChange={(e) => saveMilestone.mutate({ id: m.id, done: e.target.checked })} />
                  <span className={m.done ? "text-[#F5F1E8]/58 line-through" : "text-[#F5F1E8]"}>{m.title}</span>
                  <span className="ml-auto text-[11px] text-[#F5F1E8]/58">{m.due_date ? fmtDate(m.due_date) : ""}</span>
                  <button onClick={() => removeMilestone.mutate(m.id)} className="text-[#F5F1E8]/40 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
            <form onSubmit={addMilestone} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input value={newMilestone} onChange={(e) => setNewMilestone(e.target.value)} placeholder="Add a milestone" className="h-9" />
              <Input type="date" value={milestoneDue} onChange={(e) => setMilestoneDue(e.target.value)} className="h-9 sm:w-40" />
              <Button size="sm" type="submit" className="h-9"><Plus className="h-4 w-4" /> Add</Button>
            </form>
          </section>
        </div>

        <div className="space-y-4">
          <section className={glass}>
            <div className={cardTitle}>
              <span className="flex items-center gap-2"><Wallet className="h-4 w-4" style={{ color: MIST }} /> Pricing</span>
              <Link to="/payments" className="text-[11px] font-semibold text-[#F5F1E8]/60 hover:text-[#F5F1E8]">Finance →</Link>
            </div>
            <div className="mt-3">
              <div className={rowLine}><span className={muted}>{isDiscovery ? "Discovery fee" : "Project total"}</span><span className="font-semibold tabular-nums text-[#F5F1E8]">{money(quoteTotal)}</span></div>
              {hourlyRate > 0 && (
                <div className={rowLine}><span className={muted}>Hourly rate</span><span className="font-semibold tabular-nums text-[#F5F1E8]">£{hourlyRate}/hr</span></div>
              )}
              {isDiscovery ? (
                <>
                  <div className={rowLine}><span className={muted}>Full project price</span><span className="font-semibold tabular-nums text-[#F5F1E8]">{fullPrice ? money(fullPrice) : "—"}</span></div>
                  <div className={rowLine}><span className={muted}>Discovery fee credited</span><span className="tabular-nums text-[#F5F1E8]">{money(credit)}</span></div>
                  <div className={rowLine}><span className={muted}>Balance to invoice</span><span className="font-semibold tabular-nums" style={{ color: balanceToInvoice > 0 ? AMBER : "#F5F1E8" }}>{money(balanceToInvoice)}</span></div>
                </>
              ) : (
                <>
                  <div className={rowLine}><span className={muted}>Deposit required</span><span className="font-semibold tabular-nums text-[#F5F1E8]">{money(deposit)}</span></div>
                  <div className={rowLine}><span className={muted}>Balance on completion</span><span className="font-semibold tabular-nums text-[#F5F1E8]">{money(balance)}</span></div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={toggleDeposit}
              className={`mt-3 flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${depositIn ? "border-[#7AD3A5]/40 bg-[#7AD3A5]/10 text-[#7AD3A5]" : "border-white/12 bg-white/[0.04] text-[#F5F1E8]/75 hover:border-white/25"}`}
            >
              <span className="flex items-center gap-2 font-medium">
                <span className="flex h-4 w-4 items-center justify-center rounded-full border" style={depositIn ? { background: "#7AD3A5", borderColor: "#7AD3A5" } : { borderColor: "rgba(183,194,196,0.45)" }}>
                  {depositIn && <Check className="h-2.5 w-2.5" style={{ color: "#123E42" }} strokeWidth={4} />}
                </span>
                {depositIn ? "Deposit received" : "Mark deposit received"}
              </span>
              <span className="text-[11px]">{depositIn ? fmtDate(p.deposit_paid_on) : ""}</span>
            </button>
            <div className="mt-4 grid gap-2">
              {isDiscovery ? (
                <>
                  <Button size="sm" variant="outline" className="h-9 justify-start" onClick={() => raiseInvoice("discovery")}><Receipt className="h-4 w-4" /> Discovery invoice · {money(quoteTotal)}</Button>
                  <Button size="sm" variant="outline" className="h-9 justify-start" onClick={() => raiseInvoice("full")} disabled={!fullPrice}><Receipt className="h-4 w-4" /> Full project invoice{fullPrice ? ` · ${money(fullPrice)}` : ""}</Button>
                  <Button size="sm" variant="outline" className="h-9 justify-start" onClick={() => raiseInvoice("balance")} disabled={!balanceToInvoice}><Receipt className="h-4 w-4" /> Balance invoice{balanceToInvoice ? ` · ${money(balanceToInvoice)}` : ""}</Button>
                </>
              ) : (
                <>
                  <Button size="sm" variant="outline" className="h-9 justify-start" onClick={() => raiseInvoice("deposit")}><Receipt className="h-4 w-4" /> Raise deposit invoice</Button>
                  <Button size="sm" variant="outline" className="h-9 justify-start" onClick={() => raiseInvoice("balance")}><Receipt className="h-4 w-4" /> Raise balance invoice</Button>
                </>
              )}
            </div>
          </section>

          <section className={glass}>
            <div className={cardTitle}>
              <span>Invoices on this project</span>
              <span className="text-xs font-medium text-[#F5F1E8]/60">{money(invoiced)} billed</span>
            </div>
            <div className="mt-2">
              <div className={rowLine}><span className={muted}>Invoiced</span><span className="tabular-nums text-[#F5F1E8]">{money(invoiced)}</span></div>
              <div className={rowLine}><span className={muted}>Paid</span><span className="tabular-nums text-[#7AD3A5]">{money(paid)}</span></div>
              <div className={rowLine}><span className={muted}>Outstanding</span><span className="tabular-nums" style={{ color: outstanding > 0 ? AMBER : "#F5F1E8" }}>{money(outstanding)}</span></div>
            </div>
            <ul className="mt-3 space-y-2">
              {invoices.length === 0 ? (
                <li className={muted}>No invoices raised from this project yet.</li>
              ) : (
                invoices.map((i) => (
                  <li key={i.id}>
                    <Link to="/invoices/$id" params={{ id: i.id }} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2 text-sm hover:border-white/20">
                      <span className="font-medium text-[#F5F1E8]">{i.number}</span>
                      <span className="flex items-center gap-2 text-[11px] text-[#F5F1E8]/60">
                        {money(invoiceTotals(i.items, i.tax_rate).total)}
                        <StatusBadge status={i.status} />
                      </span>
                    </Link>
                  </li>
                ))
              )}
            </ul>
            <form
              className="mt-3 space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3"
              onSubmit={(e) => {
                e.preventDefault();
                raiseInvoice("custom", { amount: Number(customAmount), description: customDesc.trim() });
              }}
            >
              <p className={label}>Extra invoice</p>
              <div className="flex gap-2">
                <Input value={customDesc} onChange={(e) => setCustomDesc(e.target.value)} placeholder="e.g. extra pages, print" className="h-9" />
                <Input value={customAmount} onChange={(e) => setCustomAmount(e.target.value)} type="number" step="0.01" placeholder="£" className="h-9 w-20" />
              </div>
              <Button size="sm" variant="outline" type="submit" className="h-9 w-full justify-start"><Plus className="h-4 w-4" /> Add invoice</Button>
            </form>
          </section>

          <section className={glass}>
            <p className={label}>Client</p>
            {client ? (
              <div className="mt-2 space-y-1">
                <p className="text-sm font-semibold text-[#F5F1E8]">{client.name}</p>
                {client.email && <p className={muted}>{client.email}</p>}
                <Link to="/clients/$id" params={{ id: client.id }} className="mt-2 inline-flex text-xs font-semibold text-[#F5F1E8]/70 hover:text-[#F5F1E8]">Open client hub →</Link>
              </div>
            ) : (
              <p className={muted + " mt-2"}>No client linked · edit the project to attach one.</p>
            )}
          </section>

          <section className={glass}>
            <div className={cardTitle}>
              <span className="flex items-center gap-2"><Pencil className="h-4 w-4" style={{ color: MIST }} /> Notes</span>
              <span className="text-[11px] font-semibold text-[#F5F1E8]/45">Proposal, calls, print specs…</span>
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => { if (notes !== String(p.notes ?? "")) saveProject.mutate({ id: p.id, notes }); }}
              rows={7}
              placeholder="Jot anything worth remembering about this project. Saves when you click away."
              className="mt-3 w-full resize-y rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2.5 text-sm leading-relaxed text-[#F5F1E8] placeholder:text-[#F5F1E8]/35 focus:border-white/30 focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className={muted}>{notes !== String(p.notes ?? "") ? "Unsaved changes" : "All saved"}</span>
              <Button size="sm" className="h-8" disabled={notes === String(p.notes ?? "")} onClick={() => saveProject.mutate({ id: p.id, notes })}>Save notes</Button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
