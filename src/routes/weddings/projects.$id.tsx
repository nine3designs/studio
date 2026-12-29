import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  CalendarDays,
  Check,
  ClipboardList,
  Download,
  FileSignature,
  FileText,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { WeddingContractSheet } from "@/components/WeddingContractSheet";
import { openFile, uploadFile, useRemove, useRows, useSave } from "@/lib/db";
import { fmtDate, invoiceTotals, money } from "@/lib/format";
import { downloadElementAsPdf } from "@/lib/pdf";
import { countdown, daysTo, nextWeddingNumber, useWeddingData } from "@/lib/weddings";

export const Route = createFileRoute("/weddings/projects/$id")({
  head: () => ({ meta: [{ title: "Wedding · Nine3 Weddings Studio" }] }),
  component: WeddingPage,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const NIL = "00000000-0000-0000-0000-000000000000";
const sel =
  "h-9 w-full rounded-md border border-[#3B5C61] bg-white/[0.06] px-3 text-sm text-[#F1EDE4] outline-none focus:border-[#D8B98A]";
const lbl = "text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F1EDE4]/55";
const field = "space-y-1.5";
const card = "rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-5";
const cardTitle = "flex items-center justify-between gap-3 font-serif text-xl text-[#F1EDE4]";
const muted = "text-sm text-[#F1EDE4]/55";
const gold = "rounded-full bg-[#D8B98A] text-[#1C3B40] hover:bg-[#E4C89F]";
const ghost = "rounded-full border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10";

const tone: Record<string, string> = {
  draft: "bg-white/10 text-[#F1EDE4]/60",
  sent: "bg-[#D8B98A]/20 text-[#D8B98A]",
  accepted: "bg-[#8FD3A8]/20 text-[#8FD3A8]",
  declined: "bg-[#E58A7B]/20 text-[#E58A7B]",
  paid: "bg-[#8FD3A8]/20 text-[#8FD3A8]",
  overdue: "bg-[#E58A7B]/20 text-[#E58A7B]",
  void: "bg-white/10 text-[#F1EDE4]/45",
  quote_draft: "bg-white/10 text-[#F1EDE4]/60",
  quote_sent: "bg-[#D8B98A]/20 text-[#D8B98A]",
  quote_accepted: "bg-[#8FD3A8]/20 text-[#8FD3A8]",
  quote_declined: "bg-[#E58A7B]/20 text-[#E58A7B]",
};
const pill = (s: string) =>
  `rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${tone[s] ?? "bg-white/10 text-[#F1EDE4]/60"}`;
const pretty = (s: string) => String(s).replace("quote_", "quote ").replace(/_/g, " ");

/* ---------- tasks ---------- */

function TasksPanel({ projectId, clientId }: { projectId: string; clientId: string | null }) {
  const tasks = (useRows("tasks", { eq: ["project_id", projectId], order: "created_at", asc: true }).data ?? []) as Any[];
  const save = useSave("tasks");
  const remove = useRemove("tasks");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [priority, setPriority] = useState("normal");
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const pct = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await save.mutateAsync({
        project_id: projectId,
        client_id: clientId,
        title: title.trim(),
        due_date: due || null,
        priority,
        status: "todo",
      });
      setTitle("");
      setDue("");
      setPriority("normal");
      toast.success("Task added");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <section className={card}>
      <div className={cardTitle}>
        <span className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-[#D8B98A]" /> Tasks
        </span>
        <span className="text-xs font-medium text-[#F1EDE4]/55">
          {doneCount}/{tasks.length} done
        </span>
      </div>
      <Progress value={pct} className="mt-3 h-1.5 bg-white/10" />
      <div className="mt-4 space-y-2">
        {tasks.length === 0 ? (
          <p className={muted}>No tasks yet · add the jobs for this wedding.</p>
        ) : (
          tasks.map((t) => {
            const done = t.status === "done";
            return (
              <div
                key={t.id}
                className="flex items-start gap-3 rounded-xl border border-[#3B5C61] bg-[#1C3B40]/50 px-3.5 py-2.5"
              >
                <button
                  type="button"
                  aria-label={done ? "Mark as to do" : "Mark as done"}
                  onClick={() => save.mutate({ id: t.id, status: done ? "todo" : "done" })}
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                  style={done ? { background: "#8FD3A8", borderColor: "#8FD3A8" } : { borderColor: "rgba(241,237,228,0.35)" }}
                >
                  {done && <Check className="h-3 w-3 text-[#1C3B40]" strokeWidth={3} />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${done ? "text-[#F1EDE4]/45 line-through" : "text-[#F1EDE4]"}`}>
                    {t.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#F1EDE4]/55">
                    {t.priority === "high" && !done && (
                      <span className="rounded-full bg-[#E58A7B]/20 px-2 py-0.5 font-semibold text-[#E58A7B]">Urgent</span>
                    )}
                    {t.due_date && <span>Due {fmtDate(t.due_date)}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Delete task"
                  onClick={() => remove.mutate(t.id)}
                  className="text-[#F1EDE4]/35 transition-colors hover:text-[#E58A7B]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
      <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task"
          className={sel}
        />
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${sel} sm:w-36`} />
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className={`${sel} sm:w-28`}>
          {["low", "normal", "high"].map((o) => (
            <option key={o} value={o} className="text-black">
              {o}
            </option>
          ))}
        </select>
        <Button type="submit" className={gold}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </form>
    </section>
  );
}

/* ---------- files ---------- */

function FilesPanel({ projectId, clientId }: { projectId: string; clientId: string | null }) {
  const files = (useRows("deliverables", { eq: ["project_id", projectId] }).data ?? []) as Any[];
  const save = useSave("deliverables");
  const remove = useRemove("deliverables");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      toast.error("Choose a file first");
      return;
    }
    if (!clientId) {
      toast.error("Save the couple's details first");
      return;
    }
    setBusy(true);
    try {
      const path = await uploadFile(clientId, file);
      await save.mutateAsync({
        client_id: clientId,
        project_id: projectId,
        kind: "wedding",
        title: title.trim() || file.name,
        file_path: path,
        file_name: file.name,
        status: "shared",
        uploaded_by: "studio",
        week_of: new Date().toISOString().slice(0, 10),
      });
      setTitle("");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      toast.success("File added");
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <section className={card}>
      <div className={cardTitle}>
        <span className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-[#D8B98A]" /> Files
        </span>
        <span className="text-xs font-medium text-[#F1EDE4]/55">{files.length} saved</span>
      </div>
      <div className="mt-4 space-y-2">
        {files.length === 0 ? (
          <p className={muted}>No files yet · contracts, shot lists, playlists, invoices from suppliers.</p>
        ) : (
          files.map((f) => (
            <div
              key={f.id}
              className="flex items-center gap-3 rounded-xl border border-[#3B5C61] bg-[#1C3B40]/50 px-3.5 py-2.5"
            >
              <FileText className="h-4 w-4 shrink-0 text-[#D8B98A]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[#F1EDE4]">{f.title}</p>
                <p className="truncate text-[11px] text-[#F1EDE4]/55">
                  {f.file_name ?? ""} · {fmtDate(f.created_at)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Open file"
                onClick={() => f.file_path && openFile(f.file_path)}
                className="text-[#F1EDE4]/55 transition-colors hover:text-[#D8B98A]"
              >
                <Download className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Delete file"
                onClick={() => confirm(`Remove ${f.title}?`) && remove.mutate(f.id)}
                className="text-[#F1EDE4]/35 transition-colors hover:text-[#E58A7B]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (e.g. Shot list)" className={sel} />
        <Input
          ref={inputRef}
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="h-9 w-full rounded-md border border-[#3B5C61] bg-white/[0.06] px-3 py-1.5 text-xs text-[#F1EDE4]/70 file:mr-3 file:rounded-full file:border-0 file:bg-[#D8B98A]/20 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#D8B98A]"
        />
        <Button type="submit" className={gold} disabled={busy}>
          <Upload className="h-4 w-4" /> {busy ? "Uploading…" : "Add"}
        </Button>
      </form>
    </section>
  );
}

/* ---------- contracts ---------- */

function contractStarter(w: Any, couple: string) {
  return [
    "### The Couple",
    `**Client Name:** ${couple}`,
    w?.wedding_date ? `**Wedding date:** ${fmtDate(w.wedding_date)}` : "",
    w?.wedding_venue ? `**Venue:** ${w.wedding_venue}` : "",
    w?.wedding_package ? `**Package:** ${w.wedding_package}` : "",
    "",
    "---",
    "",
    "### What's included",
    "🟢 ",
    "",
    "### Booking & payment",
    "A 50% non-refundable deposit secures your date. The balance is due before final delivery.",
    "",
    "### Cancellation",
    "If the wedding is postponed or cancelled the deposit is non-refundable. Any date change is subject to availability.",
    "",
    "---",
    "",
    "### Signatures",
    "**Signature:**",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

function ContractsPanel({ clientId, couple, wedding }: { clientId: string | null; couple: string; wedding: Any }) {
  const rows = (useRows("proposals", { eq: ["client_id", clientId ?? NIL] }).data ?? []) as Any[];
  const templates = ((useRows("templates", { order: "name", asc: true }).data ?? []) as Any[]).filter(
    (t) => t.kind === "contract",
  );
  const save = useSave("proposals", "Contract saved");
  const remove = useRemove("proposals");
  const contracts = rows.filter((r) => r.kind === "contract");
  const [d, setD] = useState<Any>(null);
  const [pdfRow, setPdfRow] = useState<Any>(null);
  const [busy, setBusy] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  async function saveDraft(e: FormEvent) {
    e.preventDefault();
    if (!d?.title?.trim()) {
      toast.error("Give the contract a title");
      return;
    }
    if (!clientId) {
      toast.error("Save the couple's details first");
      return;
    }
    try {
      await save.mutateAsync({
        id: d.id,
        kind: "contract",
        client_id: clientId,
        title: d.title.trim(),
        body: d.body ?? "",
        items: d.items ?? [],
        status: d.status ?? "draft",
      });
      setD(null);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function downloadPdf(row: Any) {
    setPdfRow(row);
    setBusy(true);
    await new Promise((r) => setTimeout(r, 350));
    try {
      const name = `Nine3-Weddings-Agreement-${String(row.title ?? "contract").replace(/[^A-Za-z0-9]+/g, "-")}`;
      if (sheetRef.current) await downloadElementAsPdf(sheetRef.current, name, { widthPx: 820, single: true });
      toast.success("PDF saved to your downloads");
    } catch (err) {
      console.error(err);
      toast.error("Couldn't build the PDF · please try again");
    }
    setBusy(false);
    setPdfRow(null);
  }

  return (
    <section className={card}>
      <div className={cardTitle}>
        <span className="flex items-center gap-2">
          <FileSignature className="h-4 w-4 text-[#D8B98A]" /> Contracts
        </span>
        <Button
          size="sm"
          variant="outline"
          className={`h-8 ${ghost}`}
          onClick={() =>
            setD({
              kind: "contract",
              title: `Wedding agreement · ${couple}`,
              body: contractStarter(wedding, couple),
              items: [],
              status: "draft",
            })
          }
        >
          <Plus className="h-3.5 w-3.5" /> New contract
        </Button>
      </div>

      {d && (
        <form onSubmit={saveDraft} className="mt-4 space-y-3 rounded-xl border border-[#3B5C61] bg-[#1C3B40]/60 p-4">
          <div className={field}>
            <Label className={lbl}>Title</Label>
            <Input className={sel} value={d.title ?? ""} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </div>
          {templates.length > 0 && (
            <div className={field}>
              <Label className={lbl}>Start from a template</Label>
              <select
                className={sel}
                value=""
                onChange={(e) => {
                  const t = templates.find((x) => x.id === e.target.value);
                  if (t) setD({ ...d, body: String(t.body ?? "").replaceAll("{client}", couple) });
                }}
              >
                <option value="" className="text-black">
                  Choose…
                </option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id} className="text-black">
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className={field}>
            <Label className={lbl}>Wording</Label>
            <Textarea
              rows={12}
              className="min-h-[240px] rounded-md border border-[#3B5C61] bg-white/[0.06] px-3 py-2 text-sm leading-relaxed text-[#F1EDE4] outline-none focus:border-[#D8B98A]"
              value={d.body ?? ""}
              onChange={(e) => setD({ ...d, body: e.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className={gold}>
              Save contract
            </Button>
            <Button type="button" variant="outline" className={ghost} onClick={() => setD(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="mt-4 space-y-2">
        {contracts.length === 0 ? (
          <p className={muted}>No contract yet · start one and send it to {couple || "the couple"} to sign.</p>
        ) : (
          contracts.map((c) => (
            <div key={c.id} className="rounded-xl border border-[#3B5C61] bg-[#1C3B40]/60 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#F1EDE4]">{c.title}</p>
                  <p className="mt-0.5 text-xs text-[#F1EDE4]/55">
                    {c.status === "accepted"
                      ? `Signed by ${c.accepted_name || couple} · ${fmtDate(c.accepted_at)}`
                      : `Created ${fmtDate(c.created_at)}`}
                  </p>
                </div>
                <span className={pill(String(c.status))}>{pretty(String(c.status))}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className={`h-8 ${ghost}`}
                  disabled={busy}
                  onClick={() => downloadPdf(c)}
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className={`h-8 ${ghost}`}
                  onClick={() => setD({ ...c, body: c.body ?? "" })}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
                {c.status === "draft" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className={`h-8 ${ghost}`}
                    onClick={() => save.mutate({ id: c.id, status: "sent" })}
                  >
                    Mark sent
                  </Button>
                )}
                {c.status !== "accepted" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className={`h-8 ${ghost}`}
                    onClick={() =>
                      save.mutate({
                        id: c.id,
                        status: "accepted",
                        accepted_name: c.accepted_name || couple,
                        accepted_at: new Date().toISOString(),
                      })
                    }
                  >
                    Mark signed
                  </Button>
                )}
                <button
                  type="button"
                  aria-label="Delete contract"
                  onClick={() => confirm("Delete this contract?") && remove.mutate(c.id)}
                  className="ml-auto text-[#F1EDE4]/40 transition-colors hover:text-[#E58A7B]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {pdfRow && (
        <div className="pointer-events-none fixed left-[-9999px] top-0 w-[820px]">
          <WeddingContractSheet
            ref={sheetRef}
            contract={{
              title: pdfRow.title ?? "Agreement",
              body: pdfRow.body ?? "",
              status: pdfRow.status,
              accepted_name: pdfRow.accepted_name,
              accepted_at: pdfRow.accepted_at,
              created_at: pdfRow.created_at,
              couple,
              weddingDate: wedding?.wedding_date ?? null,
              venue: wedding?.wedding_venue ?? null,
              packageName: wedding?.wedding_package ?? null,
            }}
          />
        </div>
      )}
    </section>
  );
}

/* ---------- the wedding page ---------- */

function WeddingPage() {
  const { id } = Route.useParams();
  const project = (useRows("projects", { eq: ["id", id] }).data ?? [])[0];
  const clientRow = (useRows("clients", { eq: ["id", project?.client_id ?? NIL] }).data ?? [])[0];
  const { invoices: allInvoices } = useWeddingData();
  const saveProject = useSave("projects", "Wedding saved");
  const saveClient = useSave("clients");
  const saveInvoice = useSave("invoices");
  const removeProject = useRemove("projects");
  const navigate = useNavigate();
  const [p, setP] = useState<Any>(null);
  const [c, setC] = useState<Any>(null);
  useEffect(() => {
    if (project) setP(project);
  }, [project]);
  useEffect(() => {
    if (clientRow) setC(clientRow);
  }, [clientRow]);

  if (!p) return <p className="text-sm text-[#F1EDE4]/60">Loading…</p>;

  const mine = allInvoices.filter((i) => i.project_id === p.id || i.client_id === p.client_id);
  const billed = mine
    .filter((i) => !String(i.status).startsWith("quote"))
    .reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const paid = mine.filter((i) => i.status === "paid").reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const quoted = mine
    .filter((i) => String(i.status).startsWith("quote"))
    .reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const agreed = Number(p.quote_amount ?? p.budget ?? 0);
  const dep =
    p.deposit_amount !== null && p.deposit_amount !== undefined && p.deposit_amount !== ""
      ? Number(p.deposit_amount)
      : agreed > 0
        ? agreed / 2
        : null;
  const n = daysTo(p.wedding_date);
  const couple = c?.name ?? String(p.name ?? "").split(" · ")[0];

  async function save() {
    try {
      if (c?.id) {
        await saveClient.mutateAsync({
          id: c.id,
          name: c.name,
          email: c.email || null,
          phone: c.phone || null,
        });
      }
      await saveProject.mutateAsync({
        id: p.id,
        name: `${c?.name ?? couple} · Wedding`,
        wedding_date: p.wedding_date || null,
        wedding_venue: p.wedding_venue || null,
        wedding_package: p.wedding_package || null,
        quote_amount: p.quote_amount === "" || p.quote_amount === null ? null : Number(p.quote_amount),
        budget: p.budget === "" || p.budget === null ? null : Number(p.budget),
        deposit_amount:
          p.deposit_amount === "" || p.deposit_amount === undefined || p.deposit_amount === null
            ? null
            : Number(p.deposit_amount),
        deposit_paid_on: p.deposit_paid_on || null,
        status: p.status,
        description: p.description || null,
      });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function newDoc(kind: "invoice" | "quote") {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const rate = Number(p.quote_amount ?? p.budget ?? 0);
      const row = await saveInvoice.mutateAsync({
        number: nextWeddingNumber(allInvoices, kind),
        status: kind === "quote" ? "quote_draft" : "draft",
        issue_date: today,
        due_date: kind === "invoice" ? new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) : null,
        client_id: p.client_id,
        project_id: p.id,
        items: [
          {
            description: `${p.wedding_package || "Wedding package"} · ${couple}${p.wedding_date ? ` · ${fmtDate(p.wedding_date)}` : ""}${p.wedding_venue ? ` · ${p.wedding_venue}` : ""}`,
            quantity: 1,
            rate,
          },
        ],
      });
      navigate({ to: "/weddings/invoices/$id", params: { id: row.id } });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const stats: { k: string; v: string; col: string; chip?: string | null }[] = [
    { k: "Quoted", v: money(quoted || Number(p.quote_amount ?? p.budget ?? 0)), col: "#F1EDE4" },
    {
      k: "Deposit 50%",
      v: dep !== null ? money(dep) : "—",
      col: p.deposit_paid_on ? "#8FD3A8" : "#D8B98A",
      chip: dep === null ? null : p.deposit_paid_on ? "paid" : "due",
    },
    { k: "Invoiced", v: money(billed), col: "#F1EDE4" },
    { k: "Paid", v: money(paid), col: "#8FD3A8" },
    { k: "Outstanding", v: money(Math.max(0, billed - paid)), col: "#D8B98A" },
  ];

  return (
    <div>
      <Link to="/weddings/projects" className="text-xs text-[#F1EDE4]/60 hover:text-[#D8B98A]">
        ← All weddings
      </Link>

      <div className="mb-6 mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D8B98A]">Wedding</p>
          <h1 className="mt-2 font-serif text-3xl text-[#F1EDE4] sm:text-4xl">{couple}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B5C61] px-3 py-1 text-[#F1EDE4]/80">
              <CalendarDays className="h-3.5 w-3.5" /> {p.wedding_date ? fmtDate(p.wedding_date) : "Date to confirm"}
            </span>
            {n !== null && n >= 0 && (
              <span className="rounded-full bg-[#8FD3A8]/15 px-3 py-1 font-semibold text-[#8FD3A8]">
                {countdown(p.wedding_date)}
              </span>
            )}
            {p.wedding_venue && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B5C61] px-3 py-1 text-[#F1EDE4]/80">
                <MapPin className="h-3.5 w-3.5" /> {p.wedding_venue}
              </span>
            )}
            {p.wedding_package && (
              <span className="rounded-full bg-[#D8B98A]/15 px-3 py-1 font-semibold text-[#D8B98A]">
                {p.wedding_package}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className={ghost} onClick={() => newDoc("quote")}>
            <FileSignature className="h-4 w-4" /> New quote
          </Button>
          <Button className={gold} onClick={() => newDoc("invoice")}>
            <Plus className="h-4 w-4" /> New invoice
          </Button>
        </div>
      </div>

      {/* money summary · full width so the labels never squash */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.k} className="rounded-2xl border border-[#3B5C61] bg-white/[0.05] px-4 py-3.5">
            <p className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.12em] text-[#F1EDE4]/45">
              {s.k}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p className="whitespace-nowrap font-serif text-lg leading-none" style={{ color: s.col }}>
                {s.v}
              </p>
              {s.chip && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                    s.chip === "paid" ? "bg-[#8FD3A8]/15 text-[#8FD3A8]" : "bg-[#D8B98A]/15 text-[#D8B98A]"
                  }`}
                >
                  {s.chip}
                </span>
              )}
            </div>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        {/* details */}
        <section className={card}>
          <h2 className="font-serif text-xl text-[#F1EDE4]">Details</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className={field}>
              <Label className={lbl}>Couple names</Label>
              <Input className={sel} value={c?.name ?? ""} onChange={(e) => setC({ ...c, name: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Status</Label>
              <select className={sel} value={p.status ?? "active"} onChange={(e) => setP({ ...p, status: e.target.value })}>
                {["active", "on hold", "completed", "cancelled"].map((s) => (
                  <option key={s} value={s} className="text-black">
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className={field}>
              <Label className={lbl}>Email</Label>
              <Input
                className={sel}
                type="email"
                value={c?.email ?? ""}
                onChange={(e) => setC({ ...c, email: e.target.value })}
              />
            </div>
            <div className={field}>
              <Label className={lbl}>Phone</Label>
              <Input className={sel} value={c?.phone ?? ""} onChange={(e) => setC({ ...c, phone: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Wedding date</Label>
              <Input
                className={sel}
                type="date"
                value={p.wedding_date ?? ""}
                onChange={(e) => setP({ ...p, wedding_date: e.target.value || null })}
              />
            </div>
            <div className={field}>
              <Label className={lbl}>Venue</Label>
              <Input
                className={sel}
                value={p.wedding_venue ?? ""}
                onChange={(e) => setP({ ...p, wedding_venue: e.target.value })}
              />
            </div>
            <div className={field}>
              <Label className={lbl}>Package</Label>
              <Input
                className={sel}
                value={p.wedding_package ?? ""}
                onChange={(e) => setP({ ...p, wedding_package: e.target.value })}
              />
            </div>
            <div className={field}>
              <Label className={lbl}>Agreed price (£)</Label>
              <Input
                className={sel}
                type="number"
                value={p.quote_amount ?? ""}
                onChange={(e) =>
                  setP({
                    ...p,
                    quote_amount: e.target.value,
                    budget: e.target.value,
                    deposit_amount: e.target.value === "" ? null : Number(e.target.value) / 2,
                  })
                }
              />
            </div>
            <div className={`${field} sm:col-span-2`}>
              <Label className={lbl}>Deposit due (50%)</Label>
              <div className="flex gap-2">
                <Input
                  className={sel}
                  type="number"
                  step="0.01"
                  value={p.deposit_amount ?? ""}
                  onChange={(e) => setP({ ...p, deposit_amount: e.target.value === "" ? null : e.target.value })}
                />
                <Button
                  size="sm"
                  variant="outline"
                  className={`shrink-0 rounded-md border-[#3B5C61] bg-transparent text-xs text-[#F1EDE4] hover:bg-white/10`}
                  onClick={() =>
                    setP({ ...p, deposit_paid_on: p.deposit_paid_on ? null : new Date().toISOString().slice(0, 10) })
                  }
                >
                  {p.deposit_paid_on ? "Paid" : "Mark paid"}
                </Button>
              </div>
            </div>
          </div>
          <div className={`${field} mt-3`}>
            <Label className={lbl}>Notes</Label>
            <Textarea
              className="min-h-[110px] rounded-md border border-[#3B5C61] bg-white/[0.06] px-3 py-2 text-sm text-[#F1EDE4] outline-none focus:border-[#D8B98A]"
              value={p.description ?? ""}
              onChange={(e) => setP({ ...p, description: e.target.value })}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button className={gold} onClick={save}>
              Save changes
            </Button>
            <Button
              variant="ghost"
              className="text-[#F1EDE4]/60 hover:bg-white/10 hover:text-[#E58A7B]"
              onClick={async () => {
                if (confirm(`Delete ${couple}'s wedding? Its paperwork stays in your invoices.`)) {
                  await removeProject.mutateAsync(p.id);
                  navigate({ to: "/weddings/projects" });
                }
              }}
            >
              <Trash2 className="h-4 w-4" /> Delete wedding
            </Button>
          </div>
        </section>

        {/* paperwork + contracts */}
        <div className="space-y-6">
          <section className={card}>
            <h2 className="font-serif text-xl text-[#F1EDE4]">Quotes &amp; invoices</h2>
            {mine.length === 0 ? (
              <p className={`mt-3 ${muted}`}>Nothing raised yet · use “New quote” or “New invoice”.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {mine
                  .slice()
                  .sort((a, b) => String(b.issue_date ?? "").localeCompare(String(a.issue_date ?? "")))
                  .map((i) => (
                    <Link
                      key={i.id}
                      to="/weddings/invoices/$id"
                      params={{ id: i.id }}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#3B5C61] bg-[#1C3B40]/60 p-3 transition-colors hover:border-[#D8B98A]/50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#F1EDE4]">{i.number}</p>
                        <p className="truncate text-xs text-[#F1EDE4]/55">{fmtDate(i.issue_date)}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="whitespace-nowrap text-sm text-[#F1EDE4]">
                          {money(invoiceTotals(i.items, i.tax_rate).total)}
                        </span>
                        <span className={pill(String(i.status))}>{pretty(String(i.status))}</span>
                      </div>
                    </Link>
                  ))}
              </div>
            )}
          </section>

          <ContractsPanel clientId={p.client_id ?? null} couple={couple} wedding={p} />
        </div>
      </div>

      {/* tasks + files */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <TasksPanel projectId={p.id} clientId={p.client_id ?? null} />
        <FilesPanel projectId={p.id} clientId={p.client_id ?? null} />
      </div>
    </div>
  );
}
