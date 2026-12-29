import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarDays, FileSignature, MapPin, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRemove, useRows, useSave } from "@/lib/db";
import { fmtDate, invoiceTotals, money } from "@/lib/format";
import { countdown, daysTo, nextWeddingNumber, useWeddingData } from "@/lib/weddings";

export const Route = createFileRoute("/weddings/projects/$id")({
  head: () => ({ meta: [{ title: "Wedding · Nine3 Weddings Studio" }] }),
  component: WeddingPage,
});

const NIL = "00000000-0000-0000-0000-000000000000";
const sel =
  "h-9 w-full rounded-md border border-[#3B5C61] bg-white/[0.06] px-3 text-sm text-[#F1EDE4] outline-none focus:border-[#D8B98A]";
const lbl = "text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F1EDE4]/55";
const field = "space-y-1.5";

const tone: Record<string, string> = {
  draft: "bg-white/10 text-[#F1EDE4]/60",
  sent: "bg-[#D8B98A]/20 text-[#D8B98A]",
  paid: "bg-[#8FD3A8]/20 text-[#8FD3A8]",
  overdue: "bg-[#E58A7B]/20 text-[#E58A7B]",
  void: "bg-white/10 text-[#F1EDE4]/45",
  quote_draft: "bg-white/10 text-[#F1EDE4]/60",
  quote_sent: "bg-[#D8B98A]/20 text-[#D8B98A]",
  quote_accepted: "bg-[#8FD3A8]/20 text-[#8FD3A8]",
  quote_declined: "bg-[#E58A7B]/20 text-[#E58A7B]",
};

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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [p, setP] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [c, setC] = useState<any>(null);
  useEffect(() => { if (project) setP(project); }, [project]);
  useEffect(() => { if (clientRow) setC(clientRow); }, [clientRow]);

  if (!p) return <p className="text-sm text-[#F1EDE4]/60">Loading…</p>;

  const mine = allInvoices.filter((i) => i.project_id === p.id || i.client_id === p.client_id);
  const billed = mine.filter((i) => !String(i.status).startsWith("quote")).reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const paid = mine.filter((i) => i.status === "paid").reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const quoted = mine.filter((i) => String(i.status).startsWith("quote")).reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);
  const agreed = Number(p.quote_amount ?? p.budget ?? 0);
  const dep = p.deposit_amount !== null && p.deposit_amount !== undefined && p.deposit_amount !== "" ? Number(p.deposit_amount) : agreed > 0 ? agreed / 2 : null;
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
        deposit_amount: p.deposit_amount === "" || p.deposit_amount === undefined || p.deposit_amount === null ? null : Number(p.deposit_amount),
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

  return (
    <div>
      <Link to="/weddings/projects" className="text-xs text-[#F1EDE4]/60 hover:text-[#D8B98A]">
        ← All weddings
      </Link>

      <div className="mt-4 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D8B98A]">Wedding</p>
          <h1 className="mt-2 font-serif text-3xl text-[#F1EDE4] sm:text-4xl">{couple}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B5C61] px-3 py-1 text-[#F1EDE4]/80">
              <CalendarDays className="h-3.5 w-3.5" /> {p.wedding_date ? fmtDate(p.wedding_date) : "Date to confirm"}
            </span>
            {n !== null && n >= 0 && (
              <span className="rounded-full bg-[#8FD3A8]/15 px-3 py-1 font-semibold text-[#8FD3A8]">{countdown(p.wedding_date)}</span>
            )}
            {p.wedding_venue && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B5C61] px-3 py-1 text-[#F1EDE4]/80">
                <MapPin className="h-3.5 w-3.5" /> {p.wedding_venue}
              </span>
            )}
            {p.wedding_package && (
              <span className="rounded-full bg-[#D8B98A]/15 px-3 py-1 font-semibold text-[#D8B98A]">{p.wedding_package}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="rounded-full border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10"
            onClick={() => newDoc("quote")}
          >
            <FileSignature className="h-4 w-4" /> New quote
          </Button>
          <Button className="rounded-full bg-[#D8B98A] text-[#1C3B40] hover:bg-[#E4C89F]" onClick={() => newDoc("invoice")}>
            <Plus className="h-4 w-4" /> New invoice
          </Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        {/* details */}
        <section className="rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-5">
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
                  <option key={s} value={s} className="text-black">{s}</option>
                ))}
              </select>
            </div>
            <div className={field}>
              <Label className={lbl}>Email</Label>
              <Input className={sel} type="email" value={c?.email ?? ""} onChange={(e) => setC({ ...c, email: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Phone</Label>
              <Input className={sel} value={c?.phone ?? ""} onChange={(e) => setC({ ...c, phone: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Wedding date</Label>
              <Input className={sel} type="date" value={p.wedding_date ?? ""} onChange={(e) => setP({ ...p, wedding_date: e.target.value || null })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Venue</Label>
              <Input className={sel} value={p.wedding_venue ?? ""} onChange={(e) => setP({ ...p, wedding_venue: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Package</Label>
              <Input className={sel} value={p.wedding_package ?? ""} onChange={(e) => setP({ ...p, wedding_package: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Agreed price (£)</Label>
              <Input className={sel} type="number" value={p.quote_amount ?? ""} onChange={(e) => setP({ ...p, quote_amount: e.target.value, budget: e.target.value, deposit_amount: e.target.value === "" ? null : Number(e.target.value) / 2 })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Deposit due (50%)</Label>
              <div className="flex gap-2">
                <Input className={sel} type="number" step="0.01" value={p.deposit_amount ?? ""} onChange={(e) => setP({ ...p, deposit_amount: e.target.value === "" ? null : e.target.value })} />
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 rounded-md border-[#3B5C61] bg-transparent text-xs text-[#F1EDE4] hover:bg-white/10"
                  onClick={() => setP({ ...p, deposit_paid_on: p.deposit_paid_on ? null : new Date().toISOString().slice(0, 10) })}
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
            <Button className="rounded-full bg-[#D8B98A] text-[#1C3B40] hover:bg-[#E4C89F]" onClick={save}>Save changes</Button>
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

        {/* money + paperwork */}
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {[
              ["Quoted", money(quoted || Number(p.quote_amount ?? p.budget ?? 0)), "#F1EDE4"],
              ["Deposit 50%", dep !== null ? `${money(dep)}${p.deposit_paid_on ? " paid" : " due"}` : "—", p.deposit_paid_on ? "#8FD3A8" : "#D8B98A"],
              ["Invoiced", money(billed), "#F1EDE4"],
              ["Paid", money(paid), "#8FD3A8"],
              ["Outstanding", money(Math.max(0, billed - paid)), "#D8B98A"],
            ].map(([k, v, col]) => (
              <div key={k} className="rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-4">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#F1EDE4]/45">{k}</p>
                <p className="mt-1 font-serif text-lg" style={{ color: col }}>{v}</p>
              </div>
            ))}
          </section>

          <section className="rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-5">
            <h2 className="font-serif text-xl text-[#F1EDE4]">Quotes &amp; invoices</h2>
            {mine.length === 0 ? (
              <p className="mt-3 text-sm text-[#F1EDE4]/60">Nothing raised yet · use “New quote” or “New invoice”.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {mine
                  .slice()
                  .sort((a, b) => String(b.issue_date ?? "").localeCompare(String(a.issue_date ?? "")))
                  .map((i) => {
                    return (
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
                          <span className="text-sm text-[#F1EDE4]">{money(invoiceTotals(i.items, i.tax_rate).total)}</span>
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${tone[String(i.status)] ?? "bg-white/10 text-[#F1EDE4]/60"}`}>
                            {String(i.status).replace("quote_", "quote ").replace("_", " ")}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
