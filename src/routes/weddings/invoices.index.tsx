import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { FileSignature, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, FormDialog, QuickForm, StatCard } from "@/components/common";
import { useSave } from "@/lib/db";
import { effectiveStatus, fmtDate, invoiceTotals, money } from "@/lib/format";
import { nextWeddingNumber, useWeddingData } from "@/lib/weddings";

export const Route = createFileRoute("/weddings/invoices/")({
  head: () => ({ meta: [{ title: "Invoices · Nine3 Weddings Studio" }] }),
  component: WeddingInvoices,
});

const tone: Record<string, string> = {
  draft: "bg-white/10 text-[#F1EDE4]/60",
  sent: "bg-[#D8B98A]/20 text-[#D8B98A]",
  paid: "bg-[#8FD3A8]/20 text-[#8FD3A8]",
  overdue: "bg-[#E58A7B]/20 text-[#E58A7B]",
};

function WeddingInvoices() {
  const { weddings, invoices } = useWeddingData();
  const save = useSave("invoices");
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"invoices" | "quotes" | "paid" | "all">("invoices");
  const [open, setOpen] = useState<null | "invoice" | "quote">(null);

  const isQuote = (i: { status?: string | null }) => String(i.status ?? "").startsWith("quote");
  const sum = (pred: (s: string) => boolean) =>
    invoices.filter((i) => !isQuote(i) && pred(effectiveStatus(i))).reduce((s, i) => s + invoiceTotals(i.items, i.tax_rate).total, 0);

  const shown = invoices.filter((i) =>
    filter === "all"
      ? true
      : filter === "quotes"
        ? isQuote(i)
        : filter === "paid"
          ? !isQuote(i) && effectiveStatus(i) === "paid"
          : !isQuote(i) && effectiveStatus(i) !== "paid",
  );

  const fields = [
    {
      name: "project_id",
      label: "Wedding",
      type: "select" as const,
      required: true,
      options: weddings.map((p) => ({ value: p.id as string, label: `${p.clients?.name ?? p.name}${p.wedding_date ? ` · ${p.wedding_date}` : ""}` })),
    },
  ];

  async function create(kind: "invoice" | "quote", v: Record<string, string>) {
    const project = weddings.find((p) => p.id === v.project_id);
    if (!project) return;
    try {
      const n = nextWeddingNumber(invoices, kind);
      const today = new Date().toISOString().slice(0, 10);
      const due = kind === "quote" ? null : new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
      const row = await save.mutateAsync({
        number: n,
        status: kind === "quote" ? "quote_draft" : "draft",
        issue_date: today,
        due_date: due,
        client_id: project.client_id,
        project_id: project.id,
        items: [{ description: "Wedding design services", quantity: 1, rate: 0 }],
      });
      setOpen(null);
      navigate({ to: "/weddings/invoices/$id", params: { id: row.id } });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const trigger = (kind: "invoice" | "quote") => (
    <FormDialog
      open={open === kind}
      onOpenChange={(o) => setOpen(o ? kind : null)}
      title={kind === "quote" ? "New wedding quote" : "New wedding invoice"}
      trigger={
        kind === "quote" ? (
          <Button variant="outline" className="rounded-full border-[#3B5C61] bg-transparent text-[#F1EDE4] hover:bg-white/10" disabled={weddings.length === 0}>
            <FileSignature className="h-4 w-4" /> New quote
          </Button>
        ) : (
          <Button className="rounded-full bg-[#D8B98A] text-[#1C3B40] hover:bg-[#E4C89F]" disabled={weddings.length === 0}>
            <Plus className="h-4 w-4" /> New invoice
          </Button>
        )
      }
    >
      {weddings.length === 0 ? (
        <p className="text-sm text-[#1C3B40]/70">Add a wedding first, then raise its invoice.</p>
      ) : (
        <QuickForm fields={fields} onSubmit={(v) => create(kind, v)} submitLabel={kind === "quote" ? "Create quote" : "Create invoice"} />
      )}
    </FormDialog>
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D8B98A]">Money</p>
          <h1 className="mt-2 font-serif text-3xl text-[#F1EDE4]">Wedding invoices</h1>
          <p className="mt-2 text-sm text-[#F1EDE4]/65">Numbered N3W so they never mix with Nine3 Studio paperwork.</p>
        </div>
        <div className="flex gap-2">
          {trigger("quote")}
          {trigger("invoice")}
        </div>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Paid" value={money(sum((s) => s === "paid"))} />
        <StatCard label="Awaiting payment" value={money(sum((s) => s === "sent"))} />
        <StatCard label="Overdue" value={money(sum((s) => s === "overdue"))} />
      </div>

      <div className="mb-4 flex gap-2">
        {(["invoices", "quotes", "paid", "all"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold capitalize transition ${filter === f ? "border-[#D8B98A] bg-[#D8B98A]/20 text-[#D8B98A]" : "border-[#3B5C61] text-[#F1EDE4]/65 hover:border-[#D8B98A]/50 hover:text-[#F1EDE4]"}`}
          >
            {f}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty>{filter === "all" ? "Nothing here yet." : filter === "paid" ? "Nothing paid yet." : `No ${filter} yet.`}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#3B5C61] bg-white/[0.04]">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-[0.16em] text-[#F1EDE4]/50">
              <tr>
                <th className="p-3">Number</th>
                <th className="p-3">Couple</th>
                <th className="p-3">Issued</th>
                <th className="p-3">Due</th>
                <th className="p-3 text-right">Total</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => {
                const st = effectiveStatus(i);
                return (
                  <tr key={i.id} className="border-t border-[#3B5C61]/70">
                    <td className="p-3">
                      <Link to="/weddings/invoices/$id" params={{ id: i.id }} className="font-medium text-[#D8B98A] hover:underline">
                        {i.number}
                      </Link>
                    </td>
                    <td className="p-3 text-[#F1EDE4]/85">{i.clients?.name ?? "·"}</td>
                    <td className="p-3 text-[#F1EDE4]/70">{fmtDate(i.issue_date)}</td>
                    <td className="p-3 text-[#F1EDE4]/70">{fmtDate(i.due_date)}</td>
                    <td className="p-3 text-right text-[#F1EDE4]">{money(invoiceTotals(i.items, i.tax_rate).total)}</td>
                    <td className="p-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${tone[st] ?? "bg-white/10 text-[#F1EDE4]/60"}`}>{st.replace("_", " ")}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
