import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Download, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WeddingDocument } from "@/components/WeddingDocument";
import { useRemove, useRows, useSave } from "@/lib/db";
import type { LineItem } from "@/lib/format";
import { downloadElementAsPdf } from "@/lib/pdf";
import { useWeddingData } from "@/lib/weddings";

export const Route = createFileRoute("/weddings/invoices/$id")({
  head: () => ({ meta: [{ title: "Wedding paperwork · Nine3 Weddings Studio" }] }),
  component: WeddingInvoiceEditor,
});

const sel =
  "h-9 w-full rounded-md border border-[#3B5C61] bg-white/[0.06] px-3 text-sm text-[#F1EDE4] outline-none focus:border-[#D8B98A]";
const field = "space-y-1.5";
const lbl = "text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F1EDE4]/55";

function WeddingInvoiceEditor() {
  const { id } = Route.useParams();
  const inv = (useRows("invoices", { eq: ["id", id] }).data ?? [])[0];
  const { weddings, clients } = useWeddingData();
  const save = useSave("invoices", "Saved");
  const remove = useRemove("invoices");
  const navigate = useNavigate();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [v, setV] = useState<any>(null);
  const docRef = useRef<HTMLDivElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  useEffect(() => { if (inv) setV(inv); }, [inv]);
  useEffect(() => {
    if (v?.number) document.title = `Nine3 Weddings ${v.status?.startsWith("quote") ? "quote" : "invoice"} ${v.number}`;
  }, [v?.number, v?.status]);
  const isQuote = !!v?.status?.startsWith("quote");
  if (!v) return <p className="text-sm text-[#F1EDE4]/60">Loading…</p>;

  const items: LineItem[] = v.items ?? [];
  const setItem = (i: number, k: keyof LineItem, val: string) => {
    const next = [...items];
    next[i] = { ...(next[i] as LineItem), [k]: k === "description" ? val : Number(val) };
    setV({ ...v, items: next });
  };
  const client =
    clients.find((c) => c.id === v.client_id) ?? (v.clients ? { name: v.clients.name } : null);
  const prj = weddings.find((w) => w.id === v.project_id);

  async function persist(extra: Record<string, unknown> = {}) {
    const { id: rowId, client_id, project_id, number, issue_date, due_date, status, items: its, notes, tax_rate, paid_at } =
      { ...v, ...extra };
    await save.mutateAsync({ id: rowId, client_id, project_id, number, issue_date, due_date, status, items: its, notes, tax_rate, paid_at });
  }

  async function downloadPdf() {
    if (!docRef.current) return;
    setPdfBusy(true);
    try {
      const name = `Nine3-Weddings-${isQuote ? "Quote" : "Invoice"}-${v.number}`;
      await downloadElementAsPdf(docRef.current, name, { widthPx: 820, single: true });
      toast.success("PDF saved to your downloads");
    } catch (err) {
      console.error(err);
      toast.error("Couldn't build the PDF · please try again");
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link to="/weddings/invoices" className="text-xs text-[#F1EDE4]/60 hover:text-[#D8B98A]">
          ← Wedding invoices
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10" disabled={pdfBusy} onClick={downloadPdf}>
            <Download className="h-4 w-4" /> {pdfBusy ? "Preparing PDF…" : "Download PDF"}
          </Button>
          {isQuote ? (
            <>
              {v.status === "quote_draft" && (
                <Button variant="outline" className="border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10" onClick={() => persist({ status: "quote_sent" })}>Mark sent</Button>
              )}
              {v.status !== "quote_accepted" && v.status !== "quote_declined" && (
                <Button variant="outline" className="border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10" onClick={() => persist({ status: "quote_accepted" })}>Mark accepted</Button>
              )}
              {v.status !== "quote_declined" && v.status !== "quote_accepted" && (
                <Button variant="outline" className="border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10" onClick={() => persist({ status: "quote_declined" })}>Mark declined</Button>
              )}
            </>
          ) : (
            <>
              {v.status === "draft" && (
                <Button variant="outline" className="border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10" onClick={() => persist({ status: "sent" })}>Mark sent</Button>
              )}
              {v.status !== "paid" && (
                <Button variant="outline" className="border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10" onClick={() => persist({ status: "paid", paid_at: new Date().toISOString().slice(0, 10) })}>Mark paid</Button>
              )}
            </>
          )}
          <Button className="rounded-full bg-[#D8B98A] text-[#1C3B40] hover:bg-[#E4C89F]" onClick={() => persist()}>Save</Button>
          <Button
            variant="ghost"
            className="text-[#F1EDE4]/70 hover:bg-white/10 hover:text-[#E58A7B]"
            onClick={async () => {
              if (confirm("Delete this document?")) {
                await remove.mutateAsync(v.id);
                navigate({ to: "/weddings/invoices" });
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[400px_1fr]">
        <section className="space-y-4 self-start rounded-2xl border border-[#3B5C61] bg-white/[0.05] p-5">
          <div className="grid grid-cols-2 gap-3">
            <div className={field}>
              <Label className={lbl}>Number</Label>
              <Input className={sel} value={v.number ?? ""} onChange={(e) => setV({ ...v, number: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>Status</Label>
              <select className={sel} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>
                {(isQuote ? ["quote_draft", "quote_sent", "quote_accepted", "quote_declined"] : ["draft", "sent", "paid", "void"]).map(
                  (s) => (
                    <option key={s} value={s} className="text-black">
                      {s.replace("quote_", "quote ")}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>

          <div className={field}>
            <Label className={lbl}>Couple</Label>
            <select
              className={sel}
              value={v.project_id ?? ""}
              onChange={(e) => {
                const p = weddings.find((w) => w.id === e.target.value);
                setV({ ...v, project_id: p?.id ?? null, client_id: p?.client_id ?? v.client_id });
              }}
            >
              <option value="" className="text-black">·</option>
              {weddings.map((p) => (
                <option key={p.id} value={p.id} className="text-black">
                  {p.clients?.name ?? p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className={field}>
              <Label className={lbl}>Issued</Label>
              <Input className={sel} type="date" value={v.issue_date ?? ""} onChange={(e) => setV({ ...v, issue_date: e.target.value })} />
            </div>
            <div className={field}>
              <Label className={lbl}>{isQuote ? "Valid until" : "Due"}</Label>
              <Input className={sel} type="date" value={v.due_date ?? ""} onChange={(e) => setV({ ...v, due_date: e.target.value || null })} />
            </div>
            <div className={field}>
              <Label className={lbl}>VAT %</Label>
              <Input className={sel} type="number" value={v.tax_rate ?? 0} onChange={(e) => setV({ ...v, tax_rate: Number(e.target.value) })} />
            </div>
          </div>

          <div className="space-y-2">
            <Label className={lbl}>Description lines</Label>
            {items.map((it, i) => (
              <div key={i} className="grid grid-cols-[1fr_52px_82px_auto] gap-2">
                <Input className={sel} value={it.description} onChange={(e) => setItem(i, "description", e.target.value)} />
                <Input className={sel} type="number" value={it.quantity} onChange={(e) => setItem(i, "quantity", e.target.value)} />
                <Input className={sel} type="number" step="0.01" value={it.rate} onChange={(e) => setItem(i, "rate", e.target.value)} />
                <button
                  onClick={() => setV({ ...v, items: items.filter((_, k) => k !== i) })}
                  className="text-[#F1EDE4]/50 hover:text-[#E58A7B]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              className="border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10"
              onClick={() => setV({ ...v, items: [...items, { description: "", quantity: 1, rate: 0 }] })}
            >
              <Plus className="h-4 w-4" /> Add line
            </Button>
          </div>

          <div className={field}>
            <Label className={lbl}>Extra note on the document</Label>
            <Textarea
              className="min-h-[90px] rounded-md border border-[#3B5C61] bg-white/[0.06] px-3 py-2 text-sm text-[#F1EDE4] outline-none focus:border-[#D8B98A]"
              value={v.notes ?? ""}
              onChange={(e) => setV({ ...v, notes: e.target.value })}
            />
          </div>
        </section>

        <div className="overflow-x-auto rounded-2xl border border-[#3B5C61] bg-[#1C3B40] p-3 sm:p-5">
          <WeddingDocument
            ref={docRef}
            doc={{ ...v, items, client, deposit: prj?.deposit_amount ?? null, deposit_paid: !!prj?.deposit_paid_on }}
          />
        </div>
      </div>
    </div>
  );
}
